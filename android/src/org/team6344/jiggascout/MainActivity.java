/*
 * SPDX-License-Identifier: GPL-3.0-only
 * Team 6344 / Yale Jiggawattz, 2026-12-22.
 * See LICENSE and NOTICE.md.
 */
package org.team6344.jiggascout;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.provider.Settings;
import android.os.Handler;
import android.os.Looper;
import android.view.MotionEvent;
import android.content.Intent;
import android.content.res.Configuration;
import android.view.View;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowInsets;
import android.graphics.Insets;
import android.graphics.Rect;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.*;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final String ROOT="https://"+HOST+"/app/";
    private static final int EXPORT=100, IMPORT=101, PICK=102;
    private static final int MAX_FILE=8*1024*1024;
    private WebView web;
    private LinearLayout bar,barActions;
    private TextView barNote;
    private boolean keyboardVisible=false, integratedToolbar=false;
    private BluetoothSync bluetoothSync;
    private ScoutPublicData publicData;
    private WebMessagePort nativePort;
    private int touchTarget=48;
    private final java.util.ArrayList<Button> toolbarButtons=new java.util.ArrayList<>();
    private String pendingExport;
    private ValueCallback<Uri[]> chooser;

    private final Handler idleHandler=new Handler(Looper.getMainLooper());
    private final Runnable idleAction=this::dimWindow;
    private SharedPreferences dimPrefs;
    private boolean foreground,dimmed,wakeGesture,touchActive,resettingLabTablet,settingsVisible;
    private float restoreBrightness=WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;

    private boolean dimEnabled(){return dimPrefs!=null&&dimPrefs.getBoolean("enabled",IdleDimming.DEFAULT_ENABLED);}
    private void resetIdle(){
        idleHandler.removeCallbacks(idleAction);
        if(foreground&&hasWindowFocus()&&!touchActive&&!keyboardVisible&&!dimmed&&dimEnabled())
            idleHandler.postDelayed(idleAction,IdleDimming.delayMillis(dimPrefs.getInt("seconds",IdleDimming.DEFAULT_DELAY)));
    }
    private void dimWindow(){
        if(!foreground||!hasWindowFocus()||touchActive||keyboardVisible||!dimEnabled()||dimmed)return;
        WindowManager.LayoutParams attrs=getWindow().getAttributes();
        restoreBrightness=attrs.screenBrightness;
        int system=Settings.System.getInt(getContentResolver(),Settings.System.SCREEN_BRIGHTNESS,128);
        attrs.screenBrightness=IdleDimming.reducedBrightness(restoreBrightness,system,dimPrefs.getInt("drop",IdleDimming.DEFAULT_DROP));
        getWindow().setAttributes(attrs);
        dimmed=true;
    }
    private void restoreWindow(){
        if(!dimmed)return;
        WindowManager.LayoutParams attrs=getWindow().getAttributes();
        attrs.screenBrightness=restoreBrightness;
        getWindow().setAttributes(attrs);
        dimmed=false;
    }
    @Override public boolean dispatchTouchEvent(MotionEvent e){
        int action=e.getActionMasked();
        if(action==MotionEvent.ACTION_DOWN){
            touchActive=true;
            idleHandler.removeCallbacks(idleAction);
            if(dimmed){restoreWindow();wakeGesture=true;}
        }
        // Consume the entire wake gesture; never activate a hidden scouting action.
        boolean consume=wakeGesture;
        boolean handled=consume||super.dispatchTouchEvent(e);
        if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){
            wakeGesture=false;touchActive=false;resetIdle();
        }
        return handled;
    }
    @Override public void onUserInteraction(){
        super.onUserInteraction();
        // Hardware keyboard interaction may restore brightness without a touch.
        if(dimmed)restoreWindow();
        resetIdle();
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(!focused){idleHandler.removeCallbacks(idleAction);restoreWindow();touchActive=false;wakeGesture=false;}
        else resetIdle();
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        dimPrefs=getSharedPreferences("idle_dimming",MODE_PRIVATE);
        LinearLayout base=new LinearLayout(this); base.setOrientation(LinearLayout.VERTICAL);
        base.setBackgroundColor(Color.rgb(16,19,36));
        // Android 15+ draws edge-to-edge by default. Apply safe system-bar insets
        // to the native shell, so the toolbar is not behind the status bar.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            base.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe=insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime=insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(safe.left,safe.top,safe.right,Math.max(safe.bottom,ime.bottom));
                boolean shown=insets.isVisible(WindowInsets.Type.ime());
                setKeyboardVisible(shown);
                return WindowInsets.CONSUMED;
            });
        }
        bar=new LinearLayout(this); bar.setOrientation(LinearLayout.VERTICAL); bar.setBackgroundColor(Color.rgb(24,29,50));
        bar.setPadding(dp(10),dp(4),dp(10),dp(4));
        LinearLayout actions=new LinearLayout(this); actions.setGravity(Gravity.CENTER_VERTICAL);
        TextView note=new TextView(this); note.setText("Not synced"); note.setTextColor(Color.rgb(193,203,224)); note.setTextSize(13); note.setGravity(Gravity.START|Gravity.CENTER_VERTICAL); note.setPadding(dp(2),dp(3),dp(2),dp(3));
        Button sync=backupButton("Sync"); sync.setOnClickListener(v->{if(bluetoothSync!=null)bluetoothSync.open();});
        sync.setTooltipText("Sync now or view Central Junction connection details.");
        note.setOnClickListener(v->openWebSection("settings-connections"));
        Button syncSettings=backupButton("Settings");syncSettings.setOnClickListener(v->showSettingsMenu());
        for(Button button:new Button[]{sync,syncSettings}){
            toolbarButtons.add(button);LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(0,dp(touchTarget),1);params.rightMargin=dp(4);actions.addView(button,params);
        }
        barActions=actions;barNote=note;layoutNativeBar();
        base.addView(bar);
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(16,19,36));
        bluetoothSync=new BluetoothSync(this,web,note,sync);
        publicData=new ScoutPublicData(this,this::sendBridgeMessage);
        WebSettings settings=web.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageStarted(WebView view,String url,android.graphics.Bitmap favicon){
                settingsVisible=false;
                if(bluetoothSync!=null)bluetoothSync.documentLost();
                
                if(publicData!=null)publicData.documentLost();
                if(nativePort!=null){nativePort.close();nativePort=null;}
                integratedToolbar=false;updateBarVisibility();
            }
            @Override public void onPageFinished(WebView view,String url) {
                sendNativeLayout();
                if(url.startsWith(ROOT)){connectNativePort(url);if(bluetoothSync!=null){bluetoothSync.publishClock();bluetoothSync.wakeForLocalChange();}}
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u=request.getUrl(); return request.isForMainFrame() && !(HOST.equals(u.getHost()) && "https".equals(u.getScheme()));
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u=request.getUrl();
                if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) {
                    String path=u.getPath();
                    if(path==null || !path.startsWith("/app/") || path.contains("..") || path.contains("\\")) return blocked(404);
                    String asset=path.substring(5); if(asset.isEmpty()) asset="index.html";
                    try {String mime=guess(asset); return new WebResourceResponse(mime, mime.startsWith("text/")||mime.contains("javascript")?"UTF-8":null,getAssets().open("www/"+asset));}
                    catch(IOException e){return blocked(404);}
                }
                // All non-local requests are blocked.
                return blocked(403);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params){
                if(chooser!=null) chooser.onReceiveValue(null); chooser=callback;
                try {Intent i=params.createIntent();i.setType("*/*");startActivityForResult(i,PICK); return true;}
                catch(Exception ex){chooser.onReceiveValue(null); chooser=null; return false;}
            }
        });
        base.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(base);
        if (Build.VERSION.SDK_INT < 30) {
            // Legacy Android uses adjustResize; detect the visible display
            // frame rather than applying a second keyboard inset.
            base.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
                Rect visible=new Rect();
                base.getWindowVisibleDisplayFrame(visible);
                int screenHeight=base.getRootView().getHeight();
                if(screenHeight>0) setKeyboardVisible(screenHeight-visible.bottom>dp(120));
            });
        }
        base.requestApplyInsets(); web.loadUrl(ROOT+"index.html");
    }
    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        layoutNativeBar();sendNativeLayout();
    }

    private void setKeyboardVisible(boolean shown) {
        if(keyboardVisible==shown) return;
        keyboardVisible=shown;
        if(shown)restoreWindow();
        resetIdle();
        updateBarVisibility();
        sendNativeLayout();
    }

    private void updateBarVisibility(){
        if(bar!=null)bar.setVisibility(keyboardVisible||integratedToolbar?View.GONE:View.VISIBLE);
    }
    private boolean toolbarDocument(String url){return ROOT.equals(url)||(ROOT+"index.html").equals(url);}

    private void sendNativeLayout() {
        if (web==null) return;
        boolean portrait=getResources().getConfiguration().orientation==Configuration.ORIENTATION_PORTRAIT;
        String script="if(window.JiggaScoutNativeLayout)window.JiggaScoutNativeLayout({portrait:"+portrait+",keyboard:"+keyboardVisible+"})";
        web.post(() -> { if(web!=null) web.evaluateJavascript(script,null); });
    }

    private void layoutNativeBar(){
        if(bar==null||barActions==null||barNote==null)return;
        bar.removeAllViews();
        android.content.res.Configuration cfg=getResources().getConfiguration();
        boolean wide=cfg.screenWidthDp>=900*Math.max(1f,cfg.fontScale);
        bar.setOrientation(wide?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
        if(wide){
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.addView(barNote,new LinearLayout.LayoutParams(0,-2,1));
            bar.addView(barActions,new LinearLayout.LayoutParams(dp((int)(360*Math.max(1f,cfg.fontScale))),-2));
        }else{
            bar.addView(barActions,new LinearLayout.LayoutParams(-1,-2));bar.addView(barNote,new LinearLayout.LayoutParams(-1,-2));
        }
    }
    void openWebSection(String section){
        if(web==null||!toolbarDocument(web.getUrl()))return;
        web.evaluateJavascript("window.JiggaScoutOpenSettingsSection && window.JiggaScoutOpenSettingsSection("+JSONObject.quote(section)+")",null);
    }
    private void showSettingsMenu(){openWebSection("settings");}
    private void settingsSnapshot(){
        if(!foreground||bluetoothSync==null||web==null||!toolbarDocument(web.getUrl()))return;
        final WebMessagePort expected=nativePort;
        bluetoothSync.settingsSnapshot(data->{
            if(!foreground||expected!=nativePort||web==null||!toolbarDocument(web.getUrl()))return;
            try{
                data.put("dimEnabled",dimEnabled()).put("dimDelay",IdleDimming.delaySeconds(dimPrefs.getInt("seconds",IdleDimming.DEFAULT_DELAY)))
                    .put("dimDrop",IdleDimming.dropPercent(dimPrefs.getInt("drop",IdleDimming.DEFAULT_DROP)));
                
                if(publicData!=null)data.put("keyAvailable",publicData.settingsKeyAvailable()).put("keyConfigured",publicData.settingsKeyConfigured());
                sendBridgeMessage(new JSONObject().put("settings","snapshot").put("data",data).toString());
            }catch(JSONException ignored){}
        });
    }
    private void resetLabTablet(String confirmation){
        if(!ApplicationResetPolicy.allowed(foreground,settingsVisible,web!=null&&toolbarDocument(web.getUrl()),resettingLabTablet,confirmation))
            throw new IllegalArgumentException("Bluetooth role reset requires typed confirmation in Settings.");
        // Stop public-data sessions before forgetting
        // the Bluetooth setup. The native session cannot send old records from
        // the new local identity. Nothing is sent to other devices.
        resettingLabTablet=true;
        try{
            
            if(publicData!=null)publicData.documentLost();
            bluetoothSync.beginLabReset();
        }catch(RuntimeException e){resettingLabTablet=false;throw e;}
        web.evaluateJavascript("window.JiggaScoutResetBluetoothRoles ? window.JiggaScoutResetBluetoothRoles('RESET') : false",result->{
            toast("true".equals(result)?"Bluetooth roles reset. Configure the new role.":"Connection setup reset, but station selection could not be cleared. Retry the reset.");
            if(!isFinishing()&&!isDestroyed())recreate();
        });
    }
    private void resetApplication(String confirmation){
        if(!ApplicationResetPolicy.allowed(foreground,settingsVisible,web!=null&&toolbarDocument(web.getUrl()),resettingLabTablet,confirmation))
            throw new IllegalArgumentException("Application reset requires typed confirmation in Settings.");
        resettingLabTablet=true;
        boolean requested=false;
        try{
            requested=ApplicationResetPolicy.request(()->{
                idleHandler.removeCallbacks(idleAction);restoreWindow();
                
                if(publicData!=null)publicData.close();
                if(bluetoothSync!=null)bluetoothSync.cancel();
            },()->{
                android.app.ActivityManager manager=(android.app.ActivityManager)getSystemService(ACTIVITY_SERVICE);
                return manager!=null&&manager.clearApplicationUserData();
            });
        }catch(RuntimeException ignored){}
        // Self-only app data/permissions; no propagation to peers.
        if(!requested){toast("Android could not reset this app. Data was not cleared. Reopen Settings to retry.");if(!isFinishing()&&!isDestroyed())recreate();}
    }
    private boolean settingsCommand(String raw){
        if(raw==null||raw.length()>4096||!raw.startsWith("{"))return false;
        try{
            JSONObject msg=new JSONObject(raw);String action=msg.optString("settings","");String requestId=msg.optString("requestId","");
            if(requestId.length()>32)return true;
            if(action.isEmpty())return false;
            if(resettingLabTablet||!foreground||web==null||!toolbarDocument(web.getUrl())||bluetoothSync==null)return true;
            if("visible".equals(action)){settingsVisible=msg.optBoolean("value",false);return true;}
            if("snapshot".equals(action)){settingsSnapshot();return true;}
            try{
                switch(action){
                    case "reset-lab":resetLabTablet(msg.optString("confirmation",""));return true;
                    case "reset-app":resetApplication(msg.optString("confirmation",""));return true;
                    case "name":bluetoothSync.settingsName(msg.getString("value"));break;
                    case "mode":bluetoothSync.settingsMode(msg.getString("mode"),msg.optString("address",""),msg.optBoolean("deferStart",false));break;
                    case "auto":bluetoothSync.settingsAuto(msg.getBoolean("enabled"));break;
                    case "approval":bluetoothSync.settingsApproval(msg.getString("address"),msg.getBoolean("approved"));break;
                    case "junction-start":if(!settingsVisible)throw new IllegalStateException("Open Connections first.");bluetoothSync.settingsHub(true);break;
                    case "junction-stop":if(!settingsVisible)throw new IllegalStateException("Open Connections first.");bluetoothSync.settingsHub(false);break;
                    case "log-toggle":if(!settingsVisible)throw new IllegalStateException("Open Connections first.");bluetoothSync.settingsLogToggle();break;
                    case "log-export":if(!settingsVisible)throw new IllegalStateException("Open Connections first.");exportConnectionLog(bluetoothSync.settingsLogExport());break;
                    case "dim":{
                        int delay=msg.getInt("delay"),drop=msg.getInt("drop");
                        if(delay<15||delay>600||drop<10||drop>80)throw new IllegalArgumentException("Invalid dimming range.");
                        if(!dimPrefs.edit().putBoolean("enabled",msg.getBoolean("enabled")).putInt("seconds",delay).putInt("drop",drop).commit())
                            throw new IllegalStateException("Could not save display settings.");
                        restoreWindow();resetIdle();break;
                    }
                    case "permission":if(Build.VERSION.SDK_INT>=31)requestPermissions(new String[]{android.Manifest.permission.BLUETOOTH_CONNECT},6345);break;
                    case "android-bluetooth":startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));break;
                    case "key-save":if(publicData==null)throw new IllegalStateException("TBA is unavailable.");publicData.settingsKey(msg.getString("value"),false);break;
                    case "key-remove":if(publicData==null)throw new IllegalStateException("TBA is unavailable.");publicData.settingsKey(null,true);break;
                    case "grid-select":case "grid-start":case "grid-stop":throw new IllegalArgumentException("Live Grid transfer was removed. Export a scouting JSON snapshot instead.");
                    case "backup-export":exportBackup();break;
                    case "backup-import":importBackup();break;
                    case "csv-export":exportCsv();break;
                    case "form-export":exportGameForm();break;
                    case "grid-export":exportGridSnapshot();break;
                    
                    default:throw new IllegalArgumentException("Unknown setting.");
                }
                sendBridgeMessage(new JSONObject().put("settings","result").put("requestId",requestId).put("ok",true).toString());
            }catch(Exception e){
                // Do not expose malformed JSON, key text, credentials or exception internals.
                String error=(e instanceof JSONException||e instanceof SecurityException)?"Could not change setting. Check required Android permissions.":e.getMessage();
                if(action.startsWith("key-")&&!(e instanceof IllegalStateException||e instanceof IllegalArgumentException))error="Could not save TBA key.";
                sendBridgeMessage(new JSONObject().put("settings","result").put("requestId",requestId).put("ok",false).put("message",error==null?"Could not change setting.":error).toString());
            }
            settingsSnapshot();return true;
        }catch(JSONException e){return false;}
    }
    private void connectNativePort(String url){
        if(!toolbarDocument(url))return;
        if(nativePort!=null)nativePort.close();
        WebMessagePort[] ports=web.createWebMessageChannel();nativePort=ports[0];
        nativePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
            @Override public void onMessage(WebMessagePort port,WebMessage message){
                if(resettingLabTablet||port!=nativePort||web==null||!toolbarDocument(web.getUrl()))return;
                String value=message.getData();
                if(settingsCommand(value))return;
                if("public-data:key".equals(value)){openWebSection("settings-event");return;}
                
                
                if(publicData!=null&&publicData.handle(value))return;
                // Only the bundled document may request these fixed, existing controls.
                // The port cannot configure peers or submit data on its own.
                if("toolbar:ready".equals(value)){integratedToolbar=true;updateBarVisibility();if(bluetoothSync!=null)bluetoothSync.documentReady();return;}
                if("toolbar:sync".equals(value)){if(bluetoothSync!=null)bluetoothSync.open();return;}
                if("toolbar:settings".equals(value)){showSettingsMenu();return;}
                if("toolbar:approved".equals(value)){openWebSection("settings-connections");return;}
                if("toolbar:identity".equals(value)){openWebSection("settings-identity");return;}
                if("toolbar:details".equals(value)){openWebSection("settings-connections");return;}
                if("export:grid-snapshot".equals(value)){exportGridSnapshot();return;}
                if("records:changed".equals(value)){if(bluetoothSync!=null)bluetoothSync.wakeForLocalChange();return;}
                int target="extra-large".equals(value)?64:"large".equals(value)?56:"standard".equals(value)?48:0;
                if(target!=0&&target!=touchTarget){touchTarget=target;for(Button b:toolbarButtons){b.setMinHeight(dp(target));b.setMinimumHeight(dp(target));b.getLayoutParams().height=dp(target);b.requestLayout();}}
            }
        });
        web.postWebMessage(new WebMessage("jiggascout:local-controls",new WebMessagePort[]{ports[1]}),Uri.parse("https://"+HOST));
        
        if(publicData!=null)publicData.documentReady();
    }
    private boolean sendBridgeMessage(String json){
        try{if(nativePort==null||web==null||!toolbarDocument(web.getUrl()))return false;nativePort.postMessage(new WebMessage(json));return true;}catch(RuntimeException e){return false;}
    }
    private Button backupButton(String label) {
        Button button=new Button(this); button.setText(label); button.setAllCaps(false);
        button.setTextSize(14);button.setMinHeight(dp(touchTarget));button.setMinimumHeight(dp(touchTarget)); button.setTextColor(Color.rgb(239,242,250));
        button.setMinWidth(0); button.setMinimumWidth(0); button.setPadding(dp(12),0,dp(12),0);
        GradientDrawable shape=new GradientDrawable(); shape.setColor(Color.rgb(36,43,69));
        shape.setCornerRadius(dp(8)); shape.setStroke(dp(1),Color.rgb(55,65,93));
        button.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(Color.argb(44,255,255,255)),shape,null));
        button.setElevation(0); return button;
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private static WebResourceResponse blocked(int status){
        return new WebResourceResponse("text/plain","UTF-8",status,status==404?"Not Found":"Forbidden",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private static String guess(String path){
        String p=path.toLowerCase(java.util.Locale.ROOT);
        if(p.endsWith(".js")||p.endsWith(".mjs"))return "text/javascript";
        if(p.endsWith(".css"))return "text/css";
        if(p.endsWith(".html"))return "text/html";
        if(p.endsWith(".json")||p.endsWith(".gltf")||p.endsWith(".webmanifest"))return "application/json";
        if(p.endsWith(".svg"))return "image/svg+xml";
        if(p.endsWith(".wasm"))return "application/wasm";
        if(p.endsWith(".woff2"))return "font/woff2";
        if(p.endsWith(".glb"))return "model/gltf-binary";
        String mime=MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(p));
        return mime==null?"application/octet-stream":mime;
    }
    private void toast(String m){Toast.makeText(this,m,Toast.LENGTH_LONG).show();}
    private void exportBackup(){
        web.evaluateJavascript("window.JiggaScoutBackup ? JSON.stringify(window.JiggaScoutBackup()) : null", value->{
            try {Object parsed=new JSONTokener(value).nextValue(); if(!(parsed instanceof String))throw new Exception(); pendingExport=(String)parsed;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/json"); i.putExtra(Intent.EXTRA_TITLE,"jiggascout-backup.json"); startActivityForResult(i,EXPORT);
            } catch(Exception e){toast("App not ready for export");}
        });
    }
    private void exportGameForm(){
        web.evaluateJavascript("window.JiggaScoutFormExport ? JSON.stringify(window.JiggaScoutFormExport()) : null",value->{
            try{Object parsed=new JSONTokener(value).nextValue();if(!(parsed instanceof String))throw new Exception();pendingExport=(String)parsed;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/json");i.putExtra(Intent.EXTRA_TITLE,"jiggascout-game-form.json");startActivityForResult(i,EXPORT);
            }catch(Exception e){toast("App not ready for form export");}
        });
    }
    private void exportGridSnapshot(){
        web.evaluateJavascript("window.JiggaScoutGridExport ? window.JiggaScoutGridExport() : null", value->{
            try{
                JSONObject result=new JSONObject(value);
                if(!result.optBoolean("ok")){toast(result.optString("error","App not ready for scouting export"));return;}
                JSONObject snapshot=result.getJSONObject("value");
                String json=snapshot.toString();
                if(json.getBytes(StandardCharsets.UTF_8).length>MAX_FILE)throw new IOException("Scouting snapshot too large");
                int count=snapshot.getJSONArray("reports").length();
                new AlertDialog.Builder(this).setTitle("Export to JiggaGrid")
                    .setMessage("Export "+count+" confirmed reports for "+snapshot.getString("eventCode")+"? This includes free-text observations and notes. Do not share student names or personal information. A new snapshot replaces earlier reports in Grid.")
                    .setNegativeButton("Cancel",null).setPositiveButton("Save JSON",(d,w)->{
                        pendingExport=json;
                        Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("application/json");
                        i.putExtra(Intent.EXTRA_TITLE,"jiggascout-grid-snapshot.json");
                        startActivityForResult(i,EXPORT);
                    }).show();
            }catch(Exception e){toast("Could not prepare scouting snapshot");}
        });
    }
    private void exportConnectionLog(String csv){
        pendingExport=csv;
        Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("text/csv");i.putExtra(Intent.EXTRA_TITLE,"jiggascout-connection-test.csv");startActivityForResult(i,EXPORT);
    }
    private void exportCsv(){
        web.evaluateJavascript("window.JiggaScoutCSV ? JSON.stringify(window.JiggaScoutCSV()) : null", value->{
            try {
                Object parsed=new JSONTokener(value).nextValue();
                if(!(parsed instanceof String))throw new Exception();
                Object csv=new JSONTokener((String)parsed).nextValue();
                if(!(csv instanceof String))throw new Exception();
                pendingExport=(String)csv;
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("text/csv"); i.putExtra(Intent.EXTRA_TITLE,"jiggascout-observations.csv"); startActivityForResult(i,EXPORT);
            }catch(Exception e){toast("App not ready for CSV export");}
        });
    }
    private void importBackup(){
        new android.app.AlertDialog.Builder(this).setTitle("Restore backup").setMessage("The chosen backup replaces the current scouting records. Export your current records first if you need them.")
        .setNegativeButton("Cancel",null).setPositiveButton("Choose backup",(d,w)->{
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("application/json"); startActivityForResult(i,IMPORT);
        }).show();
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PICK && chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data)); chooser=null; return;}
        if(result!=RESULT_OK || data==null || data.getData()==null){pendingExport=null;return;}
        Uri uri=data.getData();
        try{
            if(request==EXPORT && pendingExport!=null){
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException();out.write(pendingExport.getBytes(StandardCharsets.UTF_8));} pendingExport=null;toast("File saved");
            } else if(request==IMPORT) {
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();
                try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(bytes.size()+n>MAX_FILE)throw new IOException("Backup too large");bytes.write(buf,0,n);}}
                String json=bytes.toString("UTF-8");
                new JSONObject(json); // validate before invoking the app, and quote as a JS string
                web.evaluateJavascript("window.JiggaScoutRestore ? window.JiggaScoutRestore(JSON.parse("+JSONObject.quote(json)+")) : false", response->{if("true".equals(response)){toast("Backup restored");}else toast("Invalid or incompatible backup");});
            }
        } catch(Exception e){pendingExport=null;toast("Could not read or write backup");}
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
        super.onRequestPermissionsResult(request,permissions,results);
        if(request==BluetoothSync.REQUEST&&bluetoothSync!=null)bluetoothSync.permissionResult();
        if(request==6345){if(bluetoothSync!=null)bluetoothSync.wakeForLocalChange();settingsSnapshot();}
    }
    @Override public void onBackPressed(){if(web!=null&&toolbarDocument(web.getUrl())){web.evaluateJavascript("window.JiggaScoutInAppSettings && window.JiggaScoutInAppSettings.close()",r->{if(!"true".equals(r))super.onBackPressed();});}else super.onBackPressed();}
    @Override protected void onResume(){super.onResume();if(resettingLabTablet)return;foreground=true;resetIdle();if(bluetoothSync!=null)bluetoothSync.resume();if(publicData!=null)publicData.foreground(true);settingsSnapshot();}
    @Override protected void onPause(){foreground=false;if(publicData!=null)publicData.foreground(false);idleHandler.removeCallbacks(idleAction);restoreWindow();touchActive=false;wakeGesture=false;super.onPause();}
    @Override protected void onStop(){if(bluetoothSync!=null)bluetoothSync.pause();super.onStop();}
    @Override protected void onDestroy(){idleHandler.removeCallbacks(idleAction);restoreWindow();if(bluetoothSync!=null)bluetoothSync.cancel();if(publicData!=null)publicData.close();if(nativePort!=null)nativePort.close();if(chooser!=null)chooser.onReceiveValue(null); if(web!=null)web.destroy();super.onDestroy();}
}