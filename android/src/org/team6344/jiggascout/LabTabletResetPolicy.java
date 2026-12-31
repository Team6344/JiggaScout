/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

/** Only these local Bluetooth settings belong to a disposable Lab topology. */
final class LabTabletResetPolicy {
    private LabTabletResetPolicy(){}
    static boolean forget(String key) {
        return key!=null && ((key.startsWith("peer")&&!key.equals("peerDisplayId"))
            ||key.startsWith("scoutDevice:")||key.equals("lastPeerSync")||key.equals("lastPeerCheck"));
    }
}
