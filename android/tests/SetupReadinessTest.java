/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

public final class SetupReadinessTest {
    static int checks;
    static void expect(boolean ok,String message){checks++;if(!ok)throw new AssertionError(message);}
    public static void main(String[] args){
        expect(!SetupReadiness.connectedIdentity(true,"old","new"),"recycled Bluetooth address not old identity");
        expect(!SetupReadiness.connectedIdentity(true,"old",""),"hello without durable identity not ready");
        expect(!SetupReadiness.connectedIdentity(false,"old","old"),"disconnected");
        expect(!SetupReadiness.connectedIdentity(true,"",""),"unknown approval identity");
        expect(SetupReadiness.connectedIdentity(true,"scout","scout"),"authenticated bound identity");
        expect(!SetupReadiness.ready(true,"scout","scout",false,"r1","r1"),"new local change invalidates ACK");
        expect(!SetupReadiness.ready(true,"scout","scout",true,"r2","r1"),"old revision not current");
        expect(!SetupReadiness.ready(true,"old","new",true,"r1","r1"),"wrong identity cannot be ready even if same revision");
        expect(SetupReadiness.ready(true,"scout","scout",true,"r1","r1"),"confirmed current identity and revision ready");
        System.out.println(checks+" setup identity/readiness assertions passed");
    }
}
