/* SPDX-License-Identifier: GPL-3.0-only. */
package org.team6344.jiggascout;
public final class SyncPresentationTest {
    private static int checks;
    private static void expect(boolean ok,String reason){checks++;if(!ok)throw new AssertionError(reason);}
    private static void state(SyncPresentation.State s,String label,String tone){expect(label.equals(s.label)&&tone.equals(s.tone),label+" / "+tone+" got "+s.label+" / "+s.tone);}
    public static void main(String[] args){
        state(SyncPresentation.hub(false,true,0,0,false,false),"Start Junction","neutral");
        state(SyncPresentation.hub(false,false,0,0,false,false),"Start Junction","orange");
        state(SyncPresentation.hub(false,false,0,0,false,true),"Start Junction","red");
        state(SyncPresentation.hub(true,false,0,0,false,false),"0/5 Connected","orange");
        state(SyncPresentation.hub(true,false,4,4,false,false),"4/5 Connected","orange");
        state(SyncPresentation.hub(true,false,5,4,false,false),"5/5 Connected","orange");
        state(SyncPresentation.hub(true,false,5,5,false,false),"5/5 Connected","green");
        state(SyncPresentation.hub(true,false,5,5,true,false),"5/5 Connected","blue");
        state(SyncPresentation.hub(true,false,4,4,false,true),"4/5 Connected","red");
        state(SyncPresentation.client(false,false,false,false,false,false),"Sync","neutral");
        state(SyncPresentation.client(true,false,false,false,false,false),"Sync","neutral");
        state(SyncPresentation.client(true,true,false,false,false,false),"Reconnecting","orange");
        state(SyncPresentation.client(true,true,true,false,false,false),"Reconnecting","orange");
        state(SyncPresentation.client(true,true,true,true,false,false),"Synced","green");
        state(SyncPresentation.client(true,true,true,false,true,false),"Syncing","blue");
        state(SyncPresentation.client(true,true,true,true,true,false),"Syncing","blue"); // manual request on already current link
        state(SyncPresentation.client(true,true,false,false,false,true),"Sync error","red");
        expect(SyncPresentation.confirmed(true,false,"r1","r1"),"equal current and acknowledged");
        expect(!SyncPresentation.confirmed(false,false,"r1","r1"),"disconnected retains old ACK but not green");
        expect(!SyncPresentation.confirmed(true,true,"r1","r1"),"pending local change invalidates old ACK");
        expect(!SyncPresentation.confirmed(true,false,"r2","r1"),"changed revision invalidates old ACK");
        expect(!SyncPresentation.confirmed(true,false,"",""),"empty ACK never green");
        expect(SyncPresentation.shouldAutoStart(true,true,true,false,false,true),"configured auto starts");
        expect(!SyncPresentation.shouldAutoStart(true,false,true,false,false,true),"background cannot start");
        expect(!SyncPresentation.shouldAutoStart(true,true,false,false,false,true),"document not ready avoids connection");
        expect(!SyncPresentation.shouldAutoStart(false,true,true,false,false,true),"unconfigured cannot start");
        expect(!SyncPresentation.shouldAutoStart(true,true,true,false,true,true),"manual pause persists");
        expect(!SyncPresentation.shouldAutoStart(true,true,true,true,false,true),"no duplicate running listener");
        expect(!SyncPresentation.shouldAutoStart(true,true,true,false,false,false),"no permission/Bluetooth avoids silent launch");
        expect(SyncPresentation.newClientAuto(false,false,false),"new client auto true");
        expect(!SyncPresentation.newClientAuto(true,true,false),"explicit disable retained");
        expect(SyncPresentation.newClientAuto(true,true,true),"explicit enable retained");
        expect(SyncPresentation.newClientAuto(true,false,false),"unset legacy preference defaults on");
        System.out.println(checks+" sync presentation and lifecycle assertions passed");
    }
}
