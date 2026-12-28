'use strict';
// The server keeps running when a connection misbehaves: messages that are too big, broken or of the wrong kind.
const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path'),http=require('node:http'),net=require('node:net'),WebSocket=require('ws');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const free=()=>new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p))})});
(async()=>{const port=await free();
 const srv=spawn(process.execPath,[path.join(__dirname,'..','server','server.js')],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port)},stdio:['ignore','pipe','pipe']});let dead=false,out='';srv.on('exit',()=>dead=true);for(const s of [srv.stdout,srv.stderr])s.on('data',d=>out+=d);
 const get=()=>new Promise(r=>http.get({host:'127.0.0.1',port,path:'/'},x=>{x.resume();r(x.statusCode)}).on('error',()=>r(0)));
 try{for(let i=0;i<100&&await get()!==200;i++)await wait(100);assert.equal(await get(),200,'server started');
  const open=p=>new Promise((res,rej)=>{const w=new WebSocket(`ws://127.0.0.1:${port}${p}`,{origin:`http://127.0.0.1:${port}`});w.on('error',rej);w.on('open',()=>{w.removeAllListeners('error');w.on('error',()=>{});res(w)})});
  for(const p of ['/nearby'])for(const msg of ['x'.repeat(200000),'{"t":"hi","id":{"toString":1}}','{"t":"hi","id":[[]]}','null','[1','{"to":{"toString":1},"text":"a"}','{"to":"8.8.8.8","text":"a"}']){
   const w=await open(p);w.send(msg);await wait(40);w.terminate();assert.equal(dead,false,`${p} survives ${msg.slice(0,40)}\n${out}`)}
  // A frame that isn't valid WebSocket data.
  for(const p of ['/nearby']){const w=await open(p);w._socket.write(Buffer.from([0xff,0xff,0xff,0xff]));await wait(40);w.terminate()}
  // Another website can't use the bridge, and the old account service is gone.
  const refused=(p,origin)=>new Promise(r=>{const w=new WebSocket(`ws://127.0.0.1:${port}${p}`,{origin});w.on('open',()=>{w.terminate();r(false)});w.on('error',()=>r(true))});
  assert.ok(await refused('/nearby','https://evil.example'));assert.ok(await refused('/nearby','null'));assert.ok(await refused('/ws',`http://127.0.0.1:${port}`));
  assert.equal(await get(),200,'still serving');assert.equal(dead,false);
  console.log('PASS – server: oversized, broken and mistyped messages only close their own connection; other websites are refused.');
 }finally{srv.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
