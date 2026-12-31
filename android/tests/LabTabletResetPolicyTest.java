/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

public final class LabTabletResetPolicyTest {
    public static void main(String[] args) {
        int count=0;
        for(String k:new String[]{"peerHubMode","peerSpoke","peerAuto","peerHubApproved","peerAddress","peerListens","peerConflictPending","peerAckRevision","peerJunctionRevision","peerTablet:01","peerLast:01","peerError:01","scoutDevice:01","lastPeerSync","lastPeerCheck"}){
            if(!LabTabletResetPolicy.forget(k))throw new AssertionError("Retained "+k);count++;
        }
        for(String k:new String[]{"peerDisplayId","scoutTabletLabel","tbaReadKey","dimEnabled","touchSize","gridPeer","unknown"}){
            if(LabTabletResetPolicy.forget(k))throw new AssertionError("Unexpected reset "+k);count++;
        }
        if(LabTabletResetPolicy.forget(null))throw new AssertionError("null");count++;
        System.out.println("Lab tablet reset preference scope: "+count+" assertions passed");
    }
}
