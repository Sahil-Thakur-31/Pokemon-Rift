'use strict';
// What the coach says after a battle must match the battle log and the momentum graph. Run with: npm test coach
const assert=require('node:assert/strict'),{launch,store}=require('./game-harness.js');
const s=store();s.setItem('ca6_guided','1');
const g=launch(s,['newBattle','randomParty','rivalTeam','RIVALS','playStep','aiChoose','COACH','battleStory','verdict','patterns','analyzeBattle','momentumSeries','DEF_CFG','SP','MV','build','coachClone','step','turnHits']).g;
const bad=[];let n=0;const rule=async(name,fn)=>{n++;try{await fn()}catch(e){bad.push(name);console.log('FAIL – '+name+': '+String(e.stack||e).replace(/\s+/g,' ').slice(0,600))}};
const sp=name=>g.SP.findIndex(x=>x?.n===name),mv=name=>{const i=g.MV.findIndex(x=>x?.n===name);assert.ok(i>=0,name);return i};
const battle=(mine,foe,cfg={},seed=Math.random()*2**31|0)=>{const S=g.newBattle({...g.DEF_CFG,size:mine.length,diff:'hard',bag:0,...cfg},[mine,foe],['Me','Foe'],seed,[{},{}]);S.ai=true;return S};
const auto=S=>{let k=0;while(S.phase!=='over'&&k++<400)g.playStep(S,[0,1].map(q=>S.need[q]?g.aiChoose(S,q):{k:'pass'}));return S};
// A battle past the lead choice, with these moves and changes: [species, move, {fields}] for each Pokémon.
const duel=(a,b,seed)=>{const team=l=>l.map(([x])=>g.build(sp(x))),S=battle(team(a),team(b),{},seed);
 while(S.phase!=='choose')g.step(S,[0,1].map(q=>S.need[q]?{k:'switch',to:0}:{k:'pass'}));
 [a,b].forEach((l,q)=>l.forEach(([,m,o],i)=>Object.assign(S.sides[q].team[i],{mv:[mv(m)],pp:[20],it:'none',ability:'none'},o)));return S};
const hit={k:'move',i:0},one=S=>{const h=[{pre:g.coachClone(S),acts:[hit,hit]}],ev=g.step(S,[hit,hit]);return{h,ev,st:g.battleStory(h,0)}};
(async()=>{
await rule('The summary agrees with the momentum graph, and knockouts with the engine',()=>{const t0=Date.now();let done=0;
 for(let b=0;b<160&&Date.now()-t0<20000;b++){const size=[1,3,6][b%3],rv=b%2,mine=rv?g.rivalTeam(g.RIVALS[b%6]):g.randomParty([]),foe=rv?g.rivalTeam(g.RIVALS[(b*5+1)%6]):g.randomParty(mine),S=auto(battle(mine.slice(0,size),foe.slice(0,size)));if(S.phase!=='over'||S.winner<0)continue;done++;
  const st=g.battleStory(g.COACH.get(S),0),v=g.verdict({S,me:0,story:st,id:String(b)}),pts=g.momentumSeries(S,0).slice(1).map(p=>p[0]);
  if(/never got ahead of you|kept the lead the whole way|never really behind|start to finish/.test(v))assert.ok(Math.min(...pts)>=-.05,v+pts);
  if(/took control early|never let you back in|set the pace|stayed ahead for most/.test(v))assert.ok(Math.max(...pts)<=.05,v+pts);
  assert.doesNotMatch(v,/with no Pokémon left|no Pokémon to spare|no still|— no|undefined|NaN/);
  st.theirs.forEach((x,i)=>assert.ok(x.ko<=S.sides[1].team[i].sx.ko,'foe knockouts'));st.mine.forEach((x,i)=>assert.ok(x.ko<=S.sides[0].team[i].sx.ko,'own knockouts'))}
 assert.ok(done>60,'battles '+done)});
await rule('Damage in the advice is the damage in the battle log',async()=>{let seen=0;const t0=Date.now();
 for(let b=0;b<60&&seen<12&&Date.now()-t0<25000;b++){const mine=g.randomParty([]).slice(0,3),foe=g.randomParty(mine).slice(0,3),S=battle(mine,foe,{diff:'normal',reveal:true});let k=0;
  while(S.phase!=='over'&&k++<200)g.playStep(S,[0,1].map(q=>!S.need[q]?{k:'pass'}:q===0&&S.phase==='choose'&&Math.random()<.5?{k:'move',i:Math.floor(Math.random()*4)}:g.aiChoose(S,q)));
  const h=g.COACH.get(S);for(const r of h)r.open=r.pre.phase==='choose';const out=await new Promise(r=>g.analyzeBattle(S,0,r));assert.ok(out?.items);
  for(const x of out.items.filter(x=>x.kind==='fix'&&x.type==='move')){assert.doesNotMatch(x.text,/undefined|NaN|null/);const m=/took (\d+)% off|did (\d+)% to|resists, for (\d+)%|for (\d+)% on/.exec(x.text);if(!m)continue;seen++;
   const r=h.find(r=>r.pre.turn===x.turn&&r.pre.phase==='choose'),c=g.coachClone(r.pre),ev=g.step(c,g.coachClone(r.acts)),d=g.turnHits(r.pre,ev,c).hits.filter(q=>q.by.s===0).reduce((a,q)=>a+q.pct,0);assert.equal(+(m[1]||m[2]||m[3]||m[4]),Math.round(d*100),x.text)}}
 assert.ok(seen>=3,'checked '+seen)});
await rule('Life Orb and poison are nobody’s hit',()=>{const S=duel([['Blastoise','Shell Smash']],[['Snorlax','Tackle',{it:'orb',status:'psn'}]]),pre=g.coachClone(S),ev=g.step(S,[hit,hit]),d=g.turnHits(pre,ev,S);
 assert.ok(S.sides[1].team[0].hp<pre.sides[1].team[0].hp,'it did lose HP');assert.equal(d.hits.filter(h=>h.by.s===0).length,0);assert.equal(d.hits.length,1);assert.equal(d.hits[0].pct,ev.find(e=>e.k==='hit').pct/100)});
await rule('A burn from your own Flame Orb and a faint from poison are not blamed on the foe',()=>{let S=duel([['Machamp','Harden',{it:'flameorb'}]],[['Squirtle','Withdraw']]);let r=one(S);
 if(S.sides[0].team[0].status==='brn'){assert.equal(r.st.ailments.length,1);assert.equal(r.st.ailments[0].by,null)}
 S=duel([['Machamp','Harden',{hp:1,status:'psn'}],['Pikachu','Harden']],[['Squirtle','Withdraw'],['Pikachu','Harden']]);r=one(S);assert.equal(S.sides[0].team[0].fainted,true);assert.equal(r.st.deaths.length,1);assert.equal(r.st.deaths[0].by,null);assert.equal(r.st.theirs[0].ko,0);assert.equal(r.st.early.length,0)});
await rule('Being paralysed is not being too slow, and the rival’s bad luck is not yours',()=>{let stuck=0,slow=0,foe=0;for(let i=1;i<200;i++){
  let S=duel([['Garchomp','Harden',{hp:1,status:'par'}],['Pikachu','Harden']],[['Garchomp','Tackle'],['Pikachu','Harden']],i*7919);S.sides[0].team[0].st[5]=900;let r=one(S);if(S.sides[0].team[0].fainted&&r.ev.some(e=>/can't move/.test(e.s))){stuck++;assert.equal(r.st.early.length,0);assert.equal(r.st.luck.length>0,true)}
  S=duel([['Garchomp','Harden',{hp:1}],['Pikachu','Harden']],[['Garchomp','Tackle'],['Pikachu','Harden']],i*7919);S.sides[0].team[0].st[5]=1;r=one(S);if(S.sides[0].team[0].fainted){slow++;assert.equal(r.st.early.length,1);assert.equal(r.st.theirs[0].ko,1)}
  S=duel([['Garchomp','Harden']],[['Garchomp','Harden',{status:'par'}]],i*7919);r=one(S);if(r.ev.some(e=>/can't move/.test(e.s))){foe++;assert.equal(r.st.luck.length,0)}}
 assert.ok(stuck>5&&slow>5&&foe>5,[stuck,slow,foe].join())});
await rule('An ability that stops a type counts as an answer to it',()=>{const S=duel([['Hydreigon','Harden',{ability:'levitate'}],['Pikachu','Harden']],[['Garchomp','Earthquake'],['Pikachu','Harden']]),z={dealt:0,ko:0,moves:{},types:{},setups:[],effs:[],used:0,field:0};S.winner=1;S.phase='over';
 const story={mine:[z,z],theirs:[{...z,dealt:2,ko:2,moves:{Earthquake:2},types:{Earthquake:8}},z],steps:[],deaths:[],early:[],luck:[],ailments:[],switches:0,freeHits:0,hazard:0,hzKinds:[]},say=()=>g.patterns({S,me:0,story,id:'1'},[]).find(x=>x.kind==='threat').text;
 assert.match(say(),/Hydreigon/);assert.doesNotMatch(say(),/Nothing on your team|no Ground resist/);S.sides[1].team[0].ability='moldbreaker';assert.match(say(),/Nothing on your team|no Ground resist/)});
console.log(bad.length?`${bad.length} of ${n} rules failed`:`PASS – ${n} coach rules`);process.exit(bad.length?1:0)})();
