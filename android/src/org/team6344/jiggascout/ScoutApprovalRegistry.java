/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Synchronizes approvals with connection admission; durable storage is
 * committed before changing membership. Revocation detaches just one link. */
final class ScoutApprovalRegistry<L> {
    interface Store { boolean save(Set<String> addresses); }
    final ConcurrentHashMap<String,L> links=new ConcurrentHashMap<>();
    private final Set<String> allowed=ConcurrentHashMap.newKeySet();
    ScoutApprovalRegistry(Set<String> initial){allowed.addAll(initial);}
    boolean allowed(String address){return allowed.contains(address);}
    boolean current(String address,L link){return allowed(address)&&links.get(address)==link;}
    synchronized L admit(String address,boolean bonded,L link){
        if(!bonded||!allowed(address))throw new SecurityException("Unapproved or unpaired tablet");
        return links.put(address,link);
    }
    synchronized L change(String address,boolean approve,boolean bonded,Store store){
        Set<String> next=new HashSet<>(allowed);
        if(approve){
            if(!bonded)throw new IllegalArgumentException("Pair this tablet in Android first.");
            next.add(address);
            if(next.size()>5)throw new IllegalArgumentException("Choose up to five Scout Tablets.");
        }else next.remove(address);
        if(!store.save(next))throw new IllegalStateException("Could not save approvals. No changes made.");
        if(approve){allowed.add(address);return null;}
        allowed.remove(address);
        return links.remove(address);
    }
}
