/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

/** A recycled Android Bluetooth address must never mark the old Scout's
 * station ready. Require the device ID confirmed by the current exchange,
 * and the actual current revision acknowledgement. */
final class SetupReadiness {
    static boolean connectedIdentity(boolean live,String approvedId,String confirmedId){
        return live&&approvedId!=null&&!approvedId.isEmpty()&&approvedId.equals(confirmedId);
    }
    static boolean ready(boolean live,String approvedId,String confirmedId,boolean revisionKnown,String revision,String acknowledged){
        return connectedIdentity(live,approvedId,confirmedId)&&SyncPresentation.confirmed(true,!revisionKnown,revision,acknowledged);
    }
    private SetupReadiness(){}
}
