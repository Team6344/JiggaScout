/* SPDX-License-Identifier: GPL-3.0-only */
const test=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('bundled offline disclosure preserves the full original notices and GPL',()=>{
 const base=path.resolve(__dirname,'..'),sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(base,'www/legal.js'),'utf8'),sandbox);
 for(const [key,file] of [['notice','NOTICE.md'],['gpl','LICENSE'],['rubik','www/RUBIK-LICENSE.txt']])A.equal(sandbox.window.JiggaScoutLegal[key],fs.readFileSync(path.join(base,file),'utf8'));
});
