/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

/** Pure presentation and intent policy. Never changes transport or record authority. */
final class SyncPresentation {
    static final int EXPECTED_SCOUTS=5;
    static final String NEUTRAL="neutral", GREEN="green", BLUE="blue", ORANGE="orange", RED="red";
    static final class State {
        final String label,tone;
        State(String label,String tone){this.label=label;this.tone=tone;}
    }
    static State hub(boolean running,boolean explicitlyPaused,int connected,int synced,boolean syncing,boolean error){
        if(explicitlyPaused)return new State("Start Junction",NEUTRAL);
        if(!running)return new State("Start Junction",error?RED:ORANGE);
        String label=Math.max(0,Math.min(EXPECTED_SCOUTS,connected))+"/"+EXPECTED_SCOUTS+" Connected";
        return new State(label,error?RED:syncing?BLUE:connected==EXPECTED_SCOUTS&&synced==EXPECTED_SCOUTS?GREEN:ORANGE);
    }
    static State client(boolean configured,boolean auto,boolean connected,boolean synced,boolean syncing,boolean error){
        if(!configured)return new State("Sync",NEUTRAL);
        if(error)return new State("Sync error",RED);
        if(syncing)return new State("Syncing",BLUE);
        if(connected&&synced)return new State("Synced",GREEN);
        if(auto||connected)return new State("Reconnecting",ORANGE);
        return new State("Sync",NEUTRAL);
    }
    static boolean confirmed(boolean connected,boolean pending,String current,String acknowledged){
        return connected&&!pending&&current!=null&&!current.isEmpty()&&current.equals(acknowledged);
    }
    static boolean shouldAutoStart(boolean configured,boolean foreground,boolean documentReady,boolean running,boolean paused,boolean ready){
        return configured&&foreground&&documentReady&&!running&&!paused&&ready;
    }
    static boolean newClientAuto(boolean wasClient,boolean hasChoice,boolean previous){
        return wasClient&&hasChoice?previous:true;
    }
    private SyncPresentation(){}
}
