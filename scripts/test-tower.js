'use strict';
// Rift Tower: HP, status and PP carry from floor to floor at the right scale, replays and resumed battles match what was played.
const assert=require('node:assert/strict'),{launch,store,wait,until}=require('./game-harness');
const N=['towerGet','towerSet','towerStart','towerPerk','towerBattle','towerFull','towerCond','towerBoon','towerV','towerSetDiff','towerSetLead','rpStateAt','submit','aiChoose','forfeit','quitText','BATTLE_VERSION','sanitizeBuild','myBattles','mkMon'];
const shot=S=>{const{cfg,...x}=S;return JSON.stringify(x)};
const ready=g=>g.B&&g.B.live&&!g.B.busy&&!g.B.sent&&g.B.S.need[0];
const go=async(g,turns=Infinity)=>{const S=g.B.S,t=S.turn;while(S.phase!=='over'&&S.turn-t<turns){await until('my turn',()=>ready(g)||S.phase==='over');if(S.phase==='over')break;g.submit(g.aiChoose(S,0))}await until('turn over',()=>!g.B.busy)};
function climb(lvl){const st=store();let a=launch(st,N);Object.assign(a.g.cfg,{lvl,speed:.15,diff:'hard'});a.g.towerSetDiff('easy');a.g.towerStart();a.g.towerPerk('scout');return a}
(async()=>{
 // Rules level 50: the climb still starts at full HP, because floors are fought at level 100.
 {const a=climb(50),g=a.g;g.towerBattle();const S=g.B.S;assert.equal(S.cfg.lvl,100);
  S.sides[0].team.forEach(m=>{assert.equal(m.hp,m.maxhp,'full HP on floor 1');assert.equal(m.pp.join(),g.mkMon(m,100).pp.join())});a.kill()}
 // A climb saved by an older version (HP at level 50) is scaled once.
 {const a=climb(100),g=a.g,r=g.towerGet();r.cv=0;r.carry=r.carry.map(c=>({...c,maxhp:Math.round(c.maxhp/2),hp:Math.round(c.maxhp/4)}));g.towerSet(r);
  const x=g.towerGet();x.carry.forEach((c,i)=>{assert.equal(c.maxhp,g.towerFull(x.team[i]).maxhp);assert(Math.abs(c.hp/c.maxhp-.5)<.02)});assert.equal(x.cv,2);a.kill()}
 // Carried HP, status and PP are part of the record: the replay ends where the battle did.
 {const a=climb(100),g=a.g,r=g.towerGet();r.carry[0]={...r.carry[0],hp:Math.round(r.carry[0].maxhp*.6),status:'tox',tox:2,pp:r.carry[0].pp.map(()=>3)};r.carry[1]={...r.carry[1],status:'slp',slp:2,hp:40};g.towerSet(r);
  g.towerBattle();let m=g.B.S.sides[0].team[0];assert.equal(m.hp,r.carry[0].hp);assert.equal(m.status,'tox');assert.equal(Math.max(...m.pp),3);
  await go(g);const rp=g.myBattles().at(-1).rp;assert.equal(rp.carry[0].status,'tox');assert.equal(shot(g.rpStateAt(rp,rp.acts.length)),shot(g.B.S),'the replay matches');a.kill()}
 // Closing the app during a floor: the same battle carries on, and the lead can't be changed meanwhile.
 {let a=climb(100);a.g.towerBattle();await go(a.g,3);if(a.g.B.S.phase!=='over'){const before=shot(a.g.B.S),turn=a.g.B.S.turn,team=JSON.stringify(a.g.towerGet().team);a.kill();a=launch(a.storage,N);a.g.cfg.speed=.15;
   const r=a.g.towerGet();assert(r.live.rec.acts.length);assert.match(a.g.towerV(),new RegExp('paused at turn '+turn));assert.match(a.g.towerV(),/Resume battle/);
   a.g.towerSetLead(1);assert.equal(JSON.stringify(a.g.towerGet().team),team,'lead unchanged');
   a.g.towerBattle();assert.equal(shot(a.g.B.S),before,'same turn');assert.equal(a.g.quitText(),'Your climb ends on this floor.');
   await go(a.g);const x=a.g.towerGet();assert.equal(x.live,null);assert.notEqual(x.phase==='ready'&&x.floor===1,true,'the floor counted')}a.kill()}
 // The app closes just after the last blow, before the result shows: it still counts, once.
 {let a=climb(100);a.g.towerBattle();const S=a.g.B.S;let last;while(S.phase!=='over'){await until('my turn',()=>ready(a.g)||S.phase==='over');if(S.phase==='over')break;a.g.submit(a.g.aiChoose(S,0));if(S.phase==='over'){last=a.storage.getItem('ca6_tower');break}}
  assert(last);a.kill();a.storage.setItem('ca6_tower',last);a=launch(a.storage,N);const win=S.winner===0;a.g.towerBattle();const x=a.g.towerGet();
  assert.equal(x.live,null);if(win)assert(x.floor===2||x.phase==='boon');else assert.equal(x.phase,'over');a.kill()}
 // After an update the paused battle starts again with the same team.
 {let a=climb(100);a.g.towerBattle();await go(a.g,2);const r=a.g.towerGet();if(r.live?.rec){r.live.rec.v='old';a.g.towerSet(r);a.kill();a=launch(a.storage,N);a.g.towerBattle();assert.equal(a.g.B.S.turn,1);assert.match(a.html('#modalc'),/Battle restarts/)}a.kill()}
 // "Official stats only", also when it is switched on between floors: the HP carried keeps its share of the real maximum.
 {const a=climb(100),g=a.g,r=g.towerGet();r.team[0]={...r.team[0],bs:[255,255,255,255,255,255]};r.carry[0]=g.towerFull(r.team[0]);r.carry[0].hp=Math.round(r.carry[0].maxhp/2);g.towerSet(r);g.cfg.std=true;g.towerBattle();const m=g.B.S.sides[0].team[0];assert.ok(Math.abs(m.hp/m.maxhp-.5)<.02,m.hp+'/'+m.maxhp);assert.equal(g.towerFull(r.team[0]).maxhp,m.maxhp);a.kill()}
 // Forfeiting ends the climb; the difficulty can be changed on the page that follows.
 {const a=climb(100),g=a.g;g.towerBattle();g.forfeit(0);assert.equal(g.towerGet().phase,'over');g.towerSetDiff('hard');assert.equal(g.towerGet().diffMode,'hard');assert.match(g.towerV(),/data-tdiff="hard"/);a.kill()}
 console.log('PASS – Rift Tower: carried HP at any Rules level, older climbs, replays, resume after closing, last-blow results, updates and forfeits.');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>setTimeout(()=>process.exit(),50));
