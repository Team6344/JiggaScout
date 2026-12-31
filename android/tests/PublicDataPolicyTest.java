/* SPDX-License-Identifier: GPL-3.0-only */
package org.team6344.jiggascout;
import java.io.*;
import java.net.*;
import java.security.cert.CertificateException;
import javax.net.ssl.*;
public final class PublicDataPolicyTest {
    static int count=0;
    static void eq(Object got,Object wanted){count++;if(!wanted.equals(got))throw new AssertionError("Unexpected policy result");}
    static void rejected(Runnable r){boolean bad=false;try{r.run();}catch(IllegalArgumentException e){bad=true;}eq(bad,true);}
    public static void main(String[] args){
        eq(PublicDataPolicy.classify(new UnknownHostException("fake secret never displayed")),"DNS");
        eq(PublicDataPolicy.classify(new SSLHandshakeException("fake certificate detail")),"TLS");
        eq(PublicDataPolicy.classify(new IOException(new CertificateException("fake secret"))),"TLS");
        eq(PublicDataPolicy.classify(new SocketTimeoutException("fake timeout")),"TIMEOUT");
        eq(PublicDataPolicy.classify(new ConnectException("fake remote host")),"CONNECTION");
        eq(PublicDataPolicy.classify(new NoRouteToHostException()),"CONNECTION");
        eq(PublicDataPolicy.classify(new SecurityException("fake internal details")),"PERMISSION");
        eq(PublicDataPolicy.classify(new IOException(new UnknownHostException())),"DNS");
        eq(PublicDataPolicy.classify(new InterruptedException()),"CANCELLED");
        eq(PublicDataPolicy.classify(new IOException("fake response body")),"IO");
        eq(PublicDataPolicy.httpCategory(301),"REDIRECT");eq(PublicDataPolicy.httpCategory(401),"HTTP");
        for(String r:new String[]{"DNS","CONNECTION","TIMEOUT","IO"})eq(PublicDataPolicy.retryable(0,r,false,false),true);
        for(String r:new String[]{"PERMISSION","TLS","LOCAL_AUTHORITY","CANCELLED","BODY_LIMIT","KEY_MISSING","INVALID_ROUTE"})eq(PublicDataPolicy.retryable(0,r,false,false),false);
        for(int code:new int[]{401,403,404,429,500,301})eq(PublicDataPolicy.retryable(code,PublicDataPolicy.httpCategory(code),false,false),false);
        for(int code:new int[]{502,503,504})eq(PublicDataPolicy.retryable(code,"HTTP",false,false),true);
        eq(PublicDataPolicy.retryable(503,"HTTP",true,false),false);eq(PublicDataPolicy.retryable(0,"DNS",false,true),false);
        eq(PublicDataPolicy.endpoint("tba-matches","2026mibel",0),"https://www.thebluealliance.com/api/v3/event/2026mibel/matches/simple");
        eq(PublicDataPolicy.endpoint("tba-rankings","2026mibel",0),"https://www.thebluealliance.com/api/v3/event/2026mibel/rankings");
        eq(PublicDataPolicy.endpoint("statbotics-team-events","2026mibel",250),"https://api-statbotics.popcornpenguins.com/v3/team_events?event=2026mibel&metric=team&ascending=true&limit=250&offset=250");
        eq(PublicDataPolicy.endpoint("tba-oprs","2026mibel",0),"https://www.thebluealliance.com/api/v3/event/2026mibel/oprs");
        eq(PublicDataPolicy.endpoint("frc-analytics-rating","2026mibel",6344),"https://frc.agameserver.org/api/team/6344/rating?year=2026");
        eq(PublicDataPolicy.tba("tba-oprs"),true);eq(PublicDataPolicy.tba("frc-analytics-rating"),false);
        rejected(()->PublicDataPolicy.endpoint("frc-analytics-rating","2026mibel",100000));
        rejected(()->PublicDataPolicy.endpoint("tba-oprs","2026mibel",1));
        rejected(()->PublicDataPolicy.endpoint("https://other.invalid","2026mibel",0));
        rejected(()->PublicDataPolicy.endpoint("tba-rankings","2026mibel?key=fake",0));
        rejected(()->PublicDataPolicy.endpoint("statbotics-team-events","2026mibel",10));
        eq(PublicDataPolicy.validKey("synthetic-token.12345"),true);
        eq(PublicDataPolicy.validKey("synthetic\r\nheader"),false);
        eq(PublicDataPolicy.validKey("synthetic space"),false);
        System.out.println("Public-data native policy: "+count+" assertions passed (safe error categories, retry restrictions, exact routes)");
    }
}
