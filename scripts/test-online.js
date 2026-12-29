'use strict';
// Playing nearby: copies of the real game find each other on a pretend Wi-Fi network and battle, with no server.
// They are closed at awkward moments and have to rejoin at the same turn; packets get lost; Wi-Fi drops out.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const read=name=>fs.readFileSync(path.join(__dirname,'..','public',name),'utf8');
const source=read('pokemon.js')+'\n{\n'+[...read('index.html').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m=>read(m[1])).join('\n')
 +`\nreturn {ls,CUP,endedSettle,cupCreate,cupJoin,cupStart,cupPlay,cupMine,cupMatch,cupsNearby,inviteTick,replayOpen,rpTakeOver,challenge,acceptChallenge,declineChallenge,openProfile,view:()=>view,NET,PEER,BATTLE_VERSION,CLK,claimIn,claimWin,turnTick,myBattles,myStats,myFriends,addFriend,removeFriend,saveLocal,lobbyPresence,snapshot,BAG,BAG_KIT,cleanBag,aiChoose,savedBattle,rejoinBattle,joinGame,leaveGame,submit,forfeit,state:()=>B,setCfg:o=>Object.assign(cfg,o),team:()=>team,setTeam:list=>{team=list.map(([id,...keys])=>{const b=build(dexIndex.get(id));b.mv=keys.map(k=>MV.find(m=>m.key===k).id);for(const x of b.mv)if(!SP[b.sp].learn.includes(x))throw Error(b.name+' cannot learn '+MV[x].n);return b})},html:q=>document.querySelector(q).innerHTML,hidden:q=>document.querySelector(q).hidden};}`;
// The pretend Wi-Fi: every running game has an address; packets arrive a moment later, and a share of them can get lost.
const wifi={hosts:new Map(),loss:0,sent:0};
// An iPhone is not allowed to send to the whole network or to hear what others send to all of it. It has 'sweep': one packet to every address.
function nearby(host,iphone){
 const fns=new Set(),me={host,up:true,iphone,deliver(from,text){if(me.up)for(const f of fns)f({host:from,text})}};
 return {me,plugin:{
  start:async()=>{wifi.hosts.set(host,me)},
  async send({host:to,text}){
   if(!me.up||wifi.hosts.get(host)!==me)throw Error('No Wi-Fi');wifi.sent++;
   if(to==='*'&&iphone){if(iphone.denied)throw Object.assign(Error('Not allowed'),{code:'LOCAL_NETWORK'});return}
   const targets=to==='*'?[...wifi.hosts.values()].filter(x=>x!==me&&!x.iphone):[wifi.hosts.get(to)].filter(Boolean);
   for(const t of targets)if(Math.random()>=wifi.loss)setTimeout(()=>t.deliver(host,text),1+Math.random()*4);
  },
  ...(iphone?{async sweep({text}){if(!me.up||iphone.denied)return;for(const t of wifi.hosts.values())if(t!==me&&Math.random()>=wifi.loss)setTimeout(()=>t.deliver(host,text),1+Math.random()*4)}}:{}),
  addListener:(ev,fn)=>{fns.add(fn);return {remove:()=>fns.delete(fn)}}}};
}
const store=(m=new Map())=>({getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
const element=()=>{const own={innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){},contains:()=>false},querySelectorAll:()=>[],querySelector:()=>null,appendChild(){},append(){},remove(){},insertAdjacentHTML(){},addEventListener(){},setAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),contains:()=>false,focus(){}};own.animate=()=>({});return own};
// storage is what survives closing the app (each device keeps its Wi-Fi address). Everything else belongs to one run of it.
const running=new Set();let lastHost=0;
function launch(storage){
 const els=new Map(),timers=[],saves=[];let game;
 storage.host??='10.0.0.'+(++lastHost);const link=nearby(storage.host,storage.iphone);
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
 Object.assign(app,{...game,host:storage.host,link:link.me,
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
// Plays on until both have to choose at the same time (a knockout or a U-turn asks only one of them). False: the battle ended.
async function bothFree(a,b){const t=Date.now();while(true){const A=a.state(),B=b.state();if(A.S.phase==='over'||B.S.phase==='over')return false;
 if(!A.busy&&!B.busy&&A.S.d===B.S.d){if(ready(a)&&ready(b))return true;if(A.S.need[0]!==A.S.need[1])for(const x of [a,b])if(ready(x))choose(x)}
 if(Date.now()-t>20000)throw Error('Never both free');await wait(2)}}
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
  await b.rejoinBattle();assert.equal(shot(b),before,'rejoined at the same turn');await until('seen as battling',()=>a.NET.peers.find(p=>p.peer===b.PEER)?.presence?.st==='battle');assert.equal(JSON.stringify(b.NET.game.acts),chosen,'kept the earlier choice');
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
 if(part('claim'))for(let go=true,n=0;go&&n<12;n++){let {a,b}=await pair(1);await playTo(a,b,1);if(!await bothFree(a,b)){a.kill();b.kill();continue}const d0=a.state().S.d;choose(a);
  await until('choice seen',()=>b.NET.game.g.peers().find(p=>p.peer===a.PEER)?.presence?.acts?.[b.state().S.d]);
  assert.equal(a.claimIn(),-1);assert.equal(a.claimWin(),false,'not right away');
  a.turnTick();b.turnTick();a.CLK.idle=40;b.CLK.me=50;a.turnTick();b.turnTick();assert.match(a.html('#netNote'),/Still waiting/);assert.doesNotMatch(a.html('#netNote'),/Claim the win/);assert.match(b.html('#netNote'),/is waiting for you/);
  a.CLK.idle=90;a.turnTick();assert.match(a.html('#netNote'),/Claim the win/);
  // Choosing in time stops the clock.
  choose(b);await until('turn played',()=>a.state().S.d>d0&&!a.state().busy);a.turnTick();assert.equal(a.claimIn(),-1);
  if(await bothFree(a,b)){go=false;choose(a);a.turnTick();a.CLK.idle=95;assert.equal(a.claimWin(),true);
   await until('loser told',()=>b.state().S.phase==='over');assert.equal(a.state().S.winner,0);assert.equal(b.state().S.winner,0);assert.match(b.html('#modalc'),/took too long/);
   assert.equal(a.savedBattle(),null);assert.equal(b.savedBattle(),null);assert.equal(a.myBattles().at(-1).result,'win');assert.equal(b.myBattles().at(-1).result,'loss')}
  a.kill();b.kill()}
 // A player who closes the app: the other claims the win and leaves the room; whoever comes back later learns the result.
 if(part('away')){for(const how of ['claim','finish']){let {a,b,sb}=await pair(1);await playTo(a,b,3);await until('both free',()=>!a.state().busy&&!b.state().busy);b.kill();await gone(a);
  if(how==='claim'){assert.equal(a.claimWin(),false);a.CLK.gone=61;assert.equal(a.claimWin(),true)}else{a.forfeit(a.state().me)}
  const w=a.state().S.winner;await a.leaveGame();b=launch(sb);await see(a,b);await b.rejoinBattle();await until('seen as gone',()=>b.state().gone||b.state().S.phase==='over');b.CLK.gone=6;
  await until('result learned',()=>b.state().S.phase==='over');assert.equal(b.state().S.winner,w,how);assert.equal(b.myBattles().length,1);assert.equal(b.savedBattle(),null);a.kill();b.kill()}}
 // Both phones lose each other and both claim the win, or both forfeit in the same moment: a draw for both once they meet again.
 if(part('settle')){for(const how of ['claim','forfeit']){const {a,b}=await pair(1);await playTo(a,b,3);await until('both free',()=>!a.state().busy&&!b.state().busy);if(a.state().S.phase==='over'){a.kill();b.kill();continue}
   if(how==='claim'){a.link.up=b.link.up=false;a.link.deliver=b.link.deliver=()=>{};a.state().gone=b.state().gone=true;for(const x of [a,b]){x.NET.status='on';x.CLK.gone=61;assert.equal(x.claimWin(),true)}
    assert.deepEqual([a,b].map(x=>x.myBattles().at(-1).result),['win','win']);const sa={...a},st=[a,b].map(x=>x.ls.get('ended',[]));assert.ok(st[0][0][3]==='c'&&sa);
    // The two results meet: the same players on a working network.
    const [x,y]=[a,b];x.NET.peers=[{peer:y.PEER,presence:{en:st[1]}}];y.NET.peers=[{peer:x.PEER,presence:{en:st[0]}}];x.endedSettle();y.endedSettle()}
   else{a.forfeit(0);b.forfeit(1);await until('settled',()=>[a,b].every(x=>x.myBattles().at(-1)?.result==='draw'))}
   assert.deepEqual([a,b].map(x=>x.myBattles().at(-1).result),['draw','draw'],how);a.kill();b.kill()}
  // A result that was played out is never changed by what the other phone says.
  {const {a,b}=await pair(1);await playTo(a,b);await until('recorded',()=>a.myBattles().length&&b.myBattles().length);const r=a.myBattles().at(-1).result,key=a.ls.get('ended',[])[0][0];a.NET.peers=[{peer:b.PEER,presence:{en:[[key,1,Date.now(),'c']]}}];a.endedSettle();assert.equal(a.myBattles().at(-1).result,r);a.kill();b.kill()}
  // A draw that was finished while one player was away.
  {let {a,b,sb,code}=await pair(1);await playTo(a,b,3);if(a.state().S.phase!=='over'){const key=code+':'+(a.NET.game.rec.seed|0);b.kill();a.state().live=false;a.ls.set('ended',[[key,-1,Date.now(),'']]);await a.leaveGame();a.lobbyPresence();b=launch(sb);await see(a,b);await b.rejoinBattle();await until('gone',()=>b.state().gone);b.CLK.gone=6;await until('told',()=>b.state().S.phase==='over');assert.equal(b.state().S.winner,-1);assert.equal(b.myBattles().at(-1).result,'draw')}a.kill();b.kill()}}
 // A cup match goes on after the app of the player listed first restarts, and a reported result survives a restart.
 if(part('cup')){for(const first of [true,false]){const ss=[store(),store(),store()];let [c,a,b]=ss.map(s=>launch(s));for(const x of [a,b,c])x.setCfg({fmt:1,size:3,speed:.15});await see(a,b,c);c.cupCreate(4);const id=c.CUP.id;await until('cup seen',()=>a.cupsNearby().length&&b.cupsNearby().length);
   a.cupJoin(id);b.cupJoin(id);await until('joined',()=>c.CUP.host.pl.length===3);c.cupStart();const all=[[c,ss[0]],[a,ss[1]],[b,ss[2]]];await until('match',()=>all.filter(([x])=>x.cupMine()&&x.cupMatch(x.cupMine())).length===2);
   let two=all.filter(([x])=>x.cupMatch(x.cupMine()));const m=two[0][0].cupMatch(two[0][0].cupMine()),me0=two[0][0].cupMatch(two[0][0].cupMine()).me===m.a;let [h,g]=me0?two:[two[1],two[0]];if(!first)[h,g]=[g,h];
   two[0][0].cupPlay();two[1][0].cupPlay();await until('cup battle',()=>h[0].state()?.online&&g[0].state()?.online);await playTo(h[0],g[0],3);if(g[0].state().S.phase==='over'){for(const [x] of all)x.kill();continue}
   const before=shot(h[0]),cup=h[0];h[0].kill();await gone(g[0]);const back=launch(h[1]);back.setCfg({speed:.15});assert.ok(back.savedBattle());await until('knows the cup',()=>back.cupMine()&&back.cupMatch(back.cupMine()));back.cupPlay();await until('back in the match',()=>back.state()?.online);assert.equal(shot(back),before);
   await playTo(back,g[0]);same(back,g[0],'cup match after a restart');for(const x of [back,g[0],...all.map(([x])=>x).filter(x=>x!==cup&&x!==g[0])])x.kill()}
  const s=store();let x=launch(s);x.ls.set('cupOwn',{[x.PEER]:{at:Date.now(),join:{id:'QQQQQ',at:Date.now()},res:[['QQQQQ',0,0,1],['OTHER',0,0,1]]}});x.kill();x=launch(s);assert.deepEqual(x.CUP.res,[['QQQQQ',0,0,1]]);x.kill()}
 // What a hostile or odd phone on the Wi-Fi can do: nothing to the players already there.
 if(part('hostile')){const {a,b}=await pair(1);await playTo(a,b,2);const send=(from,o)=>a.link.deliver(from,JSON.stringify({r:'rift1',t:'s',...o})),game=a.NET.game.g.peers().find(p=>!p.isMe).presence,room='ca6-'+a.NET.game.code.toLowerCase();
  // Speaking for the opponent: a forfeit, a claimed win, a huge counter, goodbye.
  for(const extra of [{ff:true},{won:1}])send('10.0.0.99',{id:b.PEER,v:Date.now()+9e9,b:'zz',rooms:{'':{nm:'B'},[room]:{...game,...extra}}});send('10.0.0.99',{id:b.PEER,v:1e300,rooms:{}});a.link.deliver('10.0.0.99',JSON.stringify({r:'rift1',t:'x',id:b.PEER}));
  assert.equal(a.state().live,true);assert.ok(other(a,b),'still there');
  // Broken values, deep nesting and a crowd of invented players.
  a.link.deliver('10.0.0.98','['.repeat(60000));a.link.deliver('10.0.0.98',`{"r":"rift1","t":"s","id":"00000000000000ff","v":1,"rooms":{"":{"nm":"x","lead":{"toString":1,"valueOf":2},"w":{"toString":1},"inv":{"to":"${a.PEER}","rm":"R","f":{"valueOf":1}},"cup":{"id":"AAAAA","pl":[[1]],"rd":[{"toString":1}],"st":"run"}}}}`);
  for(let i=0;i<500;i++)send('10.0.0.99',{id:i.toString(16).padStart(16,'0'),v:1,rooms:{'':{nm:'x'+i}}});assert.ok(a.NET.players.length<=16,'crowd kept out: '+a.NET.players.length);assert.ok(other(a,b));
  await playTo(a,b);same(a,b,'the battle went on');a.kill();b.kill();
  // Their app restarts with a clock set back: seen again at once.
  const s=store();let p=launch(s);const q=launch(store());await see(p,q);p.link.up;q.link.deliver(p.host,JSON.stringify({r:'rift1',t:'s',id:p.PEER,v:5,b:'new',rooms:{'':{nm:'Late'}}}));assert.equal(other(q,p)?.nm,'Late');
  // A challenge from a phone whose clock is far off, and one whose sender looks at another app for a while.
  q.link.deliver('10.0.0.97',JSON.stringify({r:'rift1',t:'s',id:'00000000000000aa',v:1,rooms:{'':{nm:'Slow',inv:{to:q.PEER,rm:'SLOWW',at:Date.now()-60*60e3}}}}));assert.equal(q.NET.incoming.length,1);
  p.challenge(q.PEER);await until('sent',()=>p.NET.game&&p.NET.inv);p.NET.players=[];p.inviteTick(20);assert.ok(p.NET.game,'still waiting after 20 s');p.inviteTick(12);await until('cancelled',()=>!p.NET.game);assert.match(p.html('#modalc'),/left/);p.kill();q.kill();
  // An edit to the team that the other phone hears about too late: both play with the same team.
  const c=launch(store()),d=launch(store());for(const x of [c,d])x.setCfg({fmt:1,speed:.15});await see(c,d);await c.joinGame('TEAMX',true);await wait(100);const hear=d.link.deliver;let held=true;d.link.deliver=(f,t)=>{if(!held)hear(f,t)};const t=c.team();[t[0],t[1]]=[t[1],t[0]];c.saveLocal();await d.joinGame('TEAMX',false);await wait(100);held=false;
  await until('battle',()=>c.state()?.S&&d.state()?.S);await playTo(c,d,2);same(c,d,'team edited just before the start');c.kill();d.kill()}
 // A bad network: a quarter of all packets get lost, and the battle still ends the same on both phones.
 if(part('loss')){wifi.loss=.25;const {a,b}=await pair(2);await playTo(a,b);same(a,b,'same final state with lost packets');wifi.loss=0;a.kill();b.kill()}
 // iPhones: with an Android phone and with each other, also on a bad network, after a restart in the middle of a battle, and with
 // the Local Network permission switched off.
 const phone=()=>Object.assign(store(),{iphone:{}});
 if(part('iphone')){
  for(const other_ of [store,phone]){const sa=phone(),sb=other_(),a=launch(sa);let b=launch(sb);for(const x of [a,b])x.setCfg({fmt:1,speed:.15});await see(a,b);
   a.challenge(b.PEER);await until('challenge from an iPhone',()=>b.NET.incoming?.length===1);b.acceptChallenge(b.NET.incoming[0]);await until('battle to start',()=>a.state()?.S&&b.state()?.S);
   await playTo(a,b,3);same(a,b,'an iPhone in step');
   if(a.state().S.phase!=='over'){b.kill();await gone(a);b=launch(sb);await b.rejoinBattle();await playTo(a,b,a.state().S.d+2);same(a,b,'in step after coming back')}
   await playTo(a,b);same(a,b,'same final state with an iPhone');a.kill();b.kill()}}
 // The iPhone itself restarts, and a quarter of the packets get lost.
 if(part('iphone2')){wifi.loss=.25;{const sa=phone(),b=launch(store());let a=launch(sa);for(const x of [a,b])x.setCfg({fmt:2,speed:.15});await see(a,b);await a.joinGame('IPHNE',true);await b.joinGame('IPHNE',false);await until('battle',()=>a.state()?.S&&b.state()?.S);await playTo(a,b,2);
   if(a.state().S.phase!=='over'){a.kill();await gone(b);a=launch(sa);await a.rejoinBattle()}await playTo(a,b);same(a,b,'same final state after the iPhone restarted');a.kill();b.kill()}wifi.loss=0;
  {const s=phone();s.iphone.denied=true;const a=launch(s),b=launch(store());await until('told',()=>a.NET.status==='off');assert.equal(a.NET.denied,true);s.iphone.denied=false;await see(a,b);assert.equal(a.NET.denied,false);a.kill();b.kill()}}
 // Players nearby, profiles, challenges and friends.
 // Android copied the game to a new phone, id and all, and both phones are in use.
 if(part('near')){const sa=store(),a0=launch(sa),id=a0.PEER;a0.kill();const sb=store();sb.setItem('ca6_profile',sa.getItem('ca6_profile'));const c=launch(store()),a=launch(sa),b=launch(sb);assert.equal(b.PEER,id,'copied');
  await until('all three see each other',()=>[a,b,c].every(x=>x.NET.peers.filter(p=>!p.isMe).length===2));const ids=[sa,sb].map(s=>JSON.parse(s.getItem('ca6_profile')).id);assert.equal(ids.filter(x=>x===id).length,1,'one phone keeps the id');assert.notEqual(ids[0],ids[1]);
  assert.equal(new Set(c.NET.peers.map(p=>p.peer)).size,3);for(const x of [a,b,c])x.kill()}
 // The same, but one of the two phones has a battle to rejoin: it keeps the id its opponent waits for, and the other one changes.
 if(part('twin'))await Promise.all([1,2,3].map(async()=>{const{a,b,sb}=await pair(1);const id=b.PEER;await until('turn',()=>ready(a)&&ready(b));choose(a);choose(b);await until('turn 2',()=>a.state().S.d>=1||a.state().S.turn>1);b.kill();
  const sc=store();sc.setItem('ca6_profile',sb.getItem('ca6_profile'));const c=launch(sc),b2=launch(sb);await until('the copy takes another id',()=>JSON.parse(sc.getItem('ca6_profile')).id!==id,40000);assert.equal(JSON.parse(sb.getItem('ca6_profile')).id,id,'the phone with a battle keeps its id');
  await b2.rejoinBattle();const at=a.state().S.turn;for(const x of[a,b2])x.setCfg({speed:.15});const t=Date.now();while(a.state().S.phase!=='over'&&a.state().S.turn<at+2&&Date.now()-t<20000){for(const x of[a,b2])if(ready(x))choose(x);await wait(5)}
  assert.ok(a.state().S.phase==='over'||a.state().S.turn>=at+2,'the battle goes on');for(const x of[a,b2,c])x.kill()}));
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
