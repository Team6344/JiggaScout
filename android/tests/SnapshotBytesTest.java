/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;
import java.io.*;
import java.util.Arrays;

public final class SnapshotBytesTest {
  static int checks;
  static void expect(boolean b,String s){checks++;if(!b)throw new AssertionError(s);}
  interface Action{void run()throws Exception;}
  static void rejects(Action a,String s)throws Exception{boolean failed=false;try{a.run();}catch(IOException e){failed=true;}expect(failed,s);}
  public static void main(String[] args)throws Exception{
    char[] chars=new char[400000];Arrays.fill(chars,'é');String body=new String(chars)+"🧪";
    byte[] data=SnapshotBytes.bytes(body);
    int n=SnapshotBytes.count(data.length);String digest=SnapshotBytes.digest(data);
    expect(n>1,"large multibyte payload chunked");
    expect(SnapshotBytes.digest(SnapshotBytes.bytes("abc")).equals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"),"known SHA256");
    SnapshotBytes.Receiver first=new SnapshotBytes.Receiver(data.length,n,digest);
    rejects(()->first.accept(1,SnapshotBytes.chunk(data,1)),"reject out of order");
    first.accept(0,SnapshotBytes.chunk(data,0));rejects(first::finish,"partial transfer never materializes");
    rejects(()->first.accept(0,SnapshotBytes.chunk(data,0)),"reject repeated chunk");
    SnapshotBytes.Receiver retry=new SnapshotBytes.Receiver(data.length,n,digest);
    for(int i=0;i<n;i++)retry.accept(i,SnapshotBytes.chunk(data,i));
    expect(retry.finish().equals(body),"fresh full transfer after disconnect exact UTF8");
    SnapshotBytes.Receiver bad=new SnapshotBytes.Receiver(data.length,n,SnapshotBytes.digest(SnapshotBytes.bytes("wrong")));
    for(int i=0;i<n;i++)bad.accept(i,SnapshotBytes.chunk(data,i));
    rejects(bad::finish,"invalid payload hash rejected");
    rejects(()->new SnapshotBytes.Receiver(SnapshotBytes.MAX+1,n,digest),"oversized recovery rejected");
    rejects(()->new SnapshotBytes.Receiver(data.length,n+1,digest),"bad chunk count rejected");
    rejects(()->new SnapshotBytes.Receiver(data.length,n,"bad"),"bad digest rejected");
    SnapshotBytes.Receiver broken=new SnapshotBytes.Receiver(data.length,n,digest);
    rejects(()->broken.accept(0,"!bad"),"bad Base64 rejected");
    rejects(()->broken.accept(0,"YQ=="),"incorrect chunk size rejected");
    System.out.println("Snapshot chunk integrity: "+checks+" assertions passed");
  }
}
