/*
 * SPDX-License-Identifier: GPL-3.0-only
 * Team 6344 / Yale Jiggawattz, 2026-12-23.
 * Direct paired Bluetooth RFCOMM; no discovery, server, account, or Internet.
 */
package org.team6344.jiggascout;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.bluetooth.*;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebView;
import android.widget.TextView;
import android.widget.Button;
import android.widget.Toast;
import org.json.*;
import java.io.*;
import java.text.DateFormat;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.locks.ReentrantLock;

final class BluetoothSync {
    static final int REQUEST=6344;
    private static final UUID SERVICE=UUID.fromString("46a1b35a-df0b-4779-b782-45b128a7bbc4");
    private static final UUID LAB_SERVICE=UUID.fromString("1005483b-d131-44f7-80ca-fc13a87aece0");
    private static final String WIRE_PROTOCOL="scout-delta-2"; // event reset epochs require matching tablets
    private final ConcurrentMap<String,WireTraffic> peerTraffic=new ConcurrentHashMap<>();
    private final ConnectionDiagnostics connectionLog=new ConnectionDiagnostics();
    private volatile long localChangeGeneration;
    private WireTraffic traffic(BluetoothDevice peer){return peerTraffic.computeIfAbsent(peer.getAddress(),k->new WireTraffic());}
    private final Activity activity;
    private final WebView web;
    private final TextView status;
    private final Button syncButton;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final SyncCadence cadence=new SyncCadence();
    private final JunctionClock junctionClock=new JunctionClock();
    private volatile HubLoop hub;
    private boolean pollInFlight=false,wakePending=false;
    private volatile boolean foreground=false,documentReady=false,autoPausedForConflict=false,resettingLab=false;
    private volatile PersistentLink spokeLink;
    private boolean pendingManual=false,manualFailed=false,hubStartFailed=false;
    private int reconnectFailures=0;
    private long reconnectAt=0,lastFailureAt=0,lastFullDuration=-1;
    private String lastFailure="";
    private int generation=0;
    private String stateHint="", lastError="", pollHint="Waiting for app";
    private long lastAttempt=0,lastAuthorityPublish=0;
    private long lastListenerAttemptAt,lastListenerReadyAt,lastListenerFailureAt;
    private int listenerAttempts,listenerRetries;
    private String lastListenerFailure="";
    private final String localId;
    private final Runnable pollTask=this::poll;
    BluetoothSync(Activity activity,WebView web,TextView status,Button syncButton){
        this.activity=activity;this.web=web;this.status=status;this.syncButton=syncButton;
        String savedId=prefs().getString("peerDisplayId","");
        if(savedId.isEmpty()){savedId=UUID.randomUUID().toString().substring(0,4).toUpperCase(Locale.ROOT);prefs().edit().putString("peerDisplayId",savedId).apply();}
        localId=savedId;
        // A legacy standalone peer was not a Junction. Do not silently connect
        // or promote it; forget only its obsolete topology configuration.
        if(!hubMode()&&!spokeMode()&&prefs().contains("peerAddress")){
            prefs().edit().remove("peerAddress").remove("peerListens").remove("peerAuto").remove("peerAckRevision")
                .remove("peerJunctionRevision").remove("peerConflictPending").remove("lastPeerSync").remove("lastPeerCheck").commit();
        }
        cadence.reset(prefs().getString("peerAckRevision",""),SystemClock.elapsedRealtime());
        autoPausedForConflict=prefs().getBoolean("peerConflictPending",false);
        updateStatus();
    }
    private SharedPreferences prefs(){return activity.getPreferences(Context.MODE_PRIVATE);}
    private UUID service(){return activity.getPackageName().endsWith(".lab")?LAB_SERVICE:SERVICE;}
    private boolean hubMode(){return prefs().getBoolean("peerHubMode",false);}
    private boolean autoMode(){return !hubMode()&&prefs().getBoolean("peerSpoke",false)&&prefs().getBoolean("peerAuto",true);}
    private Set<String> approved(){return new HashSet<>(prefs().getStringSet("peerHubApproved",Collections.emptySet()));}
    private boolean spokeMode(){return !hubMode()&&prefs().getBoolean("peerSpoke",false);}
    private long appTime(){return spokeMode()?junctionClock.now(SystemClock.elapsedRealtime(),System.currentTimeMillis()):System.currentTimeMillis();}
    private String clockDetails(){
        if(hubMode())return "Clock: Junction authority (Android clock). Set correct date, time and time zone before the event.";
        if(!spokeMode())return "Clock: local tablet (no Junction configured).";
        if(!junctionClock.known())return "Clock: awaiting Junction; using local tablet time until first valid sample.";
        long now=SystemClock.elapsedRealtime(),offset=appTime()-System.currentTimeMillis();
        return "Clock: Junction"+(junctionClock.stale(now)?" (holdover; no recent sample)":" (synchronized)")+
            "\nOffset from Android: "+String.format(Locale.ROOT,"%+.1f s",offset/1000.0)+
            "\nLast valid sample: "+junctionClock.age(now)/1000+" s ago";
    }
    void publishClock(){
        if(activity.isFinishing()||activity.isDestroyed())return;
        String url=web.getUrl();
        if(url==null||!url.startsWith("https://appassets.androidplatform.net/app/"))return;
        long elapsed=SystemClock.elapsedRealtime();
        boolean known=spokeMode()&&junctionClock.known();
        String source=hubMode()?"junction":spokeMode()?(known?"scout":"waiting"):"local";
        String data="{epoch:"+appTime()+",source:"+JSONObject.quote(source)+",age:"+(known?junctionClock.age(elapsed):0)+"}";
        lastAuthorityPublish=elapsed;publishScoutStatus();
        web.evaluateJavascript("window.JiggaScoutNativeClockSample="+data+";if(window.JiggaScoutClock)window.JiggaScoutClock(window.JiggaScoutNativeClockSample)",null);
    }
    private void acceptClock(BluetoothDevice peer,JSONObject frame,long sent,long received){
        long hubReceived=frame.optLong("junctionReceivedMs",-1),hubSent=frame.optLong("junctionSentMs",-1);
        main.post(()->{
            if(!foreground||!spokeMode()||!peer.getAddress().equals(prefs().getString("peerAddress","")))return;
            if(junctionClock.sample(sent,received,hubReceived,hubSent))publishClock();
        });
    }
    private String syncTime(long time){return time==0?"Never synced":DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.MEDIUM).format(new Date(time));}
    private String role(){
        if(hubMode())return "CENTRAL JUNCTION TABLET";
        if(prefs().getBoolean("peerSpoke",false))return "SCOUT TABLET";
        return "UNCONFIGURED";
    }
    private String localName(){
        String custom=safeTabletLabel(prefs().getString("scoutTabletLabel",""));
        if(!custom.isEmpty())return custom;
        try{BluetoothAdapter a=adapter();String name=a!=null&&permitted()?safeTabletLabel(a.getName()):"";
            if(!name.isEmpty())return name.substring(0,Math.min(name.length(),100));
        }catch(SecurityException ignored){}
        return safeTabletLabel(Build.MODEL);
    }
    private String peerName(){
        String address=prefs().getString("peerAddress","");
        if(address.isEmpty())return "None";
        String suffix=address.length()>=5?address.substring(address.length()-5):address;
        String reported=safeTabletLabel(prefs().getString("peerTablet:"+address,""));
        if(!reported.isEmpty())return reported+" ["+suffix+"]";
        try{BluetoothAdapter a=adapter();BluetoothDevice d=a!=null&&permitted()?selected(a):null;
            if(d!=null){String name=d.getName();return (name==null||name.trim().isEmpty()?"Paired tablet":name)+" ["+suffix+"]";}
        }catch(SecurityException ignored){}
        return "Remembered tablet ["+suffix+"]";
    }
    private String lastSync(){return syncTime(prefs().getLong("lastPeerSync",0));}
    private String lastCheck(){long time=prefs().getLong("lastPeerCheck",0);return time==0?"None":DateFormat.getTimeInstance(DateFormat.MEDIUM).format(new Date(time));}
    private boolean hubPaused(){return prefs().getBoolean("peerHubPaused",false);}
    private boolean bluetoothReady(){try{BluetoothAdapter a=adapter();return permitted()&&a!=null&&a.isEnabled();}catch(SecurityException e){return false;}}
    private SyncPresentation.State presentation(){
        HubLoop h=hub;PersistentLink link=spokeLink;
        if(hubMode()){
            int connected=0,synced=0;
            if(h!=null&&!h.stopped)for(PersistentLink peer:h.links.values()){
                if(peer.liveConnected()){connected++;if(SyncPresentation.confirmed(true,!h.revisionKnown,h.revision,peer.confirmedRevision))synced++;}
            }
            if(h!=null&&!h.listener.listening())synced=0;
            return SyncPresentation.hub(h!=null&&!h.stopped,hubPaused(),connected,synced,h!=null&&h.active!=null,!bluetoothReady()||hubStartFailed);
        }
        return SyncPresentation.client(spokeMode(),autoMode()||pendingManual||link!=null,link!=null&&link.liveConnected(),link!=null&&link.confirmedClient(),link!=null&&(link.transaction!=null||link.liveConnected()&&(link.manual.get()||link.manualAttempt)),
            spokeMode()&&(autoPausedForConflict||manualFailed||((autoMode()||pendingManual||link!=null)&&!bluetoothReady())));
    }
    private void updateStatus(){
        String text;
        if(hubMode()){
            text=hub==null?(hubPaused()?"Junction paused":bluetoothReady()?"Junction starting":"Junction waiting for Bluetooth"):hub.stopped?"Junction stopping":hub.listener.retrying()?hub.listenerHint():hub.active!=null?"Junction syncing":hub.listener.listening()?"Junction ready":"Junction starting";
            text+=" · "+approved().size()+"/5 approved"+(hub!=null?" · "+hub.connectedCount()+" connected":"");
            if(!stateHint.isEmpty())text+=" · "+stateHint;
        }else{
            text=prefs().getBoolean("peerSpoke",false)?(autoMode()?"Auto ON":"Auto OFF")+" · Junction: "+peerName():"Partner: "+peerName();
            if(spokeLink!=null&&spokeLink.transaction!=null)text+=" · Syncing…";
            else if(autoPausedForConflict)text+=" · Conflict: tap Sync";
            else if(autoMode())text+=" · "+pollHint;
            else if(!stateHint.isEmpty())text+=" · "+stateHint;
        }
        SyncPresentation.State p=presentation();syncButton.setText(p.label);
        int background=android.graphics.Color.parseColor("green".equals(p.tone)?"#2e7d32":"blue".equals(p.tone)?"#2563eb":"orange".equals(p.tone)?"#f47721":"red".equals(p.tone)?"#b91c1c":"#242b45");
        syncButton.setBackgroundTintList(android.content.res.ColorStateList.valueOf(background));
        syncButton.setTextColor(android.graphics.Color.parseColor("orange".equals(p.tone)?"#181324":"#eff2fa"));
        String full=role()+" · "+localName()+" #"+localId+"\n"+text+" · Check: "+lastCheck()+" · Sync: "+lastSync();
        status.setText(role()+" · "+localName()+" #"+localId+" · "+text+" · Check: "+lastCheck()+" · Sync: "+lastSync());status.setContentDescription(full);
        publishScoutStatus();
    }
    private void publishScoutStatus(){
        String url=web.getUrl();
        if(url==null||!url.startsWith("https://appassets.androidplatform.net/app/"))return;
        try{
            JSONObject data=new JSONObject().put("role",hubMode()?"junction":spokeMode()?"scout":"local").put("tablet",localName()+" #"+localId);
            JSONObject links=new JSONObject(),readyLinks=new JSONObject(),approvedPeers=new JSONObject();
            if(hubMode())for(String address:approved()){
                String id=prefs().getString("scoutDevice:"+address,"");
                PersistentLink link=hub==null?null:hub.links.get(address);
                if(!id.isEmpty()){
                    boolean live=link!=null&&SetupReadiness.connectedIdentity(link.liveConnected(),id,link.confirmedDeviceId);
                    links.put(id,live);readyLinks.put(id,link!=null&&hub!=null&&SetupReadiness.ready(link.liveConnected(),id,link.confirmedDeviceId,hub.revisionKnown,hub.revision,link.confirmedRevision));
                    approvedPeers.put(id,prefs().getString("peerTablet:"+address,"Approved Scout"));
                }
            }
            SyncPresentation.State p=presentation();
            data.put("managedSetup",true).put("hubPaused",hubPaused()).put("running",hub!=null&&!hub.stopped).put("links",links).put("readyLinks",readyLinks).put("approvedPeers",approvedPeers).put("junctionDevice",spokeMode()?prefs().getString("peerJunctionDevice",""):"").put("configuredName",prefs().getString("scoutTabletLabel","")).put("connected",spokeLink!=null&&spokeLink.liveConnected())
                .put("toolbar",new JSONObject().put("status",status.getText().toString())
                    .put("details",String.valueOf(status.getContentDescription())).put("sync",p.label).put("tone",p.tone));
            web.evaluateJavascript("window.JiggaScoutNativeStatus="+data+";if(window.JiggaScoutStatus)window.JiggaScoutStatus(window.JiggaScoutNativeStatus)",null);
        }catch(JSONException ignored){}
    }
    private String diagnosticText(){
        String bluetooth="Unavailable";
        try{BluetoothAdapter a=adapter();if(a!=null)bluetooth=!permitted()?"Permission needed":a.isEnabled()?"On":"Off";}catch(SecurityException ignored){}
        String details="This tablet: "+localName()+" #"+localId+"\nRole: "+role()+"\nBluetooth: "+bluetooth+"\n";
        if(hubMode()){
            details+="Listener: "+(hub==null?"Stopped":hub.stopped?"Stopping":hub.listener.retrying()?hub.listenerHint():hub.listener.listening()?"Ready":"Starting")+"\nApproved: "+approved().size()+"\n";
            details+="Listener attempts: "+listenerAttempts+"; failures/retries: "+listenerRetries+"\nLast listener attempt: "+(lastListenerAttemptAt==0?"None":syncTime(lastListenerAttemptAt))
                +"\nLast listener ready: "+(lastListenerReadyAt==0?"None":syncTime(lastListenerReadyAt))+"\nLast listener error: "+(lastListenerFailure.isEmpty()?"None":syncTime(lastListenerFailureAt)+" · "+lastListenerFailure)+"\n";
            try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a))if(approved().contains(d.getAddress())){
                long t=prefs().getLong("peerLast:"+d.getAddress(),0);
                details+=label(d)+" · "+syncTime(t)+(t==0||System.currentTimeMillis()-t>300000?" · Stale / no recent sync":"")+"\n";
                String error=prefs().getString("peerError:"+d.getAddress(),"");if(!error.isEmpty())details+=error+"\n";
                details+=traffic(d).details()+"\n";
            }}catch(SecurityException ignored){}
        }else details+="Partner: "+peerName()+"\nAutomatic sync: "+(autoMode()?"Enabled":"Disabled")+"\nScheduler: "+pollHint+"\n";
        if(!hubMode())try{BluetoothDevice peer=selected(adapter());if(peer!=null)details+=traffic(peer).details()+"\n";}catch(Exception ignored){}
        details+="Bytes: completed application frames since app opened (incl. length prefixes, no RF overhead or failed partial frames).\n";
        details+=clockDetails()+"\n";
        details+="Last check: "+lastCheck()+"\nLast sync: "+lastSync()+"\nLast attempt: "+(lastAttempt==0?"None since opening":syncTime(lastAttempt))+"\nLast error: "+(lastError.isEmpty()?"None since opening":lastError);
        if(spokeMode())details+="\nPersistent link: "+(spokeLink==null?"Disconnected":spokeLink.connected?"Connected":"Connecting")+"\nHeartbeat: 7 s (reconcile every 60 s)";
        details+="\nLast full session: "+(lastFullDuration<0?"None since opening":String.format(Locale.ROOT,"%.2f s",lastFullDuration/1000.0))+"\nMost recent failure: "+(lastFailure.isEmpty()?"None since opening":syncTime(lastFailureAt)+" · "+lastFailure);
        return details;
    }
    private BluetoothAdapter adapter(){
        BluetoothManager manager=(BluetoothManager)activity.getSystemService(Context.BLUETOOTH_SERVICE);
        return manager==null?null:manager.getAdapter();
    }
    private boolean permitted(){return Build.VERSION.SDK_INT<31||activity.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)==PackageManager.PERMISSION_GRANTED;}
    private ArrayList<BluetoothDevice> bonded(BluetoothAdapter adapter){
        ArrayList<BluetoothDevice> devices=new ArrayList<>(adapter.getBondedDevices());
        devices.sort(Comparator.comparing(BluetoothSync::label));return devices;
    }
    private BluetoothDevice selected(BluetoothAdapter adapter){
        String address=prefs().getString("peerAddress","");
        for(BluetoothDevice d:adapter.getBondedDevices())if(address.equals(d.getAddress()))return d;
        return null;
    }
    // Settings RPC only from MainActivity's trusted bundled document port.
    void settingsSnapshot(java.util.function.Consumer<JSONObject> callback){
        if(!foreground||activity.isFinishing())return;
        readAssignments(table->{
            JSONObject result=new JSONObject();
            try{
                JSONObject own=assignment(table,table.optString("local",""));
                result.put("name",prefs().getString("scoutTabletLabel","")).put("defaultName",localName()).put("id",localId)
                    .put("mode",hubMode()?"junction":spokeMode()?"scout":"local")
                    .put("role",role()).put("station",station(own)).put("event",table.optString("event","Not reported"))
                    .put("peer",prefs().getString("peerAddress","")).put("auto",autoMode()).put("running",hub!=null&&!hub.stopped).put("hubPaused",hubPaused())
                    .put("recording",connectionLog.recording()).put("hasLog",connectionLog.hasLog()).put("log",connectionLog.summary(SystemClock.elapsedRealtime(),diagnosticPeers()))
                    .put("permission",permitted()).put("status",status.getText().toString()).put("clock",clockDetails()).put("details",diagnosticText());
                BluetoothAdapter a=adapter(); boolean on=permitted()&&a!=null&&a.isEnabled();
                result.put("bluetooth",on);
                Map<String,BluetoothDevice> paired=new LinkedHashMap<>();
                if(on)for(BluetoothDevice d:bonded(a))paired.put(d.getAddress(),d);
                Set<String> allowed=approved();
                ArrayList<String> addresses=new ArrayList<>(paired.keySet());if(hubMode())for(String addr:allowed)if(!paired.containsKey(addr))addresses.add(addr);
                JSONArray rows=new JSONArray();
                for(String addr:addresses){
                    JSONObject row=assignment(table,prefs().getString("scoutDevice:"+addr,""));
                    PersistentLink link=hub==null?null:hub.links.get(addr);
                    rows.put(new JSONObject().put("address",addr).put("name",peerLabel(paired.get(addr),addr,row))
                       .put("station",station(row)).put("paired",paired.containsKey(addr)).put("approved",hubMode()&&allowed.contains(addr))
                       
                       .put("connection",link!=null&&link.connected&&!link.stopped?"Connected":link!=null&&!link.stopped?"Connecting":"Disconnected")
                       .put("lastSync",syncTime(prefs().getLong("peerLast:"+addr,0))));
                }
                result.put("peers",rows);
            }catch(Exception e){try{result.put("error","Bluetooth details unavailable. Check Android Bluetooth permission.");}catch(JSONException ignored){}}
            callback.accept(result);
        });
    }
    void settingsName(String value){
        if(!foreground||activity.isFinishing()||value==null||value.length()>40)throw new IllegalArgumentException("Invalid tablet name.");
        if(!prefs().edit().putString("scoutTabletLabel",safeTabletLabel(value)).commit())throw new IllegalStateException("Name not saved. Try again.");
        updateStatus();wakeForLocalChange();
    }
    void beginLabReset(){
        if(!foreground||activity.isFinishing()||resettingLab)throw new IllegalStateException("Bluetooth role reset unavailable.");
        resettingLab=true;pause();hub=null;
        SharedPreferences.Editor edit=prefs().edit();
        for(String key:prefs().getAll().keySet())
            if(LabTabletResetPolicy.forget(key))edit.remove(key);
        if(!edit.commit()){resettingLab=false;resume();throw new IllegalStateException("Could not save the tablet reset. Saved scouting records are unchanged.");}
        junctionClock.clear();cadence.reset("",SystemClock.elapsedRealtime());autoPausedForConflict=false;manualFailed=false;hubStartFailed=false;
        stateHint="";pollHint="Unconfigured";peerTraffic.clear();publishClock();updateStatus();
    }
    void settingsMode(String mode,String address){settingsMode(mode,address,false);}
    void settingsMode(String mode,String address,boolean deferStart){
        if(!foreground||activity.isFinishing()||hub!=null&&!hub.stopped)throw new IllegalStateException("Stop the Junction or wait for current sync before changing its mode.");
        if(!permitted())throw new IllegalStateException("Allow Nearby devices first.");
        BluetoothAdapter a=adapter();if(a==null||!a.isEnabled())throw new IllegalStateException("Turn on Bluetooth in Android settings.");
        if("junction".equals(mode)){
            if(hubMode())return;
            if(!prefs().edit().putBoolean("peerHubMode",true).putBoolean("peerSpoke",false).putBoolean("peerHubPaused",deferStart).remove("peerAddress").remove("peerListens").commit())throw new IllegalStateException("Mode not saved.");
            stopSpoke();junctionClock.clear();hubStartFailed=false;manualFailed=false;lastError="";publishClock();stateHint="";updateStatus();schedulePoll(0);return;
        }
        if(!"scout".equals(mode))throw new IllegalArgumentException("Choose Central Junction or Scout Tablet.");
        BluetoothDevice peer=null;for(BluetoothDevice d:bonded(a))if(d.getAddress().equals(address)){peer=d;break;}
        if(peer==null)throw new IllegalArgumentException("Select an Android-paired tablet first.");
        remember(peer);
    }
    void settingsAuto(boolean enabled){
        if(!foreground||!spokeMode())throw new IllegalStateException("Set up Scout Tablet first.");
        if(enabled){
            if(!permitted()||adapter()==null||selected(adapter())==null)throw new IllegalStateException("Pair and select the Junction first.");
            if(!prefs().edit().putBoolean("peerAuto",true).putBoolean("peerConflictPending",false).commit())throw new IllegalStateException("Automatic sync setting not saved. Try again.");
            cadence.reset(prefs().getString("peerAckRevision",""),SystemClock.elapsedRealtime());autoPausedForConflict=false;reconnectAt=0;reconnectFailures=0;manualFailed=false;lastError="";stateHint="Auto sync on";pollHint="Waiting for Junction";updateStatus();schedulePoll(0);
        }else{if(!prefs().edit().putBoolean("peerAuto",false).commit())throw new IllegalStateException("Automatic sync setting not saved. Try again.");stopSpoke();manualFailed=false;lastError="";stateHint="Automatic sync paused";updateStatus();}
    }
    void settingsApproval(String address,boolean approve){
        if(!foreground||!hubMode())throw new IllegalStateException("Only the Central Junction may manage approved Scouts.");
        if(!permitted()||adapter()==null)throw new IllegalStateException("Allow Nearby devices first.");
        applyApproval(adapter(),address,approve);
    }
    void settingsHub(boolean start){
        if(!foreground||!documentReady||!hubMode())throw new IllegalStateException("Configure Central Junction first.");
        if(!prefs().edit().putBoolean("peerHubPaused",!start).commit())throw new IllegalStateException("Junction setting not saved.");
        if(start){lastError="";hubStartFailed=false;schedulePoll(0);}else{stopHub();stopConnectionLog();}
        updateStatus();
    }
    private Map<String,String> diagnosticPeers(){
        Map<String,String> result=new LinkedHashMap<>();
        for(String address:approved())result.put(address,peerLabel(null,address,null));
        try{BluetoothAdapter a=adapter();if(a!=null&&permitted())for(BluetoothDevice d:bonded(a))if(result.containsKey(d.getAddress()))result.put(d.getAddress(),peerLabel(d,d.getAddress(),null));}catch(Exception ignored){}
        return result;
    }
    void settingsLogToggle(){
        if(!foreground||!hubMode())throw new IllegalStateException("Only Central Junction can record a connection test.");
        long now=SystemClock.elapsedRealtime(),wall=appTime();
        if(connectionLog.recording())connectionLog.stop(now,wall);
        else if(hub!=null&&!hub.stopped)connectionLog.start(now,wall,approved());
        else throw new IllegalStateException("Start Junction first.");
    }
    String settingsLogExport(){
        if(!foreground||!hubMode()||connectionLog.recording()||!connectionLog.hasLog())throw new IllegalStateException("Stop the connection test before exporting.");
        return connectionLog.export();
    }
    private void stopConnectionLog(){if(connectionLog.recording())connectionLog.stop(SystemClock.elapsedRealtime(),appTime());}
    void open(){
        if(resettingLab||!documentReady)return;
        if(hubMode()){
            if(hubPaused()){settingsHub(true);return;}
            if(hub==null&&bluetoothReady()){hubStartFailed=false;schedulePoll(0);return;}
            ((MainActivity)activity).openWebSection("settings-connections");return;
        }
        if(!spokeMode()){((MainActivity)activity).openWebSection("settings-connections");return;}
        if(!permitted()){activity.requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT},REQUEST);return;}
        try{
            BluetoothAdapter a=adapter();
            if(a==null||!a.isEnabled()){message("Bluetooth unavailable","Turn on Bluetooth in Android settings, then pair the tablets. No Wi-Fi is required.");return;}
            if(selected(a)!=null){requestManual();return;}
            ((MainActivity)activity).openWebSection("settings-connections");
        }catch(SecurityException e){message("Bluetooth permission","Allow Nearby devices access for JiggaScout in Android settings.");}
    }
    void permissionResult(){if(permitted())open();else message("Sync not enabled","Nearby devices permission was not granted. Your local records are unchanged.");}
    private static String label(BluetoothDevice device){
        String name=device.getName();
        String address=device.getAddress(),suffix=address.length()>=5?address.substring(address.length()-5):address;
        name=safeTabletLabel(name);return (name.isEmpty()?"Paired device":name)+" ["+suffix+"]";
    }
    private void remember(BluetoothDevice peer){
        boolean wasClient=spokeMode();
        if(wasClient&&peer.getAddress().equals(prefs().getString("peerAddress","")))return;
        boolean enabled=SyncPresentation.newClientAuto(wasClient,prefs().contains("peerAuto"),prefs().getBoolean("peerAuto",true));
        stopSpoke();reconnectFailures=0;reconnectAt=0;
        if(!prefs().edit().putBoolean("peerHubMode",false).putBoolean("peerSpoke",true).putBoolean("peerAuto",enabled).putBoolean("peerConflictPending",false)
            .putString("peerAddress",peer.getAddress()).remove("peerListens").remove("peerHubPaused").remove("peerAckRevision").remove("peerJunctionRevision").remove("peerJunctionDevice").remove("lastPeerSync").remove("lastPeerCheck").commit())throw new IllegalStateException("Connection mode not saved.");
        junctionClock.clear();publishClock();cadence.reset("",SystemClock.elapsedRealtime());autoPausedForConflict=false;stateHint="";manualFailed=false;lastError="";updateStatus();schedulePoll(0);
    }
    // Read only the current event assignment table from the bundled app. The
    // device mapping itself is recorded after a completed authenticated sync.
    private void readAssignments(java.util.function.Consumer<JSONObject> callback){
        String url=web.getUrl();
        if(url==null||!url.startsWith("https://appassets.androidplatform.net/app/")){
            callback.accept(new JSONObject());return;
        }
        web.evaluateJavascript("window.JiggaScoutTabletAssignments ? JSON.stringify(window.JiggaScoutTabletAssignments()) : null",raw->{
            JSONObject result=new JSONObject();
            try{
                Object encoded=new JSONTokener(raw==null?"null":raw).nextValue();
                if(encoded instanceof String){JSONObject reply=new JSONObject((String)encoded);
                    if(reply.optBoolean("ok"))result=reply.getJSONObject("value");}
            }catch(Exception ignored){}
            if(foreground&&!activity.isFinishing())callback.accept(result);
        });
    }
    private static JSONObject assignment(JSONObject table,String id){
        if(id.isEmpty())return null;
        JSONArray rows=table.optJSONArray("assignments");if(rows==null)return null;
        for(int i=0;i<rows.length();i++){JSONObject row=rows.optJSONObject(i);
            if(row!=null&&id.equals(row.optString("device")))return row;}
        return null;
    }
    private static String station(JSONObject row){
        if(row==null)return "Assignment not reported";
        String role=row.optString("role"),slot=row.optString("slot");
        if(!slot.matches("[RB][123]")||!("junction".equals(role)||"scout".equals(role)))return "Assignment not reported";
        return ("junction".equals(role)?"Junction":"Scout")+" · "+(slot.startsWith("R")?"Red ":"Blue ")+slot.substring(1);
    }
    private static String safeTabletLabel(String value){
        if(value==null)return "";
        value=value.replaceAll("[\\p{Cntrl}]"," ").trim();
        return value.length()>120?value.substring(0,120):value;
    }
    private String peerLabel(BluetoothDevice device,String address,JSONObject row){
        String name=row==null?"":safeTabletLabel(row.optString("tablet"));
        if(name.isEmpty())name=safeTabletLabel(prefs().getString("peerTablet:"+address,""));
        if(name.isEmpty()&&device!=null)name=safeTabletLabel(device.getName());
        if(name.isEmpty())name="Remembered tablet";
        String suffix=address.length()>=5?address.substring(address.length()-5):address;
        return name+" ["+suffix+"]";
    }
    private void applyApproval(BluetoothAdapter adapter,String address,boolean approve){
        if(address==null||!address.matches("(?i)[0-9a-f]{2}(:[0-9a-f]{2}){5}"))throw new IllegalArgumentException("Invalid paired tablet.");
        boolean paired=false;for(BluetoothDevice d:adapter.getBondedDevices())if(address.equals(d.getAddress())){paired=true;break;}
        if(approve&&!paired)throw new IllegalArgumentException("Pair this tablet first.");
        if(!approve&&!approved().contains(address))throw new IllegalArgumentException("Tablet is not approved.");
        HubLoop owner=hub;PersistentLink detached;
        if(owner!=null)detached=owner.roster.change(address,approve,paired,next->prefs().edit().putStringSet("peerHubApproved",next).commit());
        else detached=new ScoutApprovalRegistry<PersistentLink>(approved()).change(address,approve,paired,next->prefs().edit().putStringSet("peerHubApproved",next).commit());
        if(detached!=null)detached.stop();if(owner!=null&&!approve)owner.failures.remove(address);hubStartFailed=false;if(owner==null&&!hubPaused())schedulePoll(0);stateHint=approve?"Scout approved":"Scout approval removed";updateStatus();
    }
    private void message(String title,String body){
        if(foreground&&!activity.isFinishing())new AlertDialog.Builder(activity).setTitle(title).setMessage(body).setPositiveButton("OK",null).show();
    }
    private void schedulePoll(long delay){main.removeCallbacks(pollTask);if(foreground)main.postDelayed(pollTask,delay);}
    void documentLost(){
        documentReady=false;generation++;pollInFlight=false;wakePending=false;main.removeCallbacks(pollTask);
        stopSpoke();stopHub();stopConnectionLog();
    }
    void documentReady(){
        if(resettingLab)return;documentReady=true;publishClock();updateStatus();schedulePoll(0);
    }
    void wakeForLocalChange(){
        if(!foreground||!documentReady)return;
        localChangeGeneration++;
        if(hubMode()){if(hub!=null)hub.revisionKnown=false;updateStatus();schedulePoll(0);return;}
        if(!spokeMode())return;
        PersistentLink link=spokeLink;
        if(link!=null){link.revisionKnown=false;link.wake();}else if(autoMode())schedulePoll(0);updateStatus();
    }
    void resume(){if(resettingLab)return;foreground=true;generation++;reconnectAt=0;publishClock();schedulePoll(0);updateStatus();}
    void pause(){
        foreground=false;generation++;pollInFlight=false;wakePending=false;main.removeCallbacks(pollTask);
        stopSpoke();stopHub();stopConnectionLog();
    }
    void cancel(){pause();}
    private void recordFailure(String reason){
        lastError=lastFailure=reason;lastFailureAt=appTime();
    }
    private void stopSpoke(){
        PersistentLink link=spokeLink;spokeLink=null;pendingManual=false;
        if(link!=null)link.stop();
    }
    private void requestManual(){
        manualFailed=false;
        PersistentLink link=spokeLink;
        if(link!=null&&!link.stopped){link.manual.set(true);link.manualAttempt=true;link.revisionKnown=false;link.wake();updateStatus();return;}
        pendingManual=true;reconnectAt=0;reconnectFailures=0;lastError="";schedulePoll(0);
    }
    private void poll(){
        if(!foreground||!documentReady)return;
        schedulePoll(PersistentCadence.HEARTBEAT_MS);
        if(hubMode()){
            if(SyncPresentation.shouldAutoStart(true,foreground,documentReady,hub!=null,hubPaused(),bluetoothReady())&&!hubStartFailed&&web.getUrl()!=null&&web.getUrl().startsWith("https://appassets.androidplatform.net/app/"))try{startHub(adapter());}catch(Exception e){recordFailure("Could not start Junction");updateStatus();}
            if(SystemClock.elapsedRealtime()-lastAuthorityPublish>=2400)publishClock();
            HubLoop owner=hub;
            if(owner!=null){for(PersistentLink link:owner.links.values())link.checkIdle();if(owner.listener.retrying())updateStatus();}
            if(owner!=null&&!pollInFlight){
                final int g=generation;final long change=localChangeGeneration;pollInFlight=true;
                web.evaluateJavascript("window.JiggaScoutPeerInfo ? JSON.stringify(window.JiggaScoutPeerInfo()) : null",raw->{
                    if(g!=generation)return;pollInFlight=false;
                    if(!foreground||hub!=owner)return;
                    try{
                        Object value=new JSONTokener(raw==null?"null":raw).nextValue();
                        if(value instanceof String){
                            JSONObject reply=new JSONObject((String)value);
                            if(reply.optBoolean("ok")){owner.announce(reply.getJSONObject("value").getString("revision"));owner.revisionKnown=change==localChangeGeneration;updateStatus();if(!owner.revisionKnown)wakePending=true;}
                        }
                    }catch(Exception ignored){}
                    if(wakePending){wakePending=false;schedulePoll(0);}
                });
            }else if(owner!=null&&pollInFlight)wakePending=true;
            return;
        }
        if(!spokeMode())return;
        if(spokeLink!=null){spokeLink.checkIdle();return;} // worker owns event wakes and heartbeat
        if((!autoMode()||autoPausedForConflict)&&!pendingManual)return;
        if(!permitted()){pollHint="Nearby devices permission missing";updateStatus();return;}
        long now=SystemClock.elapsedRealtime();
        if(now<reconnectAt){pollHint="Reconnect in "+((reconnectAt-now+999)/1000)+" s";updateStatus();schedulePoll(reconnectAt-now);return;}
        try{
            BluetoothAdapter a=adapter();BluetoothDevice peer=a!=null&&a.isEnabled()?selected(a):null;
            if(peer==null){
                recordFailure("Bluetooth off or remembered partner not paired");
                reconnectAt=now+PersistentCadence.reconnectDelay(++reconnectFailures);pollHint="Bluetooth unavailable";updateStatus();schedulePoll(reconnectAt-now);return;
            }
            PersistentLink link=new PersistentLink(a,peer,null,null);link.manual.set(pendingManual);link.manualAttempt=pendingManual;
            pendingManual=false;spokeLink=link;pollHint="Connecting to Junction";lastError="";manualFailed=false;updateStatus();
            new Thread(link,"scout-persistent-conduit").start();
        }catch(Exception e){recordFailure(e.getMessage()==null?"Could not open Bluetooth":e.getMessage());reconnectAt=now+PersistentCadence.reconnectDelay(++reconnectFailures);schedulePoll(reconnectAt-now);updateStatus();}
    }
    private void startHub(BluetoothAdapter a){
        if(hub!=null||!foreground||!documentReady||hubPaused()||!hubMode())return;
        Set<String> allowed=approved();
        // An empty Junction can start before its Scout approvals are configured. Admission below
        // still rejects every peer until explicit durable approval.
        if(allowed.size()>5){hubStartFailed=true;stateHint="Too many approved Scouts. Remove approvals in Connections.";updateStatus();return;}
        publishClock();stateHint="";HubLoop loop=new HubLoop(a,allowed);hub=loop;updateStatus();new Thread(loop,"scout-bluetooth-hub").start();schedulePoll(0);
    }
    private void stopHub(){
        HubLoop loop=hub;if(loop!=null){loop.stop();stateHint="";updateStatus();}
    }
    private final class HubLoop implements Runnable {
        final BluetoothAdapter adapter;final ScoutApprovalRegistry<PersistentLink> roster;
        final ConcurrentHashMap<String,PersistentLink> links;
        final ReentrantLock mergeGate=new ReentrantLock(true);
        volatile boolean stopped;volatile Session active;
        final JunctionListener<BluetoothSocket> listener;
        volatile String revision="";volatile boolean revisionKnown;
        final Set<String> failures=ConcurrentHashMap.newKeySet();
        HubLoop(BluetoothAdapter adapter,Set<String> allowed){
            this.adapter=adapter;roster=new ScoutApprovalRegistry<>(allowed);links=roster.links;
            listener=new JunctionListener<>(new JunctionListener.Driver<BluetoothSocket>(){
                public JunctionListener.Acceptor<BluetoothSocket> open()throws Exception{
                    if(!permitted())throw new IOException("Nearby devices permission missing");
                    if(!adapter.isEnabled())throw new IOException("Bluetooth is off");
                    BluetoothServerSocket server=adapter.listenUsingRfcommWithServiceRecord("JiggaScout persistent sync",service());
                    return new JunctionListener.Acceptor<BluetoothSocket>(){
                        public BluetoothSocket accept()throws IOException{return server.accept();}
                        public void close()throws IOException{server.close();}
                    };
                }
                public void attempting(){main.post(()->{if(hub==HubLoop.this&&!stopped){
                    listenerAttempts++;lastListenerAttemptAt=appTime();connectionLog.listenerAttempt(SystemClock.elapsedRealtime(),appTime());updateStatus();
                }});}
                public void listening(){main.post(()->{if(hub==HubLoop.this&&!stopped){
                    lastListenerReadyAt=appTime();connectionLog.listenerReady(SystemClock.elapsedRealtime(),appTime());updateStatus();schedulePoll(0);
                }});}
                public void accepted(BluetoothSocket incoming)throws Exception{acceptPeer(incoming);}
                public void peerFailure(BluetoothSocket incoming,Exception error){
                    final String reason="Incoming Scout rejected: "+(error.getMessage()==null?"Peer setup failed":error.getMessage());
                    main.post(()->{if(hub==HubLoop.this&&!stopped){connectionLog.listenerPeerFailure(SystemClock.elapsedRealtime(),appTime(),reason);recordFailure(reason);updateStatus();}});
                }
                public void recovering(String stage,Exception error,long delay){
                    final String reason=stage+": "+(error.getMessage()==null?"Bluetooth listener stopped":error.getMessage());
                    main.post(()->{if(hub==HubLoop.this&&!stopped){
                        listenerRetries++;lastListenerFailure=reason;lastListenerFailureAt=appTime();connectionLog.listenerRetry(SystemClock.elapsedRealtime(),appTime(),reason,delay);
                        recordFailure(reason);updateStatus();schedulePoll(0);
                    }});
                }
            });
        }
        String listenerHint(){return "Junction listener retry in "+((listener.retryRemaining()+999)/1000)+" s";}
        int connectedCount(){int count=0;for(PersistentLink link:links.values())if(link.liveConnected())count++;return count;}
        void announce(String next){
            if(next==null||next.isEmpty()||next.equals(revision))return;
            revision=next;for(PersistentLink link:links.values())link.notice(next);
        }
        void acceptPeer(BluetoothSocket incoming)throws Exception{
            if(stopped){incoming.close();return;}
            BluetoothDevice peer=incoming.getRemoteDevice();
            if(!roster.allowed(peer.getAddress())||peer.getBondState()!=BluetoothDevice.BOND_BONDED){
                incoming.close();main.post(()->{if(hub==this&&!stopped){connectionLog.listenerPeerFailure(SystemClock.elapsedRealtime(),appTime(),"Unapproved or unpaired tablet rejected");recordFailure("Unapproved or unpaired tablet rejected");stateHint="Unapproved tablet rejected";updateStatus();}});return;
            }
            String address=peer.getAddress();PersistentLink link=new PersistentLink(adapter,peer,this,incoming);
            PersistentLink old;
            try{old=roster.admit(address,peer.getBondState()==BluetoothDevice.BOND_BONDED,link);}
            catch(SecurityException denied){incoming.close();return;}
            try{
                if(old!=null)old.stop();failures.remove(address);
                if(stopped||!roster.current(address,link)){links.remove(address,link);link.stop();return;}
                new Thread(link,"scout-persistent-junction-peer").start();
            }catch(Exception error){links.remove(address,link);link.stop();throw error;}
        }
        void stop(){
            stopped=true;listener.stop();
            for(PersistentLink link:links.values())link.stop();
        }
        public void run(){
            try{listener.run();}
            finally{
                stop();
                main.post(()->{if(hub==this){hub=null;stateHint="";updateStatus();if(foreground&&!hubPaused())schedulePoll(0);}});
            }
        }
    }
    /**
     * One authenticated RFCOMM connection per approved peer. The reader
     * demultiplexes heartbeat/notices; one worker exchanges causal snapshots.
     * The Junction grants only one transaction at a time across all peers,
     * and no Bluetooth write is done on the UI thread.
     */
    private final class PersistentLink implements Runnable {
        final BluetoothAdapter adapter;final BluetoothDevice peer;final HubLoop owner;
        final boolean hubSide;
        final AtomicBoolean manual=new AtomicBoolean();
        final PersistentCadence policy=new PersistentCadence();
        volatile BluetoothSocket socket;
        volatile PersistentWire wire;
        volatile Session transaction;
        volatile boolean stopped=false,connected=false,conflict=false;
        final SnapshotBaseline baseline=new SnapshotBaseline();
        final long diagnosticToken;
        volatile String confirmedRevision="",observedRevision="",confirmedRemote="",confirmedDeviceId="";
        volatile boolean revisionKnown,manualAttempt;volatile long observedChange=-1;
        private String txSnapshot="snapshot",rxSnapshot="snapshot";
        boolean liveConnected(){PersistentWire w=wire;return connected&&!stopped&&w!=null&&!w.isClosed()&&w.idleMs()<PersistentCadence.DEAD_MS;}
        boolean confirmedClient(){return SyncPresentation.confirmed(liveConnected(),!revisionKnown||observedChange!=localChangeGeneration,observedRevision,confirmedRevision)
            &&!confirmedRemote.isEmpty()&&confirmedRemote.equals(incomingRevision.get());}
        void logFrame(boolean tx,String raw,long bytes){
            if(!hubSide)return;
            String type="";
            try{JSONObject frame=new JSONObject(raw);type=frame.optString("type");if("snapshot".equals(type)){
                type="delta".equals(frame.optString("mode"))?"snapshot-delta":"snapshot";
                if(tx)txSnapshot=type;else rxSnapshot=type;
            }else if("snapshot-piece".equals(type))type=tx?txSnapshot:rxSnapshot;}catch(Exception ignored){}
            connectionLog.frame(peer.getAddress(),diagnosticToken,tx,type,bytes);
        }
        final AtomicReference<String> incomingRevision=new AtomicReference<>("");
        volatile String outgoingRevision="",pingId="";
        volatile long pingSent=0;
        String sentNotice="";
        PersistentLink(BluetoothAdapter a,BluetoothDevice p,HubLoop owner,BluetoothSocket accepted){
            adapter=a;peer=p;this.owner=owner;hubSide=owner!=null;socket=accepted;
            diagnosticToken=hubSide?connectionLog.accepted(p.getAddress(),label(p),SystemClock.elapsedRealtime(),appTime()):0;
        }
        void wake(){PersistentWire w=wire;if(w!=null)w.wake();}
        // Independent supervisor also detects an idle Bluetooth write stuck
        // in the OS. Do not time out a granted/manual conflict transaction.
        void checkIdle(){
            PersistentWire w=wire;
            if(!stopped&&w!=null&&transaction==null&&w.idleMs()>=PersistentCadence.DEAD_MS+PersistentCadence.HEARTBEAT_MS){
                recordFailure((hubSide?"Scout":"Junction")+" heartbeat timed out");if(hubSide)owner.failures.add(peer.getAddress());
                stop();
            }
        }
        void notice(String revision){outgoingRevision=revision;wake();}
        boolean alive(){return !stopped&&foreground&&documentReady&&(hubSide?!owner.stopped&&owner.roster.current(peer.getAddress(),this):true);}
        void stop(){
            stopped=true;Session s=transaction;if(s!=null)s.cancel();
            PersistentWire w=wire;if(w!=null)w.close();
            BluetoothSocket sock=socket;if(sock!=null)try{sock.close();}catch(IOException ignored){}
        }
        JSONObject packet(String type)throws JSONException{return new JSONObject().put("type",type);}
        void send(JSONObject frame)throws Exception{
            if(!alive()||wire==null)throw new IOException("Connection closed");
            wire.send(frame.toString());
        }
        JSONObject response(long timeout)throws Exception{
            return new JSONObject(wire.receive(timeout));
        }
        void refreshStatus(String hint){
            main.post(()->{if(hubSide?hub==owner&&owner.links.get(peer.getAddress())==this:spokeLink==this){if(!hubSide)pollHint=hint;updateStatus();}});
        }
        // Reader thread consumes control messages; everything else is queued
        // for the worker/session transaction in original wire order.
        boolean control(String raw)throws Exception{
            JSONObject frame=new JSONObject(raw);String type=frame.optString("type");
            if("notice".equals(type)&&!hubSide){
                String value=frame.optString("revision","");
                if(value.isEmpty()||value.length()>128)throw new IOException("Invalid revision notice");
                incomingRevision.set(value);refreshStatus("Connected · pending sync");wake();return true;
            }
            if("ping".equals(type)&&hubSide){
                long received=System.currentTimeMillis();
                connectionLog.heartbeat(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),appTime());
                send(packet("pong").put("id",frame.optString("id","")).put("revision",owner.revision).put("junctionReceivedMs",received).put("junctionSentMs",System.currentTimeMillis()));
                main.post(()->{if(hub==owner){prefs().edit().putLong("lastPeerCheck",appTime()).apply();updateStatus();}});return true;
            }
            if("pong".equals(type)&&!hubSide){
                if(frame.optString("id","").equals(pingId)){
                    acceptClock(peer,frame,pingSent,SystemClock.elapsedRealtime());
                    String revision=frame.optString("revision","");
                    if(!revision.isEmpty()&&revision.length()<=128&&!revision.equals(incomingRevision.getAndSet(revision)))wake();
                    main.post(()->{if(spokeLink==this){prefs().edit().putLong("lastPeerCheck",appTime()).apply();updateStatus();}});
                }
                return true;
            }
            return false;
        }
        // Optional self-reported display name is scoped to the authenticated
        // bonded link and compatible with older peers which omit it. It is not
        // a model assignment or authorization assertion.
        void rememberPeerTablet(JSONObject hello){
            String name=safeTabletLabel(hello.optString("tablet",""));
            if(name.isEmpty())return;
            main.post(()->{if(alive()&&(hubSide?hub==owner:spokeLink==this)){
                prefs().edit().putString("peerTablet:"+peer.getAddress(),name).apply();updateStatus();
            }});
        }
        void flushNotice()throws Exception{
            String latest=outgoingRevision;
            if(!latest.isEmpty()&&!latest.equals(sentNotice)){
                send(packet("notice").put("revision",latest));sentNotice=latest;
            }
        }
        @Override public void run(){
            String error="";
            try{
                if(!hubSide){
                    socket=peer.createRfcommSocketToServiceRecord(service());
                    if(!alive())throw new IOException("Connection cancelled");
                    // Android connect can block; closing the socket releases it.
                    Runnable deadline=()->{if(!connected&&wire==null){BluetoothSocket s=socket;if(s!=null)try{s.close();}catch(IOException ignored){}}};
                    main.postDelayed(deadline,12000);
                    try{socket.connect();}finally{main.removeCallbacks(deadline);}
                }
                if(!alive())throw new IOException("Connection cancelled");
                wire=new PersistentWire(socket.getInputStream(),socket.getOutputStream(),socket,this::control,traffic(peer),this::logFrame);wire.start();
                if(hubSide){
                    JSONObject hello=response(12000);
                    if(!"persistent-hello".equals(hello.optString("type"))||!WIRE_PROTOCOL.equals(hello.optString("protocol")))throw new IOException("Update every participating tablet to the same JiggaScout version (Lab Beta 6 or later)");
                    rememberPeerTablet(hello);
                    send(packet("persistent-ready").put("protocol",WIRE_PROTOCOL).put("tablet",safeTabletLabel(localName()+" #"+localId)));connected=true;connectionLog.connected(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),appTime());notice(owner.revision);refreshStatus("Connected");
                    hubLoop();
                }else{
                    send(packet("persistent-hello").put("protocol",WIRE_PROTOCOL).put("tablet",safeTabletLabel(localName()+" #"+localId)));
                    JSONObject hello=response(12000);
                    if(!"persistent-ready".equals(hello.optString("type"))||!WIRE_PROTOCOL.equals(hello.optString("protocol")))throw new IOException("Update the Junction and participating tablets to the same JiggaScout version (Lab Beta 6 or later)");
                    rememberPeerTablet(hello);
                    connected=true;refreshStatus("Connected · waiting for changes");conduitLoop();
                }
            }catch(Exception e){if(!stopped)error=e.getMessage()==null?"Connection interrupted":e.getMessage();}
            finally{
                connected=false;stop();final String reason=error;
                if(hubSide){
                    owner.links.remove(peer.getAddress(),this);
                    connectionLog.disconnected(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),appTime(),reason);
                    main.post(()->{if(hub==owner){if(!reason.isEmpty()&&owner.roster.allowed(peer.getAddress())&&!owner.links.containsKey(peer.getAddress())){owner.failures.add(peer.getAddress());recordFailure(reason);prefs().edit().putString("peerError:"+peer.getAddress(),reason).apply();}updateStatus();}});
                }else main.post(()->{
                    if(spokeLink!=this)return;spokeLink=null;
                    if(!reason.isEmpty()){recordFailure(reason);if(manualAttempt||!autoMode())manualFailed=true;}
                    if(conflict){autoPausedForConflict=true;prefs().edit().putBoolean("peerConflictPending",true).apply();pollHint="Review conflict";}
                    else if(autoMode()&&foreground){
                        // A fast first retry, then bounded exponential reconnect.
                        reconnectAt=SystemClock.elapsedRealtime()+PersistentCadence.reconnectDelay(++reconnectFailures);
                        pollHint="Reconnect in "+((reconnectAt-SystemClock.elapsedRealtime()+999)/1000)+" s";
                        schedulePoll(Math.max(0,reconnectAt-SystemClock.elapsedRealtime()));
                    }else {pollHint="Disconnected";if(!reason.isEmpty()&&foreground)message("Sync not confirmed",reason+"\n\nLocal records are preserved. Reconnect and Sync again.");}
                    if(pendingManual)schedulePoll(0);
                    updateStatus();
                });
            }
        }
        void hubLoop()throws Exception{
            while(alive()&&!wire.isClosed()){
                flushNotice();
                String raw=wire.next(PersistentCadence.HEARTBEAT_MS);
                if(raw==null||raw.isEmpty()){
                    if(wire.idleMs()>=PersistentCadence.DEAD_MS)throw new IOException("Scout heartbeat lost");
                    continue;
                }
                JSONObject request=new JSONObject(raw);
                if(!"sync-request".equals(request.optString("type")))throw new IOException("Unexpected Junction request");
                boolean automatic=request.optBoolean("automatic",true);
                if(!owner.mergeGate.tryLock(5,TimeUnit.SECONDS)){send(packet("sync-busy"));continue;}
                try{
                    if(!alive())throw new IOException("Junction stopped");
                    Session session=new Session(adapter,peer,true,false,true,socket);session.persistentWire=wire;
                    session.parentLink=this;transaction=session;owner.active=session;refreshStatus("Syncing");
                    send(packet("sync-granted"));
                    runExchange(session,automatic);
                    // A committed snapshot may have changed Junction records.
                    // Wake all peers via the actual persisted revision.
                    main.post(()->{if(hub==owner)schedulePoll(0);});
                }finally{transaction=null;owner.active=null;owner.mergeGate.unlock();refreshStatus("Connected");}
            }
            if(alive()&&wire.isClosed())throw new IOException(wire.failureReason());
        }
        void conduitLoop()throws Exception{
            long nextPing=0;
            while(alive()&&!wire.isClosed()){
                if(!autoMode()&&!manual.get())break;
                long now=SystemClock.elapsedRealtime();
                if(wire.idleMs()>=PersistentCadence.DEAD_MS)throw new IOException("Junction heartbeat lost");
                if(now>=nextPing){
                    pingSent=now;pingId=Long.toString(now);send(packet("ping").put("id",pingId));
                    nextPing=now+PersistentCadence.HEARTBEAT_MS;
                }
                long change=localChangeGeneration;Session probe=new Session(adapter,peer,false,true,false,socket);probe.persistentWire=wire;
                JSONObject info=probe.resultObject("JiggaScoutPeerInfo");
                String local=info.getString("revision");boolean editing=info.getBoolean("editing");observedRevision=local;observedChange=change;revisionKnown=change==localChangeGeneration;
                boolean manualNow=manual.getAndSet(false);if(manualNow)manualAttempt=true;
                if(policy.needsMerge(local,incomingRevision.get(),editing,autoPausedForConflict,manualNow,now)){
                    String noticeBefore=incomingRevision.get();
                    send(packet("sync-request").put("automatic",!manualNow));
                    JSONObject grant=response(12000);
                    if("sync-busy".equals(grant.optString("type"))){
                        if(manualNow)manual.set(true);refreshStatus("Junction busy · retry");
                        wire.next(1000);continue;
                    }
                    if(!"sync-granted".equals(grant.optString("type")))throw new IOException("Invalid sync grant");
                    Session session=new Session(adapter,peer,false,!manualNow,false,socket);session.persistentWire=wire;
                    transaction=session;refreshStatus("Syncing");
                    try{runExchange(session,!manualNow);}
                    finally{transaction=null;}
                    policy.committed(session.committedRevision,session.remoteCommittedRevision,SystemClock.elapsedRealtime());
                    // Do not swallow a notice that arrived after the snapshot.
                    incomingRevision.compareAndSet(noticeBefore,policy.hubAck());
                    main.post(()->{if(spokeLink==this){autoPausedForConflict=false;reconnectFailures=0;prefs().edit().putBoolean("peerConflictPending",false).apply();updateStatus();}});
                    if(!autoMode()&&!manual.get())break;
                    refreshStatus("Connected · watching for changes");
                    // Read records again after each exchange; a local save may
                    // have happened while the transaction was in flight.
                    continue;
                }
                refreshStatus(editing?"Connected · editing":autoPausedForConflict?"Connected · review conflict":"Connected · watching for changes");
                String unexpected=wire.next(Math.max(1,nextPing-SystemClock.elapsedRealtime()));
                if(unexpected!=null&&!unexpected.isEmpty())throw new IOException("Unexpected Scout frame");
            }
            if(alive()&&wire.isClosed())throw new IOException(wire.failureReason());
        }
        void runExchange(Session session,boolean automatic)throws Exception{
            long started=SystemClock.elapsedRealtime();
            main.post(()->{if(hubSide?hub==owner:spokeLink==this){lastAttempt=appTime();updateStatus();}});
            Runnable watchdog=()->session.cancel();
            main.postDelayed(watchdog,automatic?(baseline.local==null?90000:25000):180000);
            try{
                JSONObject local=session.resultObject("JiggaScoutPeerCapture");
                session.baseline=baseline;session.forceFull=!automatic;
                session.exchange(null,null,local,null);
                confirmedDeviceId=session.remoteDeviceId;confirmedRevision=session.committedRevision;
                confirmedRemote=hubSide?session.committedRevision:session.remoteCommittedRevision;manualAttempt=false;
                if(hubSide){connectionLog.sync(peer.getAddress(),diagnosticToken,SystemClock.elapsedRealtime(),appTime(),SystemClock.elapsedRealtime()-started);owner.failures.remove(peer.getAddress());}
                final long duration=SystemClock.elapsedRealtime()-started;
                main.post(()->{
                    if(hubSide?hub!=owner||!owner.roster.current(peer.getAddress(),this):spokeLink!=this)return;
                    SharedPreferences.Editor edit=prefs().edit().putLong("lastPeerCheck",appTime()).putLong("lastPeerSync",appTime()).putLong("peerLast:"+peer.getAddress(),appTime()).remove("peerError:"+peer.getAddress());
                    if(!hubSide)edit.putString("peerJunctionDevice",session.remoteDeviceId).putString("peerAckRevision",session.committedRevision).putString("peerJunctionRevision",session.remoteCommittedRevision).putBoolean("peerConflictPending",false);
                    edit.apply();lastFullDuration=duration;manualFailed=false;lastError="";stateHint="";updateStatus();
                    if(!hubSide&&!automatic&&foreground)Toast.makeText(activity,"Sync complete · both tablets up to date",Toast.LENGTH_SHORT).show();
                });
            }catch(Exception e){
                String detail=e.getMessage()==null?"Exchange interrupted":e.getMessage();
                if(session.needsReview||detail.contains("Conflict")||detail.contains("conflict")||detail.contains("Duplicate record")){
                    conflict=true;try{send(packet("conflict"));}catch(Exception ignored){}
                }
                if(!hubSide&&!automatic&&!conflict&&autoMode())main.post(()->{if(foreground)message("Sync not confirmed",detail+"\n\nSaved local records are retained; retry.");});
                // Discard remaining frames on this socket after any failed
                // transaction. Reconnect and fully reconcile the durable data.
                throw e;
            }finally{main.removeCallbacks(watchdog);}
        }
    }
    /** Both acknowledged merged snapshots are retained only for this authenticated socket,
     * and only after the complete two-party durable merge handshake. */
    private static final class SnapshotBaseline {
        JSONObject local,remote;
        String localDigest,remoteDigest;
        void commit(JSONObject localMerged,String remoteId)throws JSONException{
            JSONObject remoteMerged=aliasDevice(localMerged,remoteId);
            String ld=snapshotDigest(localMerged),rd=snapshotDigest(remoteMerged);
            local=localMerged;remote=remoteMerged;localDigest=ld;remoteDigest=rd;
        }
    }
    // Share the immutable packed arrays for the two identities; do not
    // retain two independent copies of a full event per connected peer.
    private static JSONObject aliasDevice(JSONObject object,String id)throws JSONException{
        JSONObject result=new JSONObject();
        Iterator<String> keys=object.keys();while(keys.hasNext()){String key=keys.next();result.put(key,"deviceId".equals(key)?id:object.get(key));}
        return result;
    }
    private static String mergeDigest(JSONObject result)throws JSONException{return snapshotDigest(aliasDevice(result.getJSONObject("state"),"shared"));}
    private static void canonicalJSON(Object value,StringBuilder out)throws JSONException{
        if(value==null||value==JSONObject.NULL){out.append("null");return;}
        if(value instanceof JSONObject){
            JSONObject object=(JSONObject)value;List<String> keys=new ArrayList<>();
            Iterator<String> iterator=object.keys();while(iterator.hasNext())keys.add(iterator.next());Collections.sort(keys);
            out.append('{');boolean comma=false;for(String key:keys){if(comma)out.append(',');comma=true;out.append(JSONObject.quote(key)).append(':');canonicalJSON(object.get(key),out);}out.append('}');
        }else if(value instanceof JSONArray){
            JSONArray array=(JSONArray)value;out.append('[');for(int i=0;i<array.length();i++){if(i>0)out.append(',');canonicalJSON(array.get(i),out);}out.append(']');
        }else if(value instanceof String)out.append(JSONObject.quote((String)value));else out.append(value.toString());
    }
    private static String snapshotDigest(JSONObject object)throws JSONException{
        StringBuilder canonical=new StringBuilder();canonicalJSON(object,canonical);
        return SnapshotBytes.digest(SnapshotBytes.bytes(canonical.toString()));
    }
    private final class Session {
        final BluetoothDevice peer; final boolean listen,automatic,hubSession;
        volatile boolean cancelled=false,remoteAuto=false,needsReview=false;
        String committedRevision="",remoteCommittedRevision="",remoteDeviceId="";
        PersistentWire persistentWire;
        PersistentLink parentLink;
        SnapshotBaseline baseline;
        boolean forceFull=true;
        String capturedLocalDigest,capturedRemoteDigest;
        long firstReceivedMs=0;
        volatile BluetoothSocket socket;
        volatile AlertDialog question; volatile CountDownLatch questionLatch;
        Session(BluetoothAdapter a,BluetoothDevice p,boolean l,boolean automatic,boolean hubSession,BluetoothSocket accepted){peer=p;listen=l;this.automatic=automatic;this.hubSession=hubSession;socket=accepted;}
        boolean authorized(){return !hubSession||parentLink!=null&&parentLink.alive();}
        void check() throws IOException {if(cancelled||!authorized()||persistentWire!=null&&persistentWire.isClosed())throw new IOException("Sync cancelled, disconnected or timed out");}
        void close(){
            if(persistentWire!=null)persistentWire.close();
            BluetoothSocket s=socket;if(s!=null)try{s.close();}catch(IOException ignored){}
        }
        void cancel(){
            cancelled=true;close();
            CountDownLatch latch=questionLatch;if(latch!=null)latch.countDown();
            main.post(()->{if(question!=null){question.dismiss();question=null;}});
        }
        JSONObject js(String function,Object... args) throws Exception {
            check();
            StringBuilder code=new StringBuilder("JSON.stringify(window.").append(function).append("(");
            for(int i=0;i<args.length;i++){if(i>0)code.append(",");code.append("JSON.parse(").append(JSONObject.quote(args[i] instanceof String?JSONObject.quote((String)args[i]):args[i].toString())).append(")");}
            code.append("))");
            AtomicReference<String> result=new AtomicReference<>();CountDownLatch done=new CountDownLatch(1);
            main.post(()->{if(cancelled||!authorized()||activity.isFinishing()||!foreground){done.countDown();return;}web.evaluateJavascript(code.toString(),json->{
                result.set(json);
                if("JiggaScoutPeerApplyLive".equals(function)){
                    try{Object v=new JSONTokener(json).nextValue();JSONObject reply=new JSONObject((String)v);
                        if(reply.optBoolean("ok")&&reply.getJSONObject("value").optBoolean("reloadRequired"))web.reload();
                    }catch(Exception ignored){}
                }
                done.countDown();
            });});
            if(!done.await(20,TimeUnit.SECONDS))throw new IOException("App did not respond");
            check();
            Object decoded=new JSONTokener(result.get()==null?"null":result.get()).nextValue();
            if(!(decoded instanceof String))throw new IOException("App not ready for sync");
            JSONObject response=new JSONObject((String)decoded);
            if(!response.optBoolean("ok"))throw new IOException(response.optString("error","Sync operation failed"));
            return response;
        }
        JSONObject resultObject(String f,Object... args) throws Exception {return js(f,args).getJSONObject("value");}
        int choose(String title,String body,String... options) throws Exception {
            check();AtomicReference<Integer> choice=new AtomicReference<>(-1);CountDownLatch done=new CountDownLatch(1);questionLatch=done;
            main.post(()->{
                if(cancelled||!authorized()||activity.isFinishing()||!foreground){done.countDown();return;}
                question=new AlertDialog.Builder(activity).setTitle(title).setMessage(body)
                    .setPositiveButton(options[0],(d,w)->{choice.set(0);done.countDown();})
                    .setNegativeButton("Cancel",(d,w)->done.countDown())
                    .setOnCancelListener(d->done.countDown()).create();
                if(options.length>1)question.setButton(AlertDialog.BUTTON_NEUTRAL,options[1],(d,w)->{choice.set(1);done.countDown();});
                question.setCanceledOnTouchOutside(false);question.show();
            });
            long end=SystemClock.elapsedRealtime()+135000;boolean completed=false;
            while(SystemClock.elapsedRealtime()<end&&!cancelled&&(persistentWire==null||!persistentWire.isClosed())){if(done.await(1,TimeUnit.SECONDS)){completed=true;break;}}
            questionLatch=null;
            main.post(()->{if(question!=null){question.dismiss();question=null;}});
            check(); if(!completed||choice.get()<0)throw new IOException("Sync cancelled; review records and try again");
            return choice.get();
        }
        void send(DataOutputStream out,JSONObject data)throws Exception{
            check();if(persistentWire==null)throw new IOException("Persistent session required");persistentWire.send(data.toString());
        }
        JSONObject recv(DataInputStream in)throws Exception{
            check();if(persistentWire==null)throw new IOException("Persistent session required");return new JSONObject(persistentWire.receive(180000));
        }
        JSONObject packet(String type)throws JSONException{return new JSONObject().put("type",type);}
        JSONObject expect(DataInputStream in,String type)throws Exception{
            JSONObject frame=recv(in);
            if("conflict".equals(frame.optString("type"))){needsReview=true;throw new IOException("Conflict requires manual sync");}
            if(!type.equals(frame.optString("type")))throw new IOException("Other tablet cancelled or has incompatible sync software");return frame;
        }
        void apply(JSONObject local,JSONObject plan)throws Exception{
            check();
            // Local storage transaction is recoverable by the app after interrupted writes.
            JSONObject answer=resultObject("JiggaScoutPeerApplyLive",local,plan.getJSONObject("state"),automatic||hubSession);
            committedRevision=answer.getString("revision");
        }
        JSONObject plan(JSONObject local,JSONObject remote,JSONObject choices,String resolver,String authority)throws Exception{
            return resultObject("JiggaScoutPeerPlan",local,remote,choices,resolver,authority);
        }
        String summary(JSONObject plan)throws JSONException{
            return "Changes to this tablet: "+plan.getInt("localChanges")+"\nChanges to the other tablet: "+plan.getInt("remoteChanges")+"\nConflicts resolved: "+plan.getJSONArray("resolved").length()+"\n\nBoth tablets keep individual scouting records. Review the chosen observation, form or lineup.";
        }
        JSONObject withJunctionClock(JSONObject frame,long receivedMs)throws JSONException{
            if(hubSession)frame.put("junctionReceivedMs",receivedMs).put("junctionSentMs",System.currentTimeMillis());
            return frame;
        }
        void sendSnapshot(DataInputStream in,DataOutputStream out,JSONObject local,boolean localAutomatic,long clockAt)throws Exception{
            capturedLocalDigest=snapshotDigest(local);
            JSONObject value=local;boolean delta=false;
            if(!forceFull&&baseline!=null&&baseline.local!=null&&local.optString("deviceId").equals(baseline.local.optString("deviceId"))){
                JSONObject candidate=resultObject("JiggaScoutPeerDelta",baseline.local,local);
                if(SnapshotBytes.bytes(candidate.toString()).length<SnapshotBytes.bytes(local.toString()).length){value=candidate;delta=true;}
            }
            byte[] data=SnapshotBytes.bytes(value.toString());
            if(data.length<2||data.length>SnapshotBytes.MAX)throw new IOException("Sync dataset exceeds wire budget; export backup");
            JSONObject header=packet("snapshot").put("protocol",WIRE_PROTOCOL).put("automatic",localAutomatic)
                .put("mode",delta?"delta":"full").put("target",capturedLocalDigest);
            if(delta)header.put("base",baseline.localDigest);
            // Small deltas are unencoded JSON in a single application frame.
            if(data.length<=SnapshotBytes.CHUNK){
                send(out,withJunctionClock(header.put("data",value),clockAt));
            }else{
                int pieces=SnapshotBytes.count(data.length);
                send(out,withJunctionClock(header.put("bytes",data.length).put("pieces",pieces).put("sha",SnapshotBytes.digest(data)),clockAt));
                // Acknowledging each chunk prevents flooding the bounded queue.
                JSONObject ready=expect(in,"snapshot-ready");if(ready.optInt("pieces",-1)!=pieces)throw new IOException("Invalid chunk readiness");
                for(int i=0;i<pieces;i++){
                    send(out,packet("snapshot-piece").put("index",i).put("data",SnapshotBytes.chunk(data,i)));
                    if(expect(in,"snapshot-piece-ok").optInt("index",-1)!=i)throw new IOException("Invalid chunk acknowledgement");
                }
            }
            traffic(peer).snapshotSent(delta);
        }
        JSONObject receiveSnapshot(DataInputStream in,DataOutputStream out,JSONObject header)throws Exception{
            if(!"snapshot".equals(header.optString("type"))||!WIRE_PROTOCOL.equals(header.optString("protocol")))throw new IOException("Update all participating tablets to the same JiggaScout version (Lab Beta 6 or later)");
            String mode=header.optString("mode"),target=header.optString("target");
            boolean delta="delta".equals(mode);
            if((!delta&&!"full".equals(mode))||!SnapshotBytes.hashOk(target))throw new IOException("Invalid snapshot metadata");
            // A missing/mismatched baseline aborts the socket; automatic
            // reconnect starts with a complete fresh snapshot, never guesses.
            if(delta&&(forceFull||baseline==null||baseline.remote==null||!baseline.remoteDigest.equals(header.optString("base"))))throw new IOException("Delta baseline missing; reconnect for full recovery");
            JSONObject payload;
            if(header.has("data")){
                payload=header.getJSONObject("data");
                if(SnapshotBytes.bytes(payload.toString()).length>SnapshotBytes.CHUNK||header.has("pieces"))throw new IOException("Invalid inline snapshot size");
            }else{
                int pieces=header.optInt("pieces",-1);
                SnapshotBytes.Receiver receiver=new SnapshotBytes.Receiver(header.optInt("bytes",-1),pieces,header.optString("sha"));
                send(out,packet("snapshot-ready").put("pieces",pieces));
                for(int i=0;i<pieces;i++){
                    JSONObject piece=expect(in,"snapshot-piece");
                    receiver.accept(piece.optInt("index",-1),piece.getString("data"));
                    send(out,packet("snapshot-piece-ok").put("index",i));
                }
                payload=new JSONObject(receiver.finish());
            }
            JSONObject snapshot=delta?resultObject("JiggaScoutPeerRebuild",baseline.remote,payload):payload;
            capturedRemoteDigest=snapshotDigest(snapshot);
            if(!target.equals(capturedRemoteDigest))throw new IOException("Snapshot digest mismatch; retry full recovery");
            traffic(peer).snapshotReceived(delta);
            return snapshot;
        }
        void exchange(DataInputStream in,DataOutputStream out,JSONObject local,JSONObject firstFrame)throws Exception{
            JSONObject remote;
            if(listen){
                JSONObject frame=firstFrame==null?expect(in,"snapshot"):firstFrame;
                long receivedMs=firstFrame==null?System.currentTimeMillis():firstReceivedMs;
                remoteAuto=frame.optBoolean("automatic",false);
                remote=receiveSnapshot(in,out,frame);
                sendSnapshot(in,out,local,remoteAuto,receivedMs);
            }else{
                long sent=SystemClock.elapsedRealtime();
                sendSnapshot(in,out,local,automatic,0);
                JSONObject reply=expect(in,"snapshot");long received=SystemClock.elapsedRealtime();
                remote=receiveSnapshot(in,out,reply);
                acceptClock(peer,reply,sent,received);
            }
            remoteDeviceId=remote.getString("deviceId");
            String resolver=listen?remoteDeviceId:local.getString("deviceId");
            String authority=hubSession?local.getString("deviceId"):remoteDeviceId;
            JSONObject choices=new JSONObject(), result;
            if(!listen){
                result=plan(local,remote,choices,resolver,authority);
                JSONArray conflicts=result.getJSONArray("conflicts");
                if(automatic&&conflicts.length()>0){needsReview=true;send(out,packet("conflict"));throw new IOException("Conflict requires manual sync");}
                for(int i=0;i<conflicts.length();i++){
                    JSONObject conflict=conflicts.getJSONObject(i);
                    int selection=choose("Conflicting edit ("+(i+1)+"/"+conflicts.length()+")","THIS TABLET\n"+conflict.getString("local")+"\n\nOTHER TABLET\n"+conflict.getString("remote")+"\n\nChoose one complete scouting record.","Keep this","Keep other");
                    choices.put(conflict.getString("key"),(selection==0?local:remote).getString("deviceId"));
                }
                result=plan(local,remote,choices,resolver,authority);
                if(result.getJSONArray("conflicts").length()>0)throw new IOException("Unresolved record conflict");
                if(result.getJSONArray("resolved").length()>0)choose("Review conflict choices",summary(result),"Apply");
                send(out,packet("proposal").put("choices",choices));
                expect(in,"ready");
                String expectedDigest=mergeDigest(result);
                apply(local,result);send(out,packet("applied").put("revision",committedRevision).put("digest",expectedDigest));
                JSONObject done=expect(in,"done");remoteCommittedRevision=done.optString("revision","");
                if(!committedRevision.equals(remoteCommittedRevision)||!expectedDigest.equals(done.optString("digest")))throw new IOException("Durable merge mismatch; reconnect");
            }else{
                choices=expect(in,"proposal").getJSONObject("choices");
                result=plan(local,remote,choices,resolver,authority);
                if(result.getJSONArray("conflicts").length()>0)throw new IOException("Unresolved record conflict");
                StringBuilder details=new StringBuilder(summary(result));
                JSONArray resolved=result.getJSONArray("resolved");
                for(int i=0;i<resolved.length();i++)details.append("\n\nChosen: ").append(resolved.getJSONObject(i).getString("chosen"));
                if(resolved.length()>0&&remoteAuto){needsReview=true;send(out,packet("conflict"));throw new IOException("Conflict requires manual sync");}
                if(resolved.length()>0)choose("Approve conflict resolution",details.toString(),"Apply");
                send(out,packet("ready"));
                JSONObject appliedFrame=expect(in,"applied");String appliedRevision=appliedFrame.optString("revision","");
                String expectedDigest=mergeDigest(result);
                if(!expectedDigest.equals(appliedFrame.optString("digest")))throw new IOException("Merge digest mismatch; reconnect");
                apply(local,result);
                if(!committedRevision.equals(appliedRevision))throw new IOException("Durable merge revision mismatch; reconnect");
                send(out,packet("done").put("revision",committedRevision).put("digest",expectedDigest));
                if(hubSession) {
                    final String remoteDevice=remote.getString("deviceId");
                    main.post(()->{if(parentLink!=null&&hub==parentLink.owner&&parentLink.owner.roster.current(peer.getAddress(),parentLink)){prefs().edit().putString("scoutDevice:"+peer.getAddress(),remoteDevice).apply();updateStatus();}});
                }
            }
            if(baseline!=null)baseline.commit(result.getJSONObject("state"),remote.getString("deviceId"));
        }
    }
}
