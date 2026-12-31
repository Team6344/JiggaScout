/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;
import java.util.concurrent.atomic.AtomicLong;

/** Completed application frames, including four-byte length prefix. */
final class WireTraffic {
    final AtomicLong tx=new AtomicLong(),rx=new AtomicLong(),txFrames=new AtomicLong(),rxFrames=new AtomicLong();
    final AtomicLong fullTx=new AtomicLong(),fullRx=new AtomicLong(),deltaTx=new AtomicLong(),deltaRx=new AtomicLong();
    void sent(int n){tx.addAndGet(n+4L);txFrames.incrementAndGet();}
    void received(int n){rx.addAndGet(n+4L);rxFrames.incrementAndGet();}
    void snapshotSent(boolean delta){(delta?deltaTx:fullTx).incrementAndGet();}
    void snapshotReceived(boolean delta){(delta?deltaRx:fullRx).incrementAndGet();}
    String details(){return "TX "+tx.get()+" B / "+txFrames.get()+" frames; RX "+rx.get()+" B / "+rxFrames.get()+" frames\nFull TX/RX "+fullTx.get()+"/"+fullRx.get()+" · Delta TX/RX "+deltaTx.get()+"/"+deltaRx.get();}
}
