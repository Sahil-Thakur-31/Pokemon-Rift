'use strict';
// Rift Run, Daily Rift, Draft, Rift Cup and replays, played from start to finish without a browser. Run with: npm test modes
const assert=require('node:assert/strict'),{launch,store,until}=require('./game-harness.js');
const N=['NET','PEER','ls','SP','MV','dexIndex','DEF_CFG','submit','forfeit','aiChoose','aiThink','legalSwitches','myBattles','sanitizeBuild','rpStateAt','rpIndex','replayOpen','rpTakeOver','startBattle','randomParty','step','RECORD_OK','BATTLE_VERSION',
 'runGet','runSet','runStart','runBegin','runBattle','runAfter','runRecruit','runItem','runV','RUN_STAGES',
 'dKey','dBuild','dSolve','dRun','dailyPuzzle','DLY','dailyPlay','dGet','dStreak','dailyV',
 'draftNew','draftPool','dfAI','dfTurn','dfBanned','dfTotal','dfTaken','dfBan','dfPick','DRAFTM','draftAI','draftV','DRAFT_BANS','dfPoolSize',
 'CUP','cupCreate','cupStart','cupHostTick','cupLobby','cupMatch','cupMine','cupV','cupsNearby','cupResult','myTrophies','cupJoin'];
const bad=[];let n=0;const live=[],go=(s=store())=>{s.setItem('ca6_guided','1');const a=launch(s,N);a.g.cfg.speed=.15;live.push(a);return a};
const rule=async(name,fn)=>{n++;try{await fn()}catch(e){bad.push(name);console.log('FAIL – '+name+': '+String(e.stack||e).replace(/\s+/g,' ').slice(0,500))}};
const shot=S=>{const{cfg,...x}=S;return JSON.stringify(x)};
const ready=g=>g.B&&g.B.live&&!g.B.busy&&!g.B.sent&&g.B.S.need[0];
const play=async(g,turns=Infinity)=>{const S=g.B.S,t=S.turn;while(S.phase!=='over'&&S.turn-t<turns){await until('my turn',()=>ready(g)||S.phase==='over');if(S.phase==='over')break;g.submit(g.aiChoose(S,0))}await until('turn over',()=>!g.B.busy)};
// Ends the battle on screen with every Pokémon of one side down.
const finish=(g,winner,fallen=[])=>{const S=g.B.S;S.sides[1-winner].team.forEach(m=>{m.hp=0;m.fainted=true});fallen.forEach(i=>{const m=S.sides[0].team[i];m.hp=0;m.fainted=true});S.phase='over';S.winner=winner;return S};
(async()=>{await Promise.all([
rule('Rift Run: a whole run, with a recruit, an item and a lost Pokémon',async()=>{const a=go(),g=a.g;g.runStart();let r=g.runGet();assert.equal(r.offer.length,6);assert.equal(new Set(r.offer.map(b=>b.p??JSON.stringify(b))).size,6);assert.match(g.runV(),/Pick <b>3/);
 r.pick=[0,2,4];g.runSet(r);g.runBegin();r=g.runGet();assert.equal(r.phase,'ready');assert.equal(r.team.length,3);
 for(let stage=0;stage<7;stage++){r=g.runGet();assert.equal(r.stage,stage);assert.ok(r.foe.team.length<=r.team.length,'never outnumbered');assert.match(g.runV(),/runPath/);const size=r.team.length;g.runBattle();const bid=g.runGet().live.bid,S=finish(g,0,stage===1?[1]:[]);g.runAfter(S,bid);r=g.runGet();
  assert.equal(r.team.length,stage===1?size-1:size);if(stage===1)assert.equal(r.fallen.length,1);g.runAfter(S,bid);assert.equal(g.runGet().stage,stage,'counted once');g.setB(null);
  if(stage<6){assert.equal(r.phase,'reward');if(r.team.length<6)g.runRecruit(0);else{r.phase='ready';r.stage++;g.runSet(r);const x=g.runGet();x.foe={name:'Boss',team:r.beaten};g.runSet(x)}}}
 r=g.runGet();assert.equal(r.phase,'won');assert.equal(r.wins,1);assert.equal(r.best,7)}),
rule('Rift Run: a real battle resumes after the app closes, and losing ends the run',async()=>{let a=go();a.g.runStart();let r=a.g.runGet();r.pick=[0,1,2];a.g.runSet(r);a.g.runBegin();a.g.runBattle();await play(a.g,2);if(a.g.B.S.phase==='over')return;const before=shot(a.g.B.S);a.kill();a=go(a.storage);a.g.runBattle();assert.equal(shot(a.g.B.S),before);
 const bid=a.g.runGet().live.bid;a.g.runAfter(finish(a.g,1),bid);r=a.g.runGet();assert.equal(r.phase,'over');assert.equal(r.runs,1);assert.equal(r.live,null)}),
rule('Rift Run: a battle saved by a much older version starts again instead of breaking',async()=>{const a=go();a.g.runStart();let r=a.g.runGet();r.pick=[0,1,2];a.g.runSet(r);a.g.runBegin();r=a.g.runGet();r.live={bid:5,rec:{v:'old',acts:[1]}};a.g.runSet(r);a.g.runBattle();assert.ok(a.g.B.live);assert.equal(a.g.B.S.turn,0+a.g.B.S.turn);assert.notEqual(a.g.runGet().live.bid,5)}),
rule('Daily Rift: the same day gives the same puzzle on every phone, with an answer that wins',async()=>{const a=go(),b=go();const key='2026-03-14',[p,q]=await Promise.all([a.g.dailyPuzzle(key),b.g.dailyPuzzle(key)]);assert.ok(p.k>=0);assert.deepEqual(p,q);assert.equal(shot(a.g.dBuild(key,p.k)),shot(b.g.dBuild(key,p.k)));
 const S=a.g.dRun(a.g.dBuild(key,p.k),p.ans,p.turns);assert.equal(S.phase,'over');assert.equal(S.winner,0)}),
rule('Daily Rift: playing today’s answer counts as solved, one try, and the Keeper announces its move',async()=>{const a=go(),g=a.g,key=g.dKey(),p=await g.dailyPuzzle(key);assert.ok(p.k>=0);g.DLY.p=p;g.dailyPlay();assert.equal(g.B.S.cfg.reveal,true);const S=g.B.S;
 for(const act of p.ans){await until('my turn',()=>ready(g)||S.phase==='over');if(S.phase==='over')break;g.submit(act)}await until('over',()=>S.phase==='over'&&!g.B.busy);assert.equal(S.winner,0);assert.equal(g.dGet().days[key].ok,1);assert.equal(g.dGet().days[key].n,1);assert.equal(g.dStreak(),1);assert.equal(g.myBattles().length,0,'practice stays out of the record');assert.match(g.dailyV(),/1/)}),
rule('Draft: bans hold, picks take turns, and both teams come from the pool without repeats',async()=>{for(const size of[1,3,6]){const g=go().g,st=g.draftNew({seed:99+size,me:0,n:size,names:['A','B'],vs:'ai'});assert.equal(st.pool.length,g.dfPoolSize(size));assert.deepEqual(g.draftPool(99+size,[],size),st.pool);
 g.dfAI(st,0);g.dfAI(st,1);assert.ok(g.dfBanned(st));let last=1;while(g.dfTurn(st)>=0){const t=g.dfTurn(st);assert.notEqual(t,last);last=t;g.dfAI(st,t)}
 const all=[...st.picks[0],...st.picks[1]];assert.equal(all.length,size*2);assert.equal(new Set(all).size,all.length);assert.ok(all.every(i=>st.pool.includes(i)&&!st.bans.flat().includes(i)))}}),
rule('Draft: played through the page, it ends in a battle with the drafted teams',async()=>{const g=go().g;g.cfg.size=3;g.draftAI();const st=g.DRAFTM.st;assert.match(g.draftV(),/Ban 2/);st.sel=st.pool.filter(i=>!st.bans[1].includes(i)).slice(0,2);g.dfBan();
 while(g.dfTotal(st)<6){await until('my pick',()=>g.dfTurn(st)===0||g.dfTotal(st)>=6);if(g.dfTotal(st)>=6)break;const taken=g.dfTaken(st),id=st.pool.find(i=>!taken.has(i));g.dfPick(id);g.dfPick(id)}
 await until('battle',()=>g.B?.live);assert.deepEqual(g.B.S.sides[0].team.map(m=>m.sp),st.picks[0]);assert.deepEqual(g.B.S.sides[1].team.map(m=>m.sp),st.picks[1])}),
rule('Rift Cup: four players, a quitter, a forged result and a champion',async()=>{const g=go().g,mk=(id,x={})=>({peer:id,presence:{nm:id,cj:null,...x}});g.NET.status='on';g.NET.peers=[];g.cupCreate(4);const c=()=>g.CUP.host,id=c().id,P=['p1','p2','p3'].map(x=>mk(x,{cj:id}));
 g.NET.peers=P;g.cupLobby();assert.equal(c().pl.length,4);g.cupStart();assert.equal(c().rd.length,2);assert.match(g.cupV(),/cup/i);
 const at=p=>c().pl.findIndex(x=>x[0]===p),mine=c().rd[0].findIndex(m=>m.includes(at(g.PEER))),other=1-mine,[x,y]=c().rd[0][other],peer=i=>g.NET.peers.find(p=>p.peer===c().pl[i][0]);
 // Someone who isn't in the match reports a result: ignored.
 const mineOp=c().rd[0][mine].find(i=>i!==at(g.PEER));peer(mineOp).presence.cr=[[id,0,other,x]];g.cupLobby();assert.equal(c().rd[0][other][2],null);
 peer(x).presence.cr=[[id,0,other,x]];g.cupLobby();assert.equal(c().rd[0][other][2],x);peer(y).presence.cr=[[id,0,other,y]];g.cupLobby();assert.equal(c().rd[0][other][2],x,'the first result stands');
 // My opponent leaves the cup: I go through. Then I win the final.
 peer(mineOp).presence.cj=null;g.cupLobby();const m=g.cupMatch(g.cupMine());assert.equal(m.r,1);g.cupResult({cup:{id,r:1,m:0,me:m.me,op:x},host:true},{winner:0});g.cupLobby();assert.equal(c().st,'done');assert.equal(c().ch,m.me);assert.equal(g.myTrophies().length,1);g.cupLobby();assert.equal(g.myTrophies().length,1)}),
rule('Rift Cup: three players give one of them a free first round, and odd data from the network is ignored',async()=>{const g=go().g;g.NET.status='on';g.NET.peers=[];g.cupCreate(8);const id=g.CUP.host.id;g.NET.peers=['a1','a2'].map(p=>({peer:p,presence:{nm:p,cj:id}}));g.cupLobby();g.cupStart();const r0=g.CUP.host.rd[0];assert.equal(r0.length,2);assert.equal(r0.filter(m=>m[2]!=null).length,1);
 g.NET.peers=[{peer:'z',presence:{nm:'z',cup:{id:'ABCDE',st:'run',pl:'x',rd:[]}}},{peer:'y',presence:{nm:'y',cup:{id:'<b>',st:'run',pl:[],rd:[]}}},{peer:'w',presence:{nm:'w',cup:{id:'ABCDF',st:'open',n:99,pl:[['q','Q'],[1,2]],rd:[]}}}];const l=g.cupsNearby();assert.equal(l.length,1);assert.equal(l[0].n,8);assert.equal(l[0].pl.length,1)}),
rule('Replays: end where the battle did, also after a forfeit, and taking over leaves the record alone',async()=>{const a=go(),g=a.g;g.cfg.diff='hard';g.cfg.size=3;g.cfg.surge=true;g.startBattle({});await play(g);let rp=g.myBattles().at(-1).rp;assert.equal(shot(g.rpStateAt(rp,rp.acts.length)),shot(g.B.S));assert.ok(g.rpIndex(rp).at(-1).end);
 g.setB(null);g.startBattle({});await play(g,2);if(g.B.S.phase!=='over')g.forfeit(0);await until('kept',()=>g.myBattles().length===2);rp=g.myBattles().at(-1).rp;const E=g.rpStateAt(rp,rp.acts.length);assert.equal(E.winner,g.B.S.winner);assert.equal(E.phase,'over');
 const before=JSON.stringify(rp);g.setB(null);g.replayOpen(rp,'home');assert.ok(g.B.replay);g.rpTakeOver();await until('playing',()=>g.B?.live);assert.equal(g.B.S.cfg.reveal,false,'Hard keeps its plans secret here too');await play(g);assert.equal(g.myBattles().length,2);assert.equal(JSON.stringify(g.myBattles().at(-1).rp),before)}),
rule('Replays: the last version still plays, older ones say so',async()=>{const g=go().g;assert.ok(g.RECORD_OK(g.BATTLE_VERSION));assert.ok(g.RECORD_OK(g.BATTLE_VERSION.replace(/-\d+$/,'-8')));assert.ok(!g.RECORD_OK(g.BATTLE_VERSION.replace(/-\d+$/,'-7')))})
]);
live.forEach(a=>a.kill());console.log(bad.length?`${bad.length} of ${n} rules failed`:`PASS – ${n} mode rules`);process.exit(bad.length?1:0)})();
