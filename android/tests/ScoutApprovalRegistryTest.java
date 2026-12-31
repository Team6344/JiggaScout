/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;
import java.util.*;
import java.util.concurrent.*;

public final class ScoutApprovalRegistryTest {
  static int checks=0;
  static void expect(boolean value,String message){checks++;if(!value)throw new AssertionError(message);}
  static Set<String> set(String... ids){return new HashSet<>(Arrays.asList(ids));}
  public static void main(String[] args)throws Exception{
    ScoutApprovalRegistry<Object> empty=new ScoutApprovalRegistry<>(set());
    Object candidate=new Object();
    try{empty.admit("candidate",true,candidate);throw new AssertionError("empty roster admitted a bonded tablet");}catch(SecurityException ok){}
    expect(empty.links.isEmpty()&&!empty.allowed("candidate"),"empty Junction rejects all bonded incoming Scouts");
    expect(empty.change("candidate",true,true,next->next.equals(set("candidate")))==null,"explicit approval is persisted");
    empty.admit("candidate",true,candidate);expect(empty.current("candidate",candidate),"explicit approval admits paired Scout");
    expect(empty.change("candidate",false,true,next->next.isEmpty())==candidate&&!empty.allowed("candidate")&&empty.links.isEmpty(),"revoke returns running Junction to empty deny-all roster");
    ScoutApprovalRegistry<Object> registry=new ScoutApprovalRegistry<>(set("a","b"));
    Object a=new Object(),b=new Object(),a2=new Object();
    expect(registry.admit("a",true,a)==null&&registry.admit("b",true,b)==null,"approved paired peers connect");
    expect(registry.current("a",a)&&registry.current("b",b),"both links current");
    expect(registry.admit("a",true,a2)==a&&!registry.current("a",a)&&registry.current("a",a2),"replacement fences old link");
    registry.links.remove("a",a);expect(registry.current("a",a2),"old link cleanup cannot remove replacement");
    try{registry.change("a",false,true,next->false);throw new AssertionError("store failure accepted");}catch(IllegalStateException ok){}
    expect(registry.current("a",a2)&&registry.current("b",b),"failed durable write retains both");
    Set<String> saved=new HashSet<>();
    expect(registry.change("a",false,true,next->{saved.addAll(next);return true;})==a2,"revocation returns exact detached link");
    expect(saved.equals(set("b"))&&!registry.allowed("a")&&!registry.current("a",a2),"revocation durable and effective");
    expect(registry.current("b",b),"other link remains connected");
    try{registry.admit("a",true,new Object());throw new AssertionError("removed peer admitted");}catch(SecurityException ok){}
    try{registry.admit("b",false,b);throw new AssertionError("unbonded peer admitted");}catch(SecurityException ok){}
    expect(registry.change("b",false,false,next->{saved.clear();saved.addAll(next);return true;})==b&&saved.isEmpty(),"last or unpaired peer can be removed");
    expect(new ScoutApprovalRegistry<Object>(saved).links.isEmpty()&&!new ScoutApprovalRegistry<Object>(saved).allowed("a"),"reloaded empty roster remains blocked");
    try{registry.change("a",true,false,next->true);throw new AssertionError("unpaired approved");}catch(IllegalArgumentException ok){}
    registry.change("a",true,true,next->{saved.addAll(next);return true;});
    Object newA=new Object();registry.admit("a",true,newA);
    expect(registry.current("a",newA)&&!registry.current("a",a2),"explicit approval allows new connection only");
    for(String id:Arrays.asList("b","c","d","e"))registry.change(id,true,true,next->true);
    try{registry.change("f",true,true,next->true);throw new AssertionError("oversized roster");}catch(IllegalArgumentException ok){}
    expect(!registry.allowed("f"),"limit remains five");
    // Make admission race a durable revoke. Once revoke returns, neither an
    // existing nor a concurrently accepted link can be considered current.
    for(int i=0;i<40;i++){
      ScoutApprovalRegistry<Object> racing=new ScoutApprovalRegistry<>(set("x","y"));
      Object y=new Object(),x=new Object();racing.admit("y",true,y);
      ExecutorService pool=Executors.newSingleThreadExecutor();
      Future<?> work=pool.submit(()->{try{racing.admit("x",true,x);}catch(SecurityException expected){}});
      racing.change("x",false,true,next->true);work.get();pool.shutdownNow();
      expect(!racing.current("x",x)&&!racing.links.containsKey("x")&&racing.current("y",y),"race fences revoked peer only");
    }
    System.out.println("Scout approval registry: "+checks+" assertions passed");
  }
}
