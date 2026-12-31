/* SPDX-License-Identifier: GPL-3.0-only. Team 6344. */
package org.team6344.jiggascout;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;

/** Bounded snapshot chunking. No model state is published until complete. */
final class SnapshotBytes {
    static final int MAX=1500000, CHUNK=96*1024;
    static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    static String digest(byte[] bytes){
        try{
            byte[] hash=MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder out=new StringBuilder(64);
            for(byte b:hash){int v=b&255;out.append(Character.forDigit(v>>>4,16)).append(Character.forDigit(v&15,16));}
            return out.toString();
        }catch(Exception e){throw new IllegalStateException(e);}
    }
    static boolean hashOk(String hash){return hash!=null&&hash.matches("[0-9a-f]{64}");}
    static int count(int size){return (size+CHUNK-1)/CHUNK;}
    static String chunk(byte[] data,int index)throws IOException{
        if(data.length<2||data.length>MAX||index<0||index>=count(data.length))throw new IOException("Invalid snapshot chunk");
        return Base64.getEncoder().encodeToString(Arrays.copyOfRange(data,index*CHUNK,Math.min(data.length,(index+1)*CHUNK)));
    }
    static final class Receiver{
        final int size,pieces;final String digest;final ByteArrayOutputStream stream;int next;
        Receiver(int size,int pieces,String digest)throws IOException{
            if(size<2||size>MAX||pieces!=count(size)||!hashOk(digest))throw new IOException("Invalid snapshot size or digest");
            this.size=size;this.pieces=pieces;this.digest=digest;stream=new ByteArrayOutputStream(size);
        }
        void accept(int index,String encoded)throws IOException{
            int expected=Math.min(CHUNK,size-index*CHUNK);
            if(index!=next||index>=pieces||encoded==null||encoded.length()>((CHUNK+2)/3)*4)throw new IOException("Out-of-order or invalid snapshot chunk");
            final byte[] data;
            try{data=Base64.getDecoder().decode(encoded);}catch(IllegalArgumentException e){throw new IOException("Invalid snapshot chunk encoding",e);}
            if(data.length!=expected)throw new IOException("Invalid snapshot chunk length");
            stream.write(data);next++;
        }
        String finish()throws IOException{
            if(next!=pieces||stream.size()!=size)throw new IOException("Incomplete snapshot");
            byte[] body=stream.toByteArray();
            if(!digest(body).equals(digest))throw new IOException("Snapshot payload digest mismatch");
            return new String(body,StandardCharsets.UTF_8);
        }
    }
}
