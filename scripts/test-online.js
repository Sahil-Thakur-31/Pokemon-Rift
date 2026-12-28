'use strict';
// Playing nearby: copies of the real game find each other on a pretend Wi-Fi network and battle, with no server.
// They are closed at awkward moments and have to rejoin at the same turn; packets get lost; Wi-Fi drops out.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const read=name=>fs.readFileSync(path.join(__dirname,'..','public',name),'utf8');
const source=read('pokemon.js')+'\n{\n'+[...read('index.html').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m=>read(m[1])).join('\n')
 +`\nreturn {challenge,acceptChallenge,declineChallenge,openProfile,view:()=>view,NET,PEER,BATTLE_VERSION,CLK,claimIn,claimWin,turnTick,myBattles,myStats,myFriends,addFriend,removeFriend,saveLocal,lobbyPresence,snapshot,BAG,BAG_KIT,cleanBag,aiChoose,savedBattle,rejoinBattle,joinGame,leaveGame,submit,forfeit,state:()=>B,setCfg:o=>Object.assign(cfg,o),team:()=>team,setTeam:list=>{team=list.map(([id,...keys])=>{const b=build(dexIndex.get(id));b.mv=keys.map(k=>MV.find(m=>m.key===k).id);for(const x of b.mv)if(!SP[b.sp].learn.includes(x))throw Error(b.name+' cannot learn '+MV[x].n);return b})},html:q=>document.querySelector(q).innerHTML,hidden:q=>document.querySelector(q).hidden};}`;
// The pretend Wi-Fi: every running game has an address; packets arrive a moment later, and a share of them can get lost.
const wifi={hosts:new Map(),loss:0,sent:0};
function nearby(host){
 const fns=new Set(),me={host,up:true,deliver(from,text){if(me.up)for(const f of fns)f({host:from,text})}};
 return {me,plugin:{
  start:async()=>{wifi.hosts.set(host,me)},
  async send({host:to,text}){
   if(!me.up||wifi.hosts.get(host)!==me)throw Error('No Wi-Fi');wifi.sent++;
   const targets=to==='*'?[...wifi.hosts.values()].filter(x=>x!==me):[wifi.hosts.get(to)].filter(Boolean);
   for(const t of targets)if(Math.random()>=wifi.loss)setTimeout(()=>t.deliver(host,text),1+Math.random()*4);
  },
  addListener:(ev,fn)=>{fns.add(fn);return {remove:()=>fns.delete(fn)}}}};
}
const store=(m=new Map())=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
const element=()=>{const own={innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){},contains:()=>false},querySelectorAll:()=>[],querySelector:()=>null,appendChild(){},append(){},remove(){},insertAdjacentHTML(){},addEventListener(){},setAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),contains:()=>false,focus(){}};own.animate=()=>({});return own};
// storage is what survives closing the app (each device keeps its Wi-Fi address). Everything else belongs to one run of it.
const running=new Set();let lastHost=0;
function launch(storage){
 const els=new Map(),timers=[],saves=[];let game;
 storage.host??='10.0.0.'+(++lastHost);const link=nearby(storage.host);
 const document={querySelector:q=>{if(!els.has(q))els.set(q,element());return els.get(q)},querySelectorAll:()=>[],addEventListener(){},createElement:element,activeElement:null,body:element(),documentElement:element()};
 const listeners={},window={addEventListener:(k,f)=>(listeners[k]??=[]).push(f),removeEventListener:(k,f)=>{listeners[k]=(listeners[k]||[]).filter(x=>x!==f)},scrollTo(){},
  Capacitor:{isNativePlatform:()=>true,Plugins:{Nearby:link.plugin}}};
 window.self=window.top=window;let dead=false;const app={lateSaves:0};
 // Animation pauses are skipped; the network keeps its real timing.
 // The closing animation is long enough for the regular save to run, so run it there every time.
 const later=(f,ms,...a)=>{const B=game?.state();if(B?.online&&B.busy&&B.S.phase==='over'){saves.forEach(s=>s());app.lateSaves++}
  const t=setTimeout(()=>{if(!dead)f(...a)},ms>=10000?ms:0);timers.push(t);return t};
 game=new Function('document','localStorage','sessionStorage','window','location','navigator','setTimeout','setInterval','addEventListener','confirm',source)
  (document,storage,store(),window,{protocol:'http:',hostname:'localhost',origin:'http://localhost'},{},later,(f,ms)=>{if(ms===4000)saves.push(f);const t=setInterval(()=>{if(!dead)f()},ms);timers.push(t);return t},window.addEventListener,()=>true);
 Object.assign(app,{...game,host:storage.host,
  // Wi-Fi drops out for a moment.
  drop(ms=2500){link.me.up=false;setTimeout(()=>{link.me.up=true},ms)},
  kill(){dead=true;running.delete(app);if(wifi.hosts.get(storage.host)===link.me)wifi.hosts.delete(storage.host);timers.forEach(t=>{clearTimeout(t);clearInterval(t)})}});
 running.add(app);return app;
}
const until=async(what,fn,ms=20000)=>{const t=Date.now();while(!fn()){if(Date.now()-t>ms)throw Error('Timed out: '+what);await wait(5)}};
const shot=a=>{const {cfg,...rest}=a.state().S;return JSON.stringify(rest)};
const ready=a=>{const B=a.state();return !!B&&B.live&&!B.busy&&!B.sent&&B.S.need[B.me]};
const choose=a=>{const B=a.state();return a.submit(aiChoosePlain(a,B))};
const aiChoosePlain=(a,B)=>JSON.parse(JSON.stringify(a.aiChoose(B.S,B.me)));
const other=(x,y)=>(x.NET.players||[]).find(p=>p.peer===y.PEER);
const see=(...all)=>until('everyone sees everyone',()=>all.every(x=>x.NET.status==='on'&&all.every(y=>y===x||other(x,y))));
async function pair(fmt,prepare){
 const sa=store(),sb=store();
 const a=launch(sa),b=launch(sb);for(const x of [a,b])x.setCfg({fmt,speed:.15});
 await see(a,b);
 if(prepare)await prepare(a,b);
 const code='T'+fmt+Math.random().toString(36).slice(2,5).toUpperCase().padEnd(3,'X');
 await a.joinGame(code,true);await b.joinGame(code,false);
 await until('battle to start',()=>a.state()?.S&&b.state()?.S);
 return {a,b,sa,sb,code};
}
// Both players choose until the given step, or the end.
async function playTo(a,b,d=Infinity){
 const t=Date.now();
 while(true){
  const A=a.state(),B=b.state();if(A.S.phase==='over'&&B.S.phase==='over')return;
  if(A.S.d>=d&&B.S.d>=d&&!A.busy&&!B.busy)return;
  for(const x of [a,b])if(ready(x)&&x.state().S.d<d)choose(x);
  if(Date.now()-t>90000)throw Error('Battle stuck at step '+A.S.d+' / '+B.S.d);await wait(2)}
}
const same=(a,b,what)=>assert.equal(shot(a),shot(b),what);
const gone=a=>until('opponent seen leaving',()=>a.state().gone);
// Parts can run on their own (node scripts/test-online.js 1 mid2 …), so npm test runs them side by side: 1 2 3, mid1 mid2, third, loss, near, local, claim, away.
const PARTS=process.argv.slice(2),part=p=>!PARTS.length||PARTS.includes(p);
async function main(){
 for(const fmt of [1,2,3].filter(f=>part(String(f)))){
  let {a,b,sa,sb,code}=await pair(fmt);
  assert.equal(a.state().S.n,fmt);
  assert.equal(Object.values(a.state().S.sides[0].kit).reduce((x,y)=>x+y,0),6,'The default bag holds six items');
  await playTo(a,b,3);same(a,b,'in step before closing');

  // 1. The guest closes the app after choosing, before the host has chosen. The old choice must stand.
  await until('both ready',()=>ready(a)||ready(b));
  if(ready(b)){choose(b);await wait(60)}
  const chosen=JSON.stringify(b.NET.game.acts),before=shot(b);b.kill();
  await until('host told',()=>a.state().gone&&!a.hidden('#netNote')&&/opponent lost connection/.test(a.html('#netNote')));
  // 2. The host carries on and gets one step ahead while the guest is away.
  if(ready(a)){choose(a);await wait(120)}
  b=launch(sb);assert.equal(b.savedBattle()?.code,code,'the battle was saved');
  await b.rejoinBattle();assert.equal(shot(b),before,'rejoined at the same turn');assert.equal(JSON.stringify(b.NET.game.acts),chosen,'kept the earlier choice');
  await until('host told it is back',()=>!a.state().gone&&a.hidden('#netNote'));
  const at=Math.max(a.state().S.d,b.state().S.d)+2;await playTo(a,b,at);same(a,b,'in step after the guest rejoined');

  // 3. The host closes the app and comes back to the same battle.
  if(b.state().S.phase!=='over'){a.kill();await gone(b);
   a=launch(sa);await a.joinGame(code,false);assert.equal(a.state().me,0,'still the host side');
   await playTo(a,b,b.state().S.d+2);same(a,b,'in step after the host rejoined');

   // 4. Wi-Fi drops out for a moment: the player is told, can still choose, and the choice arrives later.
   if(a.state().S.phase!=='over'){
    b.drop();await until('player told there is no Wi-Fi',()=>b.NET.status==='off');
    assert.match(b.html('#netNote'),/No Wi-Fi/);assert.equal(b.hidden('#netNote'),false);
    if(ready(b))choose(b);await until('Wi-Fi back',()=>b.NET.status==='on');assert.equal(b.hidden('#netNote'),true);
   }
   await playTo(a,b);same(a,b,'same final state');assert.equal(a.state().S.winner,b.state().S.winner);
  }
  for(const x of [a,b])await until('closing animation over',()=>!x.state().busy&&!x.state().live);
  assert(a.lateSaves&&b.lateSaves,'the regular save ran during the closing animation');
  assert.equal(a.savedBattle(),null,'a finished battle is not offered to the host again');
  assert.equal(b.savedBattle(),null,'a finished battle is not offered to the guest again');
  // Both devices keep the battle in their own history, with opposite results.
  const w=a.state().S.winner,ra=a.myBattles().at(-1),rb=b.myBattles().at(-1);
  assert.equal(a.myBattles().length,1,'recorded once on the host');assert.equal(b.myBattles().length,1,'recorded once on the guest');
  assert.equal(ra.result,w===0?'win':w===1?'loss':'draw');assert.equal(rb.result,w===1?'win':w===0?'loss':'draw');
  assert.equal(ra.fmt,fmt);assert.equal(ra.oppId,b.PEER);assert.equal(rb.oppId,a.PEER);
  // An older version could leave a finished battle behind. Opening it shows the result once and clears it, without counting it twice.
  const old=JSON.stringify({...b.NET.game.rec,at:Date.now()}),end=shot(b);b.kill();sb.setItem('ca6_online',old);b=launch(sb);
  assert.equal(b.savedBattle()?.code,code);await b.rejoinBattle();assert.equal(shot(b),end);assert.equal(b.state().S.phase,'over');
  assert.equal(b.savedBattle(),null,'a finished battle left by an older version is cleared');assert.equal(b.myBattles().length,1,'and not counted twice');
  a.kill();b.kill();
 }
 // Moves that stop the turn in the middle (U-turn, Baton Pass, Revival Blessing…): only one player chooses, and closing the app right then is fine.
 // The battles are random, so one without such a moment on the guest's side is played again.
 const todo=[1,2].filter(f=>part('mid'+f));let tries=0;while(todo.length){const fmt=todo[0];let {a,b,sb}=await pair(fmt,async(a,b)=>{a.setTeam([[251,'uturn','batonpass','futuresight','leechseed'],[923,'revivalblessing','voltswitch','closecombat'],[151,'uturn','batonpass','transform','encore'],[123,'uturn','batonpass','substitute'],[145,'voltswitch','uturn','roost'],[954,'revivalblessing','psychic','substitute']]);b.setTeam([[967,'shedtail','uturn','outrage'],[151,'voltswitch','batonpass','taunt','roost'],[149,'outrage','dragontail','fly'],[135,'voltswitch','batonpass','wish'],[251,'uturn','batonpass','perishsong','futuresight'],[110,'explosion','destinybond','sludgebomb']])});
  let mid=0,reopened=false;const t=Date.now();
  while(a.state().S.phase!=='over'||b.state().S.phase!=='over'){
   if(Date.now()-t>60000)throw Error('Stuck: '+JSON.stringify([a,b].map(x=>({sent:x.state().sent,busy:x.state().busy,live:x.state().live,d:x.state().S.d,need:x.state().S.need,acts:x.NET.game?.acts,op:x.NET.game?.g.peers().map(p=>[p.isMe,p.presence.acts])}))));
   const A=a.state(),B=b.state();
   if(A.busy||B.busy||A.S.d!==B.S.d){await wait(1);continue}
   if(A.S.wait){mid++;same(a,b,'in step in the middle of a turn');const w=A.S.wait.p&1;assert.deepEqual([...A.S.need],[w===0,w===1]);
    if(!reopened&&w===1&&ready(b)){reopened=true;const before=shot(b);b.kill();await until('host told',()=>a.state().gone);b=launch(sb);await b.rejoinBattle();assert.equal(shot(b),before,'rejoined in the middle of a turn')}}
   for(const x of [a,b])if(ready(x)){const B=x.state(),pick=aiChoosePlain(x,B);
    if(B.S.phase==='choose'){const one=q=>q.k==='move'&&q.i>=0&&Math.random()<.7?{...q,i:Math.floor(Math.random()*4)}:q;if(pick.k==='multi')pick.a=pick.a.map(one);else Object.assign(pick,one(pick))}x.submit(pick)}
   await wait(2)}
  same(a,b,'same final state after mid-turn switches');if(!(mid>2&&reopened)&&tries++<6){a.kill();b.kill();continue}todo.shift();assert(mid>2&&reopened,'mid-turn choices happened: '+mid+' '+reopened+' '+fmt);a.kill();b.kill()}
 // A stranger, or a player whose saved battle is gone, must not start a second battle in the same room.
 if(part('third')){const {a,b,code}=await pair(1);await playTo(a,b,2);
  const c=launch(store());await see(a,b,c);
  await c.joinGame(code,false);await until('third turned away',()=>!c.NET.game);assert.equal(c.state(),null);assert.match(c.html('#modalc'),/already started/);
  await playTo(a,b,4);same(a,b,'battle undisturbed by the third player');
  // Forfeiting clears the saved battle on both sides.
  a.forfeit(a.state().me);await until('forfeit seen',()=>b.state().S.phase==='over');assert.equal(b.state().S.winner,1);
  assert.equal(a.savedBattle(),null);assert.equal(b.savedBattle(),null);a.kill();b.kill();c.kill()}
 // A player who stops choosing: the other is told, may claim the win once the time is up, and both record the same result.
 if(part('claim')){let {a,b}=await pair(1);await playTo(a,b,2);await until('both ready',()=>ready(a)&&ready(b));choose(a);
  await until('choice seen',()=>b.NET.game.g.peers().find(p=>p.peer===a.PEER)?.presence?.acts?.[b.state().S.d]);
  assert.equal(a.claimIn(),-1);assert.equal(a.claimWin(),false,'not right away');
  a.turnTick();b.turnTick();a.CLK.idle=40;b.CLK.me=50;a.turnTick();b.turnTick();assert.match(a.html('#netNote'),/Still waiting/);assert.doesNotMatch(a.html('#netNote'),/Claim the win/);assert.match(b.html('#netNote'),/is waiting for you/);
  a.CLK.idle=90;a.turnTick();assert.match(a.html('#netNote'),/Claim the win/);
  // Choosing in time stops the clock.
  choose(b);await until('turn played',()=>a.state().S.d>=3&&!a.state().busy);a.turnTick();assert.equal(a.claimIn(),-1);
  if(a.state().S.phase!=='over'){await until('both ready',()=>ready(a)&&ready(b)||!a.state().S.need[0]||!b.state().S.need[1]);if(ready(a))choose(a);a.turnTick();a.CLK.idle=95;assert.equal(a.claimWin(),true);
   await until('loser told',()=>b.state().S.phase==='over');assert.equal(a.state().S.winner,0);assert.equal(b.state().S.winner,0);assert.match(b.html('#modalc'),/took too long/);
   assert.equal(a.savedBattle(),null);assert.equal(b.savedBattle(),null);assert.equal(a.myBattles().at(-1).result,'win');assert.equal(b.myBattles().at(-1).result,'loss')}
  a.kill();b.kill()}
 // A player who closes the app: the other claims the win and leaves the room; whoever comes back later learns the result.
 if(part('away')){for(const how of ['claim','finish']){let {a,b,sb}=await pair(1);await playTo(a,b,3);await until('both free',()=>!a.state().busy&&!b.state().busy);b.kill();await gone(a);
  if(how==='claim'){assert.equal(a.claimWin(),false);a.CLK.gone=61;assert.equal(a.claimWin(),true)}else{a.forfeit(a.state().me)}
  const w=a.state().S.winner;await a.leaveGame();b=launch(sb);await see(a,b);await b.rejoinBattle();await until('seen as gone',()=>b.state().gone||b.state().S.phase==='over');b.CLK.gone=6;
  await until('result learned',()=>b.state().S.phase==='over');assert.equal(b.state().S.winner,w,how);assert.equal(b.myBattles().length,1);assert.equal(b.savedBattle(),null);a.kill();b.kill()}}
 // A bad network: a quarter of all packets get lost, and the battle still ends the same on both phones.
 if(part('loss')){wifi.loss=.25;const {a,b}=await pair(2);await playTo(a,b);same(a,b,'same final state with lost packets');wifi.loss=0;a.kill();b.kill()}
 // Players nearby, profiles, challenges and friends.
 if(part('near')){const sa=store(),sb=store();let a=launch(sa),b=launch(sb);for(const x of [a,b])x.setCfg({fmt:1,speed:.15});
  await see(a,b);
  for(const x of [a,b])assert.match(other(x===a?b:a,x).nm,/^Guest [0-9A-F]{4}$/,'a player with no name is listed as a guest');
  assert.equal(other(b,a).nm,'Guest '+JSON.parse(sa.getItem('ca6_guestTag')),'the guest name is the one stored on their device');
  assert.equal(other(a,b).nm,b.NET.players.find(p=>p.me).nm,'both apps agree on the names');
  // A trainer name shows up for everyone nearby.
  a.setCfg({me:'Ash'});a.lobbyPresence();await until('new name seen',()=>other(b,a)?.nm==='Ash');
  // View: the profile comes straight from the other device.
  b.openProfile({peer:a.PEER});assert.equal(b.view(),'profile');
  await until('profile loaded',()=>b.NET.viewing?.data);const pd=b.NET.viewing.data;
  assert.equal(pd.name,'Ash');assert.equal(pd.team.length,6);assert.equal(pd.stats.played,0);assert.deepEqual(pd.history,[]);
  // Decline first: the challenger is told and the waiting battle closes.
  a.challenge(b.PEER);await until('challenge arrives',()=>b.NET.incoming?.length===1);
  assert.equal(b.NET.incoming[0].nm,'Ash');b.declineChallenge(b.NET.incoming[0]);
  await until('challenger told',()=>!a.NET.game&&/declined/.test(a.html('#modalc')));assert.equal(b.NET.incoming.length,0);
  // A third player nearby doesn't see a challenge meant for someone else.
  const c=launch(store());await see(a,b,c);
  // Then accept: the battle starts with both names.
  a.challenge(b.PEER);await until('second challenge',()=>b.NET.incoming?.length===1);assert.equal(c.NET.incoming.length,0,'not for the third player');
  b.acceptChallenge(b.NET.incoming[0]);await until('battle to start',()=>a.state()?.S&&b.state()?.S);
  assert.deepEqual(a.state().S.sides.map(s=>s.name),['Ash',other(a,b).nm]);
  await until('both show as in battle',()=>[a,b,c].every(x=>[a,b].every(y=>(x===y?x.NET.players.find(p=>p.me):other(x,y))?.st==='battle')));
  await playTo(a,b);same(a,b,'challenge battle finished in step');
  await until('record seen nearby',()=>{const p=other(c,a);return p&&p.w+p.l===a.myStats().wins+a.myStats().losses&&a.myStats().played===1});
  // The profile now has the battle.
  c.openProfile({peer:b.PEER});await until('profile loaded',()=>c.NET.viewing?.data);
  assert.equal(c.NET.viewing.data.stats.played,1);assert.equal(c.NET.viewing.data.history[0].opp,'Ash');
  // Friends: available while nearby, not available once they leave, and back when they return.
  for(const x of [a,b])await until('battle closed',()=>!x.state().busy);
  a.addFriend(other(a,b));a.addFriend(other(a,b));assert.equal(a.myFriends().length,1,'added once');assert.equal(a.myFriends()[0].id,b.PEER);
  b.kill();await until('friend no longer nearby',()=>!other(a,b));
  assert.equal(a.myFriends().length,1,'still a friend while away');
  b=launch(sb);b.setCfg({me:'Misty'});b.lobbyPresence();await until('friend back',()=>other(a,b)?.nm==='Misty');
  await until('friend name kept up to date',()=>a.myFriends()[0].nm==='Misty');
  a.removeFriend(b.PEER);assert.equal(a.myFriends().length,0);
  // Profiles, stats and friends are kept when the app is closed.
  a.addFriend(other(a,b));const ida=a.PEER,battles=a.myBattles().length;a.kill();a=launch(sa);
  assert.equal(a.PEER,ida,'same player after reopening');assert.equal(a.myBattles().length,battles);assert.equal(a.myFriends().length,1);
  a.kill();b.kill();c.kill()}
 // The team and rules are saved on the device.
 if(part('local')){const s=store();let x=launch(s);x.setTeam([[6,'flamethrower','airslash','dragonpulse','roost'],[9,'surf','icebeam','flashcannon','protect'],[3,'gigadrain','sludgebomb','earthquake','synthesis'],[25,'thunderbolt','surf','irontail','quickattack'],[143,'bodyslam','rest','sleeptalk','earthquake'],[149,'outrage','extremespeed','earthquake','firepunch']]);
  x.setCfg({lvl:50,fmt:2,me:'Brock',rival:'Gary'});x.saveLocal();const team=JSON.stringify(x.snapshot().team);x.kill();x=launch(s);
  assert.equal(JSON.stringify(x.snapshot().team),team,'team kept');assert.deepEqual([x.snapshot().cfg.lvl,x.snapshot().cfg.fmt,x.snapshot().cfg.me,x.snapshot().cfg.rival],[50,2,'Brock','Gary'],'rules kept');
  // Damaged saves fall back to the defaults.
  s.setItem('ca6_save','{"team":[1,2],"cfg":{"lvl":"x","fmt":9,"me":5}}');x.kill();x=launch(s);
  assert.equal(x.snapshot().team.length,6);assert.equal(x.snapshot().cfg.lvl,100);assert.equal(x.snapshot().cfg.fmt,3);assert.equal(x.snapshot().cfg.me,'Guest');
  // Old or foreign saved battles are ignored.
  s.setItem('ca6_online',JSON.stringify({v:'old',url:'lan',at:Date.now(),log:[],teams:[]}));assert.equal(x.savedBattle(),null);
  s.setItem('ca6_online',JSON.stringify({v:x.BATTLE_VERSION,url:'ws://192.168.1.5:8080/ws',at:Date.now(),log:[],teams:[]}));assert.equal(x.savedBattle(),null);
  x.kill()}
 if(PARTS.length)return console.log('PASS – nearby: '+PARTS.join(', '));
 console.log('PASS – nearby single, double and triple battles: rejoin after closing the app (guest and host, also in the middle of a turn), Wi-Fi drop-outs, lost packets, third player, forfeit, players nearby, names, profiles, challenges, declines, battle records, friends and local saves.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const a of [...running])a.kill()});
