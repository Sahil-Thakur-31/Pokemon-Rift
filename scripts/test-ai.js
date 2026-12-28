'use strict';
// Checks that the computer trainer plays sensibly: no moves that can't work, leaves lost match-ups, Hard thinks ahead and keeps its plan
// to itself, varied items, and the "Official stats" rule. Run with: npm test ai
const assert=require('node:assert/strict'),{launch}=require('./game-harness.js');
const A=launch({},['SP','MV','AB','dexIndex','build','newBattle','step','act','aiChoose','aiThink','DEF_CFG','revealOn','randomParty','itemIdeas','cleanCfg','packCfg','startBattle','B','cfg','canEvolve','ls','loadLocal']),g=A.g;
const bad=[];let n=0;const rule=(name,fn)=>{n++;try{fn()}catch(e){bad.push(name);console.log('FAIL – '+name+': '+String(e.message).replace(/\s+/g,' ').slice(0,300))}};
const mv=k=>{const m=g.MV.find(m=>m.key===k);assert.ok(m,'no move '+k);return m};
const kit=(id,ab,moves,it='none')=>{const b=g.build(g.dexIndex.get(id));if(ab)b.ab='pk_'+ab;b.mv=moves.map(k=>mv(k).id);b.it=it;return b};
const CFG={...g.DEF_CFG,rotate:false,rolls:false,crit:false,bag:0,swRule:'none',size:6,fmt:1};
const start=(mine,foe,diff='normal',fmt=1)=>{const S=g.newBattle({...CFG,diff,fmt},[mine,foe],['A','B'],7),lead={k:'multi',a:Array.from({length:fmt},(_,k)=>({k:'switch',to:k}))};g.step(S,[fmt>1?lead:{k:'switch',to:0},fmt>1?lead:{k:'switch',to:0}]);S.turn=5;return S};
const picks=(S,fn=g.aiChoose,times=60)=>{const c={};for(let i=0;i<times;i++){const a=fn(S,1),k=a.k==='move'?g.MV[g.act(S,1).mv[a.i]].key:a.k+(a.to??'');c[k]=(c[k]||0)+1}return c};
const never=(S,k)=>{for(const f of[g.aiChoose,g.aiThink]){S.cfg.diff=f===g.aiThink?'hard':'normal';const c=picks(S,f,f===g.aiThink?6:60);assert.ok(!c[k],k+' chosen: '+JSON.stringify(c))}};
const tank=(ab,id=143)=>[kit(id,ab,['bodyslam','rest','crunch','protect'])];

rule('no status move into Good as Gold',()=>never(start([kit(1000,'goodasgold',['shadowball','makeitrain','protect','nastyplot'])],[kit(181,'static',['thunderwave','thunderbolt','dragonpulse','protect'])]),'thunderwave'));
rule('no powder into Overcoat',()=>never(start([kit(91,'overcoat',['icebeam','surf','protect','rest'])],[kit(549,'chlorophyll',['sleeppowder','gigadrain','hyperbeam','protect'])]),'sleeppowder'));
rule('no Prankster status into Dark types',()=>never(start([kit(197,'synchronize',['foulplay','snarl','protect','rest'])],[kit(547,'prankster',['stunspore','moonblast','gigadrain','protect'])]),'stunspore'));
rule('no poison through Safeguard',()=>{const S=start(tank('thickfat'),[kit(73,'clearbody',['toxic','surf','sludgebomb','protect'])]);S.sides[0].safe=5;never(S,'toxic')});
rule('no priority move on Psychic Terrain',()=>{const S=start(tank('thickfat'),[kit(212,'technician',['bulletpunch','xscissor','knockoff','protect'])]);S.terrain={k:'psychic',left:5};never(S,'bulletpunch')});
rule('Normal-only Snorlax leaves Gengar to a teammate',()=>{const S=start([kit(94,'cursedbody',['sludgebomb','shadowball','thunderbolt','protect'])],[kit(143,'thickfat',['bodyslam','hyperbeam','doubleedge','facade']),kit(197,'synchronize',['foulplay','darkpulse','snarl','protect'])]);
 const c=picks(S);assert.ok((c.switch1||0)>=55,JSON.stringify(c))});
rule('a trained-up Pokémon stops raising its stats',()=>{const S=start(tank('thickfat'),[kit(143,'thickfat',['swordsdance','bodyslam','crunch','earthquake'])]);g.act(S,1).bo.atk=4;const c=picks(S);assert.ok((c.swordsdance||0)<=2,JSON.stringify(c))});
rule('in double battles two Pokémon don’t both finish the same nearly beaten foe',()=>{const s=['surf','protect','icebeam','rest'],S=start([kit(143,'thickfat',s),kit(143,'thickfat',s)],[kit(134,'waterabsorb',['surf','icebeam','hyperbeam','protect'].slice(1)),kit(196,'synchronize',['psychic','shadowball','protect'])],'normal',2);
 S.sides[0].team[0].hp=8;let both=0;for(let i=0;i<40;i++){const a=g.aiChoose(S,1).a;if(a[0].k==='move'&&a[1].k==='move'&&a[0].t===0&&a[1].t===0)both++}assert.ok(both<=6,both+' of 40')});
rule('Hard takes a knockout when it moves first',()=>{const S=start([kit(9,'torrent',['surf','icebeam','protect','rest'])],[kit(135,'voltabsorb',['thunderbolt','shadowball','thunderwave','protect'])],'hard');g.act(S,0).hp=30;const c=picks(S,g.aiThink,8);assert.ok(c.thunderbolt>=7,JSON.stringify(c))});
rule('thinking ahead leaves the battle untouched and always gives a legal choice',()=>{const S=start([kit(9,'torrent',['surf','icebeam','protect','rest']),kit(3,'overgrow',['gigadrain','sludgebomb','protect','synthesis'])],[kit(135,'voltabsorb',['thunderbolt','shadowball','thunderwave','protect']),kit(6,'blaze',['flamethrower','airslash','roost','protect'])],'hard'),before=JSON.stringify(S);
 const a=g.aiThink(S,1);assert.equal(JSON.stringify(S),before);assert.ok(a.k==='move'&&a.i>=0&&a.i<4||a.k==='switch'&&a.to===1,JSON.stringify(a))});
rule('Hard keeps its move secret unless asked; Easy and Normal announce it',()=>{const c=g.DEF_CFG;assert.ok(g.revealOn({...c,diff:'normal'}));assert.ok(!g.revealOn({...c,diff:'hard'}));assert.ok(g.revealOn({...c,diff:'hard',revealHard:true}));assert.ok(!g.revealOn({...c,diff:'easy',reveal:false}))});
rule('random teams hold sensible, varied items',()=>{const seen=new Set();for(let i=0;i<60;i++){const t=g.randomParty([]);assert.equal(new Set(t.map(b=>b.it)).size,t.length,'same item twice');for(const b of t){seen.add(b.it);
  if(b.it==='evio')assert.ok(g.canEvolve(b));if(b.it==='sludge')assert.ok(b.ty.includes(7));if(['band','visor','scarf','vest'].includes(b.it))assert.ok(b.mv.every(i=>g.MV[i].c!=='X'),b.it+' with a status move')}}assert.ok(seen.size>=25,seen.size+' different items')});
rule('Official stats: changed base stats and types don’t count, and the rule travels with a challenge',()=>{const b=kit(143,'thickfat',['bodyslam','rest','crunch','protect']);b.bs=[255,255,255,255,255,255];b.ty=[13,-1].filter(t=>t>=0);const fair=kit(143,'thickfat',['bodyslam','rest','crunch','protect']);
 const S=g.newBattle({...CFG,std:true},[[b],[fair]],['A','B'],1);assert.deepEqual(S.sides[0].team[0].st,S.sides[1].team[0].st);assert.deepEqual(S.sides[0].team[0].ty,[0]);
 const T=g.newBattle({...CFG},[[b],[fair]],['A','B'],1);assert.ok(T.sides[0].team[0].st[1]>T.sides[1].team[0].st[1]);assert.equal(g.cleanCfg({...g.packCfg(),std:true}).std,true);assert.equal(g.cleanCfg(g.packCfg()).std,false)});
console.log(bad.length?`${bad.length} of ${n} rules failed`:`PASS – ${n} rival rules`);A.kill?.();process.exit(bad.length?1:0);
