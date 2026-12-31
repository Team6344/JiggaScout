/* SPDX-License-Identifier: GPL-3.0-only
 * Explicit opt-in public FRC data retrieval on the owning Scout Junction.
 * No arbitrary URLs, redirects, WebView network access or scouting data uploads.
 */
package org.team6344.jiggascout;

import android.Manifest;
import android.content.pm.PackageManager;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import org.json.*;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.util.concurrent.*;

final class ScoutPublicData implements Closeable {
    interface WebSink {boolean send(String data);}
    static final int MAX_BYTES=PublicDataPolicy.MAX_BYTES,CHUNK=PublicDataPolicy.CHUNK;
    private final Activity activity;
    private final WebSink sink;
    private final SharedPreferences local,roles;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final SharedPreferences.OnSharedPreferenceChangeListener roleListener;
    private volatile boolean foreground=false,owns=false,closed=false;
    private volatile String eventCode="";
    private volatile Request pending;
    private static final class Request {
        final String id,event,kind;final int offset;
        volatile boolean cancelled=false;volatile HttpsURLConnection connection;
        volatile Future<?> work;byte[] bytes;int next;
        Request(String id,String event,String kind,int offset){this.id=id;this.event=event;this.kind=kind;this.offset=offset;}
    }
    ScoutPublicData(Activity activity,WebSink sink){
        this.activity=activity;this.sink=sink;
        local=activity.getSharedPreferences("scout_public_read_key",Context.MODE_PRIVATE);
        roles=activity.getPreferences(Context.MODE_PRIVATE);
        roleListener=(p,k)->{if("peerHubMode".equals(k)||"peerSpoke".equals(k))main.post(()->{if(!nativeRole()){owns=false;cancelWithReason(PublicDataPolicy.LOCAL_AUTHORITY);}});};
        roles.registerOnSharedPreferenceChangeListener(roleListener);
    }
    private boolean nativeRole(){return roles.getBoolean("peerHubMode",false);}
    private boolean eligible(){return !closed&&foreground&&owns&&nativeRole()&&validEvent(eventCode);}
    private boolean current(Request r){return pending==r&&!r.cancelled&&eligible()&&eventCode.equals(r.event);}
    static boolean validEvent(String e){return PublicDataPolicy.validEvent(e);}
    private static String endpoint(String kind,String e,int offset){return PublicDataPolicy.endpoint(kind,e,offset);}
    private static boolean tba(String kind){return PublicDataPolicy.tba(kind);}
    private static boolean validKey(String key){return PublicDataPolicy.validKey(key);}
    private String key(){return local.getString("tba_read_key","");}
    private void status(){
        if(closed)return;
        try{sink.send(new JSONObject().put("publicData","status").put("keyConfigured",validKey(key())).toString());}catch(JSONException ignored){}
    }
    void documentReady(){status();}
    void documentLost(){owns=false;eventCode="";cancelWithReason(PublicDataPolicy.CANCELLED);}
    void foreground(boolean value){foreground=value;if(!value)cancelWithReason(PublicDataPolicy.CANCELLED);}
    void settingsKey(String value,boolean remove){
        if(!eligible())throw new IllegalStateException("Select the owning Junction and save the exact TBA event key first.");
        if(!remove&&(value==null||!validKey(value.trim())))throw new IllegalArgumentException("Enter a valid TBA Read API key.");
        cancelWithReason(PublicDataPolicy.CANCELLED);
        boolean saved=remove?local.edit().remove("tba_read_key").commit():local.edit().putString("tba_read_key",value.trim()).commit();
        if(!saved)throw new IllegalStateException("Could not save the local read key.");
        status();
    }
    boolean settingsKeyAvailable(){return eligible();}
    boolean settingsKeyConfigured(){return validKey(key());}
    private void cancelWithReason(String reason){
        Request r=pending;if(r!=null)error(r.id,0,reason,0);cancel();
    }
    private void cancel(){
        Request r=pending;pending=null;
        if(r!=null){
            r.cancelled=true;
            HttpsURLConnection c=r.connection;if(c!=null)c.disconnect();
            Future<?> f=r.work;if(f!=null)f.cancel(true);
            r.bytes=null;
        }
    }
    boolean handle(String raw){
        if(raw==null||!raw.startsWith("{")||raw.length()>4096)return false;
        try{
            JSONObject m=new JSONObject(raw);String what=m.optString("publicData","");
            if("authority".equals(what)){
                String e=m.optString("eventCode","");
                boolean o=m.optBoolean("owns",false)&&validEvent(e)&&nativeRole();
                if(!e.equals(eventCode)||o!=owns)cancelWithReason(PublicDataPolicy.LOCAL_AUTHORITY);
                owns=o;eventCode=o?e:"";status();return true;
            }
            if("fetch".equals(what)){start(m);return true;}
            if("next".equals(what)){next(m);return true;}
            if("cancel".equals(what)){Request r=pending;if(r!=null&&r.id.equals(m.optString("id")))cancel();return true;}
        }catch(JSONException ignored){}
        return false;
    }
    private void error(String id,int httpStatus,String reason,int attempts){
        if(id==null||!id.matches("[0-9]{1,20}"))return;
        try{sink.send(new JSONObject().put("publicData","response").put("id",id).put("status",httpStatus).put("reason",reason).put("attempts",attempts).toString());}catch(JSONException ignored){}
    }
    private void start(JSONObject m){
        String id=m.optString("id",""),event=m.optString("eventCode",""),kind=m.optString("kind","");
        int offset=m.optInt("offset",-1);
        if(!id.matches("[0-9]{1,20}"))return;
        if(!eligible()||!eventCode.equals(event)){error(id,0,PublicDataPolicy.LOCAL_AUTHORITY,0);return;}
        if(pending!=null){error(id,0,PublicDataPolicy.BUSY,0);return;}
        if(activity.checkSelfPermission(Manifest.permission.INTERNET)!=PackageManager.PERMISSION_GRANTED){error(id,0,PublicDataPolicy.PERMISSION,0);return;}
        try{endpoint(kind,event,offset);}catch(IllegalArgumentException e){error(id,0,PublicDataPolicy.INVALID_ROUTE,0);return;}
        final String readKey=tba(kind)?key():null;
        if(tba(kind)&&!validKey(readKey)){error(id,0,PublicDataPolicy.KEY_MISSING,0);return;}
        Request r=new Request(id,event,kind,offset);pending=r;
        r.work=worker.submit(()->retrieve(r,readKey));
        main.postDelayed(()->{if(pending==r){error(r.id,0,PublicDataPolicy.TIMEOUT,0);cancel();}},PublicDataPolicy.TOTAL_TIMEOUT_MS+1000);
    }
    private static final class Result{
        final int status;final String reason;final byte[] data;final boolean retryAfter;
        Result(int status,String reason,byte[] data,boolean retryAfter){this.status=status;this.reason=reason;this.data=data;this.retryAfter=retryAfter;}
    }
    private Result once(Request r,String readKey,long deadline){
        HttpsURLConnection c=null;
        try{
            if(!current(r)||Thread.currentThread().isInterrupted())return new Result(0,PublicDataPolicy.CANCELLED,null,false);
            long remaining=deadline-SystemClock.elapsedRealtime();
            if(remaining<=0)return new Result(0,PublicDataPolicy.TIMEOUT,null,false);
            URL url=new URL(endpoint(r.kind,r.event,r.offset));
            c=(HttpsURLConnection)url.openConnection();r.connection=c;
            if(!current(r))return new Result(0,PublicDataPolicy.CANCELLED,null,false);
            c.setRequestMethod("GET");
            c.setConnectTimeout((int)Math.min(15000,remaining));
            c.setReadTimeout((int)Math.min(18000,remaining));
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setDoOutput(false);
            c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("User-Agent","JiggaScout/2027.1.0 (Android)");
            // Only the fixed TBA origin receives this read key. Statbotics is public.
            if(tba(r.kind))c.setRequestProperty("X-TBA-Auth-Key",readKey);
            int status=c.getResponseCode();
            if(status<100||status>599)return new Result(0,PublicDataPolicy.IO,null,false);
            if(status!=200)return new Result(status,PublicDataPolicy.httpCategory(status),null,c.getHeaderField("Retry-After")!=null);
            long length=c.getContentLengthLong();
            if(length>MAX_BYTES)return new Result(200,PublicDataPolicy.RESPONSE_LIMIT,null,false);
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] b=new byte[8192];int n;
                while((n=in.read(b))!=-1){
                    if(!current(r)||Thread.currentThread().isInterrupted())return new Result(0,PublicDataPolicy.CANCELLED,null,false);
                    if(SystemClock.elapsedRealtime()>deadline)return new Result(0,PublicDataPolicy.TIMEOUT,null,false);
                    if(out.size()+n>MAX_BYTES)return new Result(200,PublicDataPolicy.RESPONSE_LIMIT,null,false);
                    out.write(b,0,n);
                }
                if(out.size()==0)return new Result(200,PublicDataPolicy.EMPTY_BODY,null,false);
                return new Result(200,PublicDataPolicy.NONE,out.toByteArray(),false);
            }
        }catch(Exception error){return new Result(0,PublicDataPolicy.classify(error),null,false);}
        finally{if(c!=null)c.disconnect();r.connection=null;}
    }
    private void retrieve(Request r,String readKey){
        long deadline=SystemClock.elapsedRealtime()+PublicDataPolicy.TOTAL_TIMEOUT_MS;
        Result result=once(r,readKey,deadline);int attempts=1;
        if(current(r)&&deadline-SystemClock.elapsedRealtime()>PublicDataPolicy.RETRY_DELAY_MS+1000&&PublicDataPolicy.retryable(result.status,result.reason,result.retryAfter,r.cancelled)){
            try{Thread.sleep(PublicDataPolicy.RETRY_DELAY_MS);}
            catch(InterruptedException e){Thread.currentThread().interrupt();return;}
            if(current(r)){result=once(r,readKey,deadline);attempts=2;}
        }
        final Result done=result;final int tried=attempts;
        main.post(()->{
            if(!current(r))return;
            if(done.status!=200||done.data==null){error(r.id,done.status,done.reason,tried);pending=null;return;}
            r.bytes=done.data;
            try{
                if(!sink.send(new JSONObject().put("publicData","response").put("id",r.id).put("status",200).put("length",done.data.length).put("attempts",tried).toString()))cancel();
            }catch(JSONException e){cancel();}
        });
    }
    private void next(JSONObject m){
        Request r=pending;if(r==null||!current(r)||!r.id.equals(m.optString("id")))return;
        int index=m.optInt("index",-1);
        if(r.bytes==null||index!=r.next){error(r.id,0,PublicDataPolicy.PORT_PROTOCOL,0);cancel();return;}
        int off=index*CHUNK,count=Math.min(CHUNK,r.bytes.length-off);
        if(count<=0){error(r.id,0,PublicDataPolicy.PORT_PROTOCOL,0);cancel();return;}
        try{
            String chunk=Base64.encodeToString(r.bytes,off,count,Base64.NO_WRAP);
            if(!sink.send(new JSONObject().put("publicData","chunk").put("id",r.id).put("index",index).put("data",chunk).toString())){cancel();return;}
            r.next++;
            if(off+count==r.bytes.length){r.bytes=null;pending=null;}
        }catch(JSONException e){cancel();}
    }
    @Override public void close(){if(closed)return;closed=true;cancel();roles.unregisterOnSharedPreferenceChangeListener(roleListener);worker.shutdownNow();}
}
