'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {spawn}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const WebSocket=require('ws');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rift-test-'));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let host,port;
async function start(env={}){
 const proc=host=spawn(process.execPath,[path.join(__dirname,'../server/server.js')],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',ARENA_DATA_DIR:temp,...env},stdio:['ignore','pipe','inherit'],windowsHide:true});
 await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Server did not start')})]);
}
async function stop(){if(host&&host.exitCode==null){const stopped=once(host,'exit');host.kill();await stopped}host=null}
async function client(headers={}){
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws',{headers});
 const data=[];let id=0;
 ws.on('message',raw=>data.push(JSON.parse(raw)));
 const send=m=>ws.send(JSON.stringify(m));
 async function get(fn){
  for(let i=0;i<250;i++){const k=data.findIndex(fn);if(k>=0)return data.splice(k,1)[0];await wait(20)}
  throw Error('No reply for '+String(fn));
 }
 await once(ws,'open');send({t:'hi',id:randomBytes(12).toString('hex')});const hello=await get(m=>m.t==='ready');
 const me={ws,get,send,peer:hello.peer,data,async call(op,p={}){
   const seq=++id;send({t:'account',seq,op,data:p});
   const res=await get(m=>m.seq===seq);
   if(res.peer)me.peer=res.peer;
   if(res.error)throw Object.assign(Error(res.error),{reason:res.reason});
   return res.data;
 }};
 return me;
}
const profile=nick=>({team:Array.from({length:6},()=>({sp:0,nick,ty:[1,9],bs:[78,84,78,109,85,100],ab:'laststand',it:'orb',nat:[5,1],iv:[31,31,31,31,31,31],ev:[0,0,0,252,4,252],mv:[1,2,3,4]})),cfg:{size:6}});
// The lobby: everyone online, guests included. Challenges, profiles, records and battle history.
async function profiles(){
 await stop();await start();
 const pass=()=>randomBytes(20).toString('hex'),lobbyOf=async(c,fn)=>{for(let i=0;i<150;i++){const k=c.data.map((m,j)=>[m,j]).filter(([m])=>m.t==='peers'&&m.room==='').reverse().find(([m])=>fn(m.peers));if(k){c.data.splice(0,k[1]+1);return k[0].peers}await wait(20)}throw Error('lobby never matched')};
 const a=await client(),b=await client(),g=await client(),h=await client();
 assert.deepEqual(await g.call('available',{username:'Misty_1'}),{free:true,valid:true});
 assert.equal((await g.call('available',{username:'x'})).valid,false);
 const A=await a.call('register',{username:'Misty_1',password:pass(),name:'  Misty\u0000 of   Cerulean ',about:'Water types only.\n\n\nGym leader\n1\n2\n3',profile:profile('Starmie')});
 const B=await b.call('register',{username:'BrockRock',password:pass(),profile:profile('Onix')});
 assert.deepEqual([A.name,A.about],['Misty of Cerulean','Water types only.\nGym leader\n1\n2']);assert.ok(A.joined>Date.now()-60000);
 assert.equal((await g.call('available',{username:'misty_1'})).free,false,'usernames are unique, whatever the case');
 for(const c of [a,b,g,h]){c.send({t:'join',room:''});c.send({t:'presence',room:'',data:{st:'idle',lead:121,team:[{p:121,n:'Star',ab:'pk_naturalcure',it:'orb',m:[57,94]}],nm:'Fake',tc:'FAKE'}})}
 let peers=await lobbyOf(a,p=>p.length===4&&p.every(x=>x.presence.nm));
 const guest=peers.find(x=>x.peer===g.peer).presence,misty=peers.find(x=>x.peer===a.peer).presence;
 assert.match(guest.nm,/^Guest [0-9A-F]{4}$/,'guests are listed with a guest name');assert.equal(guest.g,1);assert.equal(guest.tc,undefined);
 assert.deepEqual([misty.nm,misty.dn,misty.tc,misty.w,misty.l,misty.lead],['Misty_1','Misty of Cerulean',A.code,0,0,121]);
 assert.ok(!JSON.stringify(peers).includes('Star"'),'teams are not broadcast to the lobby');
 // A challenge, and a "no thanks", reach only the player they are for.
 a.send({t:'presence',room:'',data:{st:'idle',lead:121,inv:{to:g.peer,rm:'ABCDE',at:Date.now()}}});
 peers=await lobbyOf(g,p=>p.find(x=>x.peer===a.peer)?.presence.inv);assert.equal(peers.find(x=>x.peer===a.peer).presence.inv.rm,'ABCDE');
 peers=await lobbyOf(h,p=>p.find(x=>x.peer===a.peer)?.presence.lead===121);assert.equal(peers.find(x=>x.peer===a.peer).presence.inv,undefined);
 g.send({t:'presence',room:'',data:{st:'idle',dec:{to:a.peer,rm:'ABCDE',at:Date.now()}}});
 peers=await lobbyOf(a,p=>p.find(x=>x.peer===g.peer)?.presence.dec);assert.equal(peers.find(x=>x.peer===g.peer).presence.dec.rm,'ABCDE');
 // View: a guest shows their current team; a trainer their profile, record and friendship.
 const gv=await h.call('player',{peer:g.peer});assert.equal(gv.guest,true);assert.equal(gv.team[0].p,121);assert.equal(gv.online,'idle');
 await assert.rejects(h.call('player',{peer:'0'.repeat(32)}),/no longer online/);
 const mv=await b.call('player',{peer:a.peer});assert.deepEqual([mv.username,mv.name,mv.friend,mv.online,mv.team.length,mv.team[0].n],['Misty_1','Misty of Cerulean','none','idle',6,'Starmie']);
 assert.equal(mv.stats.played,0);assert.deepEqual(mv.history,[]);assert.ok(!('profile' in mv)&&!JSON.stringify(mv).includes('hashed'));
 await assert.rejects(g.call('profile',{username:'Nobody'}),/No trainer/);
 // Editing the profile updates the lobby and the player's other devices.
 const a2=await client();await a2.call('login',{username:'Misty_1',password:'x'.repeat(10)}).catch(()=>{});
 await assert.rejects(g.call('editProfile',{name:'x'}),/session/);
 assert.deepEqual(await a.call('editProfile',{name:'Misty',about:'Cerulean City'}),{name:'Misty',about:'Cerulean City'});
 peers=await lobbyOf(b,p=>p.find(x=>x.peer===a.peer)?.presence.dn==='Misty');
 // An online battle: recorded once both games agree on the result.
 const room='ca6-pr0f1',team=p=>profile(p).team.map((x,i)=>({...x,pid:[121,120,54,55,7,8][i],moveNums:[57]}));
 const enter=(c,host)=>{c.send({t:'join',room});c.send({t:'presence',room,data:{host,seed:host?42:null,team:team(host?'Star':'Geo')}})};
 enter(a,true);enter(b,false);await a.get(m=>m.room===room&&m.peers.filter(p=>p.presence.team).length===2);
 const report=(c,won,seed=42)=>c.send({t:'result',room,seed,won,turns:9,fmt:2});
 report(a,true);report(b,true);await wait(150);assert.equal((await g.call('profile',{username:'Misty_1'})).stats.played,0,'reports that disagree are not recorded');
 report(a,true,43);report(b,false,43);report(b,false,43);
 let mp;for(let i=0;i<50&&!(mp=await g.call('profile',{username:'Misty_1'})).stats.played;i++)await wait(20);
 assert.deepEqual([mp.stats.played,mp.stats.wins,mp.stats.losses,mp.stats.fmt[2].w,mp.stats.streak],[1,1,0,1,1]);
 assert.deepEqual([mp.history[0].result,mp.history[0].opp,mp.history[0].user,mp.history[0].fmt,mp.history[0].turns,mp.history[0].mine[0].p,mp.history[0].theirs[0].n],['win','BrockRock','BrockRock',2,9,121,'Geo']);
 const bp=await a.call('profile',{username:'BrockRock'});assert.deepEqual([bp.stats.losses,bp.history[0].result,bp.history[0].opp],[1,'loss','Misty_1']);
 peers=await lobbyOf(g,p=>p.find(x=>x.peer===a.peer)?.presence.w===1);assert.equal(peers.find(x=>x.peer===b.peer).presence.l,1,'records in the lobby update');
 // Forfeit: the player who gave up confirms the loss on their own.
 b.send({t:'presence',room,data:{host:false,team:team('Geo'),ff:true}});await wait(50);
 report(b,false,44);for(let i=0;i<50&&(await g.call('profile',{username:'BrockRock'})).stats.losses<2;i++)await wait(20);
 assert.equal((await g.call('profile',{username:'BrockRock'})).stats.losses,2);
 // Two guests: nothing is stored, nothing breaks.
 const r2='ca6-guest1';for(const [c,host] of [[g,true],[h,false]]){c.send({t:'join',room:r2});c.send({t:'presence',room:r2,data:{host,seed:host?1:null,team:team('X')}})}
 await g.get(m=>m.room===r2&&m.peers.filter(p=>p.presence.team).length===2);for(const [c,w] of [[g,true],[h,false]])c.send({t:'result',room:r2,seed:1,won:w,turns:3,fmt:1});
 // Practice battles against the rival are kept in the history too.
 await assert.rejects(g.call('practice',{won:true,fmt:1,turns:5,team:[],rival:{name:'Rival',team:[]}}),/session/);
 assert.deepEqual(await a.call('practice',{won:true,fmt:1,turns:5,team:[{p:121,n:'Star'}],rival:{name:'Blue',team:[{p:6,n:'Charizard'}]}}),{ok:true});
 assert.deepEqual(await a.call('practice',{won:false,fmt:1,turns:5,team:[],rival:{name:'Blue',team:[]}}),{ok:false},'too soon after the last one');
 await assert.rejects(a.call('practice',{won:'yes',fmt:9,turns:5,team:[],rival:{}}),/Invalid/);
 mp=await b.call('profile',{username:'Misty_1'});assert.deepEqual([mp.stats.practice.w,mp.stats.played,mp.stats.streak,mp.history[0].kind,mp.history[0].opp,mp.history[0].user],[1,2,2,'rival','Blue',null]);
 assert.equal(mp.stats.top[0].p,121);
 await b.call('request',{code:A.code});assert.equal((await b.call('profile',{username:'Misty_1'})).friend,'sent');assert.equal((await a.call('profile',{username:'BrockRock'})).friend,'incoming');
 for(const c of [a,b,g,h,a2])c.ws.close();
}
// A database from before 1.9.2 gets the new profile columns without losing anyone.
async function upgrade(){
 await stop();const old=fs.mkdtempSync(path.join(os.tmpdir(),'rift-old-'));
 const {DatabaseSync}=require('node:sqlite'),db=new DatabaseSync(path.join(old,'arena.sqlite'));
 db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT NOT NULL COLLATE NOCASE UNIQUE, code TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hashed BLOB NOT NULL, profile TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1)");
 db.prepare('INSERT INTO users(username,code,salt,hashed,profile) VALUES(?,?,?,?,?)').run('OldTimer','ABCDEF','00',Buffer.alloc(64),JSON.stringify(profile('Old')));db.close();
 try{await start({ARENA_DATA_DIR:old});const c=await client(),p=await c.call('profile',{username:'OldTimer'});
  assert.deepEqual([p.name,p.about,p.team[0].n,p.stats.played],['OldTimer','','Old',0]);assert.ok(p.joined>0);c.ws.close();await stop()}
 finally{fs.rmSync(old,{recursive:true,force:true})}
}
async function main(){
 const listener=net.createServer().listen(0,'127.0.0.1');await once(listener,'listening');port=listener.address().port;listener.close();await once(listener,'close');
 await start();
 const a=await client(),b=await client(),g=await client();
 const pass=()=>randomBytes(20).toString('hex');
 const first={username:'SkyPilot',password:pass(),profile:profile('Sky')},second={username:'RiverGuide',password:pass(),profile:profile('River')};
 const A=await a.call('register',first),B=await b.call('register',second);
 assert.notEqual(A.code,B.code);
 await assert.rejects(g.call('register',{...first,username:'skypilot'}),/taken/);
 await assert.rejects(g.call('login',{username:first.username,password:pass()}),/Incorrect/);
 await assert.rejects(g.call('load'),/session/);
 await assert.rejects(g.call('request',{code:A.code}),/session/);
 await assert.rejects(a.call('request',{code:A.code}),/own/);
 await a.call('request',{code:B.code});
 assert.equal((await b.get(m=>m.t==='social')).social.incoming[0].tc,A.code);
 await assert.rejects(a.call('accept',{code:B.code}),/no longer/);
 await b.call('decline',{code:A.code});
 await a.call('request',{code:B.code});await a.call('cancel',{code:B.code});
 await a.call('request',{code:B.code});await b.call('accept',{code:A.code});
 assert.equal((await a.call('friends')).friends[0].tc,B.code);
 const extra=await g.call('login',first);assert.equal(extra.code,A.code);
 await a.call('save',{revision:1,profile:profile('Updated')});
 await assert.rejects(g.call('save',{revision:1,profile:profile('Other')}),e=>e.reason==='CONFLICT');
 assert.equal((await b.call('load')).profile.team[0].nick,'River');
 assert.equal((await g.call('load')).profile.team[0].nick,'Updated');
 for(const c of [a,b]){c.send({t:'join',room:''});c.send({t:'presence',room:'',data:{tc:'FAKE',nm:'Other'}})}
 const lobby=await a.get(m=>m.t==='peers'&&m.peers.some(p=>p.presence.tc===B.code));
 assert.ok(lobby.peers.some(p=>p.presence.nm===second.username));assert.ok(!JSON.stringify(lobby).includes('password'));
 for(const c of [a,b]){c.send({t:'join',room:'ca6-test'});c.send({t:'presence',room:'ca6-test',data:{team:profile('lead').team,host:c===a}})}
 const room=await b.get(m=>m.room==='ca6-test'&&m.peers.filter(p=>p.presence.team).length===2);assert.equal(room.peers.length,2);
 await g.call('logout');await assert.rejects(g.call('resume',{token:extra.token}),/session/);
 await stop();await start();
 const x=await client(),y=await client();
 const loaded=await x.call('resume',{token:A.token});assert.equal(loaded.profile.team[0].nick,'Updated');assert.equal(loaded.social.friends[0].tc,B.code);
 const login=await y.call('login',second);assert.equal(login.profile.team[0].nick,'River');assert.equal(login.social.friends[0].tc,A.code);
 await x.call('remove',{code:B.code});assert.equal((await y.call('friends')).friends.length,0);
 // Behind a hosting service every visitor arrives through the same proxy. One of them failing to sign in must not lock out the rest.
 const wrong=async c=>{let last;for(let i=0;i<21;i++)last=await c.call('login',{username:'x',password:'x'}).catch(e=>e.message);return last};
 const from=ip=>client({'X-Real-IP':ip}),blocked=/Too many attempts/;
 await stop();await start({TRUST_PROXY:'1'});
 assert.match(await wrong(await from('203.0.113.5')),blocked);
 await assert.rejects((await from('203.0.113.5')).call('login',second),blocked);
 assert.equal((await (await from('198.51.100.7')).call('login',second)).username,second.username);
 // Without a trusted proxy anyone can write that header, so it must not get around the limit.
 await stop();await start();
 assert.match(await wrong(await from('203.0.113.5')),blocked);
 await assert.rejects((await from('198.51.100.7')).call('login',second),blocked);
 // Large text files are sent compressed, and arrive unchanged.
 const get=(p,encoding)=>new Promise((done,no)=>require('node:http').get({port,host:'127.0.0.1',path:p,headers:encoding?{'accept-encoding':encoding}:{}},r=>{const all=[];r.on('data',d=>all.push(d)).on('end',()=>done({status:r.statusCode,headers:r.headers,body:Buffer.concat(all)}))}).on('error',no));
 const real=fs.readFileSync(path.join(__dirname,'../public/pokemon.js')),plain=await get('/pokemon.js'),small=await get('/pokemon.js','gzip, br');
 assert.equal(plain.headers['content-encoding'],undefined);assert(plain.body.equals(real));
 assert.equal(small.headers['content-encoding'],'gzip');assert(small.body.length<real.length/2);assert(require('node:zlib').gunzipSync(small.body).equals(real));
 assert.equal(small.headers.vary,'Accept-Encoding');assert.equal((await get('/icon-192.png','gzip')).headers['content-encoding'],undefined);
 for(const p of ['/missing.js','/../server/accounts.js','/%2e%2e/data/arena.sqlite','/..%5cdata%5carena.sqlite'])assert.notEqual((await get(p,'gzip')).status,200,p);
 await profiles();await upgrade();
 console.log('PASS – separate teams, logins, guest restrictions, sessions, friend lifecycle, identity, rooms, save conflicts, server restart, sign-in limits behind a proxy, compressed files, players online, challenges, profiles, records, battle history and database upgrade.');
}
main().catch(err=>{console.error(err);process.exitCode=1}).finally(async()=>{await stop();for(const file of ['arena.sqlite','arena.sqlite-shm','arena.sqlite-wal']){const p=path.join(temp,file);if(fs.existsSync(p))fs.unlinkSync(p)}fs.rmdirSync(temp)});

