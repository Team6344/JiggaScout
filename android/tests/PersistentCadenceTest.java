/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

public final class PersistentCadenceTest {
  static int checks=0;
  static void expect(boolean condition,String label){checks++;if(!condition)throw new AssertionError(label);}
  public static void main(String[] args)throws Exception{
    PersistentCadence c=new PersistentCadence();
    expect(c.needsMerge("r0","h0",false,false,false,0),"reconnect requires reconciliation");
    c.committed("r0","h0",0);
    expect(!c.needsMerge("r0","h0",false,false,false,7000),"heartbeat does not cause a full exchange");
    expect(c.needsMerge("r1","h0",false,false,false,10),"local event immediate");
    expect(c.needsMerge("r0","h1",false,false,false,10),"hub notification immediate");
    expect(!c.needsMerge("r1","h1",true,false,false,15),"defer input");
    expect(!c.needsMerge("r1","h1",false,true,false,20),"conflict review required");
    expect(c.needsMerge("r1","h1",true,true,true,20),"manual retains explicit conflict flow");
    expect(!c.needsMerge("r0","h0",false,false,false,59999),"quiet until full interval");
    expect(c.needsMerge("r0","h0",false,false,false,60000),"minute reconciliation");
    expect(PersistentCadence.reconnectDelay(1)==2000&&PersistentCadence.reconnectDelay(2)==4000&&PersistentCadence.reconnectDelay(4)==15000&&PersistentCadence.reconnectDelay(8)==15000,"bounded retry");
    expect(PersistentCadence.HEARTBEAT_MS==7000&&PersistentCadence.DEAD_MS==21000,"heartbeat and broken-link detection");
    // Connected in-memory byte streams exercise the actual persistent frame
    // implementation: interleaved controls, ordered transaction data, wakes,
    // concurrent writers and close. Not a physical Bluetooth test.
    PipedInputStream ai=new PipedInputStream(65536),bi=new PipedInputStream(65536);
    PipedOutputStream ao=new PipedOutputStream(bi),bo=new PipedOutputStream(ai);
    List<String> controls=Collections.synchronizedList(new ArrayList<>());
    WireTraffic ta=new WireTraffic(),tb=new WireTraffic();
    AtomicLong observedTx=new AtomicLong(),observedRx=new AtomicLong();
    PersistentWire a=new PersistentWire(ai,ao,()->{ai.close();ao.close();},raw->{if(raw.startsWith("C:")){controls.add(raw);return true;}return false;},ta,(tx,frame,bytes)->{(tx?observedTx:observedRx).addAndGet(bytes);if("C:notice".equals(frame))throw new IllegalStateException("Diagnostic observer fault");});
    PersistentWire b=new PersistentWire(bi,bo,()->{bi.close();bo.close();},raw->false,tb);
    a.start();b.start();
    try{
      b.send("C:notice");b.send("snapshot");a.wake();b.send("applied");
      expect(a.receive(2000).equals("snapshot"),"ignore interleaved notice and local wake");
      expect(a.receive(2000).equals("applied"),"ordered transaction frames");
      expect(controls.contains("C:notice"),"control delivered unchanged");
      expect(ta.rx.get()==(8+4)+(8+4)+(7+4)&&tb.tx.get()==ta.rx.get(),"actual complete frame bytes incl. control and prefixes");
      expect(ta.rxFrames.get()==3&&tb.txFrames.get()==3,"actual completed frame counts");
      expect(observedRx.get()==ta.rx.get(),"completed frame observer counts actual inbound bytes and observer fault does not break protocol");
      // PipedInputStream treats a dead last writer as a broken pipe.
      // Keep both test writers alive until all frames have been read.
      CountDownLatch finish=new CountDownLatch(1),sent=new CountDownLatch(2);
      Thread first=new Thread(()->{try{for(int i=0;i<5;i++)a.send("A"+i);sent.countDown();finish.await(5,TimeUnit.SECONDS);}catch(Exception e){throw new RuntimeException(e);}});
      Thread second=new Thread(()->{try{for(int i=0;i<5;i++)a.send("B"+i);sent.countDown();finish.await(5,TimeUnit.SECONDS);}catch(Exception e){throw new RuntimeException(e);}});
      first.start();second.start();
      try{
        Set<String> received=new HashSet<>();
        for(int i=0;i<10;i++)received.add(b.receive(2000));
        expect(received.size()==10,"serialized writes retain complete frames");
        // The receiver can dequeue the last frame before the sender's
        // post-flush diagnostic increment. Wait for both send() loops.
        expect(sent.await(2,TimeUnit.SECONDS),"both writers completed sends");
        expect(ta.tx.get()==60&&tb.rx.get()==60,"both TX and RX count complete frames");
        expect(observedTx.get()==60,"completed frame observer counts actual outbound bytes");
        a.wake();expect("".equals(a.next(1000)),"local wake not sent to peer");
        expect(b.next(20)==null,"no radio frame on idle wake");
        expect(ta.tx.get()==60&&observedTx.get()==60,"local wake adds no bytes to transport or diagnostics");
        a.close();boolean failed=false;try{a.receive(100);}catch(IOException expected){failed=true;}
        expect(failed,"close aborts transaction promptly");
      }finally{finish.countDown();first.join();second.join();}
    }finally{a.close();b.close();}
    System.out.println("Persistent cadence/wire: "+checks+" assertions passed");
  }
}
