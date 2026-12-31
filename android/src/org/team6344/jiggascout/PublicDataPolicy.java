/* SPDX-License-Identifier: GPL-3.0-only */
package org.team6344.jiggascout;

import java.io.IOException;
import java.io.InterruptedIOException;
import java.net.*;
import javax.net.ssl.SSLException;
import java.security.cert.CertificateException;

/** Only fixed destinations, bounded time/size, sanitized result codes. */
final class PublicDataPolicy {
    static final int MAX_BYTES=4*1024*1024,CHUNK=32768;
    static final long TOTAL_TIMEOUT_MS=40000,RETRY_DELAY_MS=750;
    static final String DNS="DNS",TLS="TLS",TIMEOUT="TIMEOUT",CONNECTION="CONNECTION",PERMISSION="PERMISSION",
        IO="IO",CANCELLED="CANCELLED",RESPONSE_LIMIT="RESPONSE_LIMIT",EMPTY_BODY="EMPTY_BODY",
        LOCAL_AUTHORITY="LOCAL_AUTHORITY",BUSY="BUSY",INVALID_ROUTE="INVALID_ROUTE",KEY_MISSING="KEY_MISSING",
        PORT_PROTOCOL="PORT_PROTOCOL",REDIRECT="REDIRECT",HTTP="HTTP",NONE="NONE";
    static boolean validEvent(String e){return e!=null&&e.matches("[0-9]{4}[a-z0-9]{1,26}");}
    static String endpoint(String kind,String e,int offset){
        if(!validEvent(e))throw new IllegalArgumentException("Invalid event");
        if("tba-matches".equals(kind)&&offset==0)return "https://www.thebluealliance.com/api/v3/event/"+e+"/matches/simple";
        if("tba-rankings".equals(kind)&&offset==0)return "https://www.thebluealliance.com/api/v3/event/"+e+"/rankings";
        if("tba-oprs".equals(kind)&&offset==0)return "https://www.thebluealliance.com/api/v3/event/"+e+"/oprs";
        if("frc-analytics-rating".equals(kind)&&offset>0&&offset<100000&&e.startsWith("20"))return "https://frc.agameserver.org/api/team/"+offset+"/rating?year="+e.substring(0,4);
        if("statbotics-team-events".equals(kind)&&offset>=0&&offset<=1000&&offset%250==0)
            return "https://api-statbotics.popcornpenguins.com/v3/team_events?event="+e+"&metric=team&ascending=true&limit=250&offset="+offset;
        throw new IllegalArgumentException("Unsupported public data endpoint");
    }
    static boolean tba(String kind){return "tba-matches".equals(kind)||"tba-rankings".equals(kind)||"tba-oprs".equals(kind);}
    // Permit visible ASCII read-key tokens; do not accept whitespace or header control characters.
    static boolean validKey(String key){return key!=null&&key.matches("[!-~]{8,256}");}
    /** Classify by exception type only. Never expose exception text, URL, header or response body. */
    static String classify(Throwable error){
        Throwable t=error;
        for(int n=0;t!=null&&n<8;n++,t=t.getCause()){
            if(t instanceof SecurityException)return PERMISSION;
            if(t instanceof SSLException||t instanceof CertificateException)return TLS;
            if(t instanceof UnknownHostException)return DNS;
            if(t instanceof SocketTimeoutException)return TIMEOUT;
            if(t instanceof InterruptedException)return CANCELLED;
            if(t instanceof ConnectException||t instanceof NoRouteToHostException||t instanceof SocketException)return CONNECTION;
            if(t instanceof InterruptedIOException)return TIMEOUT;
        }
        return IO;
    }
    static String httpCategory(int status){return status>=300&&status<400?REDIRECT:HTTP;}
    /** A single short retry on transient read failures; never retry auth, TLS, redirects or rate-limit. */
    static boolean retryable(int status,String reason,boolean retryAfter,boolean cancelled){
        if(cancelled||retryAfter)return false;
        if(status==502||status==503||status==504)return HTTP.equals(reason);
        return status==0&&(DNS.equals(reason)||CONNECTION.equals(reason)||TIMEOUT.equals(reason)||IO.equals(reason));
    }
}
