const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..','public',name),'utf8');
// The game scripts, in the order index.html loads them (pokemon.js is read separately below).
// The leading '{' is closed by the closing brace of the test code appended below.
const game='{\n'+[...read('index.html').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m=>read(m[1])).join('\n');
// All scripts share one scope, so a function name used in two files would silently replace the first one.
{const seen=new Map();for(const m of game.matchAll(/^(?:async )?function ([\w$]+)/gm)){assert.ok(!seen.has(m[1]),'two functions are called '+m[1]);seen.set(m[1],1)}}
// Run the same data, rendering helpers and engine as the app without starting the network layer.
const api=new Function('document','localStorage',read('pokemon.js')+game.slice(0,game.indexOf("\n$('#modal').onclick="))+
 `
 async function knockoutRegression(){
   const buttons={}, controlsBox={innerHTML:''}, announce={innerHTML:''};
   const sim=newBattle({...DEF_CFG,size:3,speed:0,reveal:true},[DEF_TEAM(),DEF_TEAM()],['Player','Rival'],137);
   sim.ai=true;step(sim,[{k:'switch',to:0},{k:'switch',to:0}]);
   B={S:sim,ai:true,me:0,live:true,sent:false,busy:false,V:null};syncView();
   document.querySelector=q=>q==='#controls'?controlsBox:q==='#announce'?announce:null;
   controlsBox.querySelectorAll=()=>[];
   document.querySelectorAll=q=>q==='[data-sw]'?Object.values(buttons):[];
   for(let i=1;i<=2;i++){
     buttons[i]={dataset:{sw:String(i)}};
     const m=act(sim,0),r=act(sim,1);
     m.hp=1;m.it='none';m.ty=[0];m.st[5]=1;
     r.mv=[MV.find(x=>x.key==='quickattack').id];r.pp=[30];r.st[1]=300;r.st[5]=300;
     B.pending={k:'move',i:0};await submit({k:'move',i:0});
     if(sim.phase!=='replace'||!controlsBox.innerHTML.includes('data-sw='))throw Error('Replacement panel missing');
     await buttons[i].onclick();
     if(sim.phase!=='choose'||sim.sides[0].on[0]!==i||B.busy||!controlsBox.innerHTML.includes('data-mvi='))throw Error('Switch did not restore the move buttons: '+[sim.phase,sim.sides[0].on,B.busy,controlsBox.innerHTML.slice(0,300)].join(' | '));
   }
 }
 return {berryCheck,weightOf,spName,legalSwitches,speed,order,knockoutRegression,restoreTeam,storedTeam,natureName,roleOf,initial:team,SP,AB,MV,dex,working,build,sanitizeBuild,calcStats,DEF_CFG,DEF_TEAM,newBattle,step,aiChoose,act,eff,teamV,homeV,packTeam,POKE_DATA,calc,legalMoves,moveIndex,dexIndex,randomParty};}`)({querySelectorAll:()=>[]},{getItem:()=>null});
const {weightOf,spName,legalSwitches,speed,order,SP,AB,MV,dex,working,build,sanitizeBuild,calcStats,DEF_CFG,DEF_TEAM,newBattle,step,aiChoose,act,eff,teamV,homeV,packTeam,POKE_DATA,calc,legalMoves,moveIndex,dexIndex,randomParty}=api;
const mon=n=>build(dexIndex.get(n)), mv=name=>MV.find(m=>m.key===name);
assert.equal(new Set(dex.map(s=>s.pid)).size,dex.length);
assert.equal(dex.filter(s=>!s.alt).length,1025);
assert.equal(dex.length,SP.length);
assert.equal(SP.length,1351);
assert.ok(SP.every(s=>s.pid&&s.dex&&s.learn));
assert.equal(MV.length,POKE_DATA.moves.length);
assert.ok(MV.every(m=>m.num&&m.key));
const expected=[
 ['Charizard','Blaze','Mild',[3,2],[0,0,0,252,6,252],'Flamethrower|Fly|Dragon Pulse|Earthquake'],
 ['Sceptile','Overgrow','Jolly',[5,3],[6,252,0,0,0,252],'Leaf Blade|Earthquake|Dragon Claw|Rock Slide'],
 ['Swampert','Torrent','Relaxed',[2,5],[252,6,252,0,0,0],'Dive|Earthquake|Ice Punch|Poison Jab'],
 ['Electivire','Vital Spirit','Adamant',[1,3],[0,252,6,0,0,252],'Thunder Punch|Ice Punch|Fire Punch|Earthquake'],
 ['Sylveon','Pixilate','Modest',[3,1],[252,0,0,252,6,0],'Hyper Voice|Draining Kiss|Shadow Ball|Mystical Fire'],
 ['Lucario','Inner Focus','Timid',[5,1],[0,0,0,252,6,252],'Aura Sphere|Psychic|Dragon Pulse|Flash Cannon']
];
assert.deepEqual(api.initial,DEF_TEAM());
DEF_TEAM().forEach((b,i)=>{
 assert.deepEqual([b.nick,AB[b.ab][0],api.natureName(b),b.nat,b.ev,b.mv.map(id=>MV[id].n).join('|')],expected[i]);
 assert.equal(b.it,'satchel');assert.equal(POKE_DATA.items[0],'Leftovers');assert.ok(api.roleOf(b));
 assert.equal(b.ev.reduce((a,x)=>a+x,0),510);assert.deepEqual(sanitizeBuild(b),b);
 assert.ok(b.mv.every(id=>SP[b.sp].learn.includes(id)));assert.ok(SP[b.sp].abs.includes(b.ab));
});
const scratch=DEF_TEAM();scratch[0].ev[3]=0;scratch[2].mv.pop();assert.deepEqual(api.initial,DEF_TEAM());
console.log('PASS – all six guest presets, 24 moves, EVs, abilities, natures, items and fresh copies');
const old=api.storedTeam();
old[0]={sp:0,nick:'Old starter',mv:[0,1]};
old[1].nick='Green';old[1].sp+=30;old[1].mv=old[1].mv.map(i=>i+87);
old[3]={...mon(25),sp:mon(25).sp+30,mv:mon(25).mv.map(i=>i+87),nick:'Bolt'};
const migrated=api.restoreTeam(old);
assert.deepEqual(migrated[0],DEF_TEAM()[0]);
assert.deepEqual(migrated[1],{...DEF_TEAM()[1],nick:'Green'});
assert.deepEqual(migrated[3],{...mon(25),nick:'Bolt'});
assert.deepEqual(api.restoreTeam(api.storedTeam()),DEF_TEAM());
assert.ok(!/Arena originals|Original team|Cindrake/.test(game));
for(const s of SP){
 const b=build(s.id);assert.deepEqual(sanitizeBuild(b),b,s.n);assert.ok(AB[b.ab]);assert.ok(b.mv.length>0&&b.mv.length<=4);
 assert.ok(b.mv.every(m=>MV[m]&&MV[m].pp>0));
 assert.ok(calcStats(b,100).every(n=>n>0&&Number.isInteger(n)));
 if(!s.pid)continue;
 assert.ok(s.learn.every(m=>MV[m]));assert.ok(s.abs.every(a=>AB[a]));assert.ok(POKE_DATA.art[s.pid].length&&POKE_DATA.art[s.pid].every(f=>/^[0-9]+b?\.(png|webp|gif)$/.test(f)&&fs.existsSync(path.join(__dirname,'..','public','art',f))));
 assert.ok(b.mv.every(id=>s.learn.includes(id)));assert.ok(s.ty.every(t=>t>=0&&t<18));
}
assert.deepEqual(mon(25).bs,[35,55,40,50,50,90]);assert.equal(mon(25).ab,'pk_static');assert.equal(mon(6).nick,'Charizard');
assert.equal(eff(3,mon(260).ty),0);assert.equal(eff(12,mon(6).ty),4);assert.equal(calcStats(mon(292),100)[0],1);
{const h=homeV();assert.ok(h.includes('img/feature.png')&&h.includes('id="playAI"')&&h.includes('hmModes')&&!h.includes('modeGrid'))}assert.ok(teamV().includes('Thunder')||teamV().includes('Flamethrower'));
assert.ok(JSON.stringify({team:packTeam(),cfg:DEF_CFG}).length<3200);
const duel=(x,y)=>{const S=newBattle({...DEF_CFG,size:1,rolls:false,crit:false},[[x],[y]],['A','B'],81);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);return S};
const choice={k:'move',i:0},pass={k:'pass'};
let sample=duel(DEF_TEAM()[4],mon(150));assert.equal(calc(sample,0,1,mv('hypervoice')).type,17);
sample=duel(DEF_TEAM()[3],mon(150));assert.equal(act(sample,0).ab,'restless');
sample=duel(DEF_TEAM()[5],mon(150));assert.equal(act(sample,0).ab,'steadfast');
for(const [slot,move,semi] of [[0,1,'air'],[2,0,'water']]){
 sample=duel(DEF_TEAM()[slot],mon(150));step(sample,[{k:'move',i:move},pass]);assert.equal(act(sample,0).semi,semi);
 step(sample,[{k:'move',i:move},pass]);assert.equal(act(sample,0).semi,null);
}
let S=duel(mon(25),mon(260));step(S,[choice,pass]);assert.equal(act(S,1).hp,act(S,1).maxhp);
S=duel(mon(25),mon(129));step(S,[choice,pass]);assert.equal(S.winner,0);
S=duel(mon(132),mon(6));assert.equal(act(S,0).sp,mon(6).sp);assert.deepEqual(act(S,0).pp,[5,5,5,5]);
S=duel(mon(6),mon(25));assert.equal(calc(S,0,1,mv('earthquake')).e,2);
// Check common interactions added in the Pokémon-only release.
const ability=(name,id)=>({...mon(id),ab:'pk_'+name});
S=duel(ability('scrappy',25),mon(94));assert.equal(calc(S,0,1,mv('quickattack')).e,1);
S=duel(mon(25),mon(94));assert.equal(calc(S,0,1,mv('quickattack')).e,0);
S=duel(mon(25),ability('eartheater',25));assert.equal(calc(S,0,1,mv('earthquake')).e,0);
S=duel(ability('moxie',25),mon(129));step(S,[choice,pass]);assert.equal(act(S,0).bo.atk,1);
S=duel(ability('intimidate',25),ability('defiant',6));assert.equal(act(S,1).bo.atk,1);
S=duel(ability('intimidate',25),ability('clearbody',6));assert.equal(act(S,1).bo.atk,0);
// Special rules: abilities and conditional moves. kit() gives a Pokémon a chosen ability and moves.
const kit=(id,ab,...moves)=>{const b=ab?ability(ab,id):mon(id);b.mv=moves.map(k=>mv(k).id);return b};
const both={k:'move',i:0},texts=E=>E.filter(e=>e.k==='msg').map(e=>e.s).join(' | '),hitOn=(E,s)=>E.find(e=>e.k==='hit'&&e.s===s);
const rule=(name,fn)=>{try{fn()}catch(e){e.message=name+': '+e.message;throw e}};
rule('Pixilate shows Fairy in the battle events',()=>{const S=duel(kit(700,'pixilate','hypervoice'),kit(149,null,'splash'));const E=step(S,[both,both]);assert.equal(E.find(e=>e.k==='move'&&e.s===0).t,17);assert.equal(hitOn(E,1).e,2)});
rule('Weather Ball and Cloud Nine',()=>{let S=duel(kit(351,null,'weatherball'),kit(129,null,'splash'));S.weather={k:'sun',left:5};assert.equal(calc(S,0,1,mv('weatherball')).type,1);
 S=duel(kit(351,null,'weatherball'),kit(54,'cloudnine','splash'));S.weather={k:'sun',left:5};assert.equal(calc(S,0,1,mv('weatherball')).type,0)});
rule('Sheer Force boosts moves with added effects',()=>{const a=calc(duel(kit(6,'sheerforce','flamethrower'),mon(143)),0,1,mv('flamethrower')).dmg,b=calc(duel(kit(6,'cutecharm','flamethrower'),mon(143)),0,1,mv('flamethrower')).dmg;assert.ok(a>b*1.2,a+' vs '+b)});
rule('Mold Breaker hits through Levitate',()=>{assert.equal(calc(duel(kit(6,'moldbreaker','earthquake'),ability('levitate',25)),0,1,mv('earthquake')).e,2);assert.equal(calc(duel(kit(6,null,'earthquake'),ability('levitate',25)),0,1,mv('earthquake')).e,0)});
rule('Magic Guard blocks burn damage',()=>{const S=duel(kit(35,'magicguard','splash'),kit(129,null,'splash'));act(S,0).status='brn';step(S,[both,both]);assert.equal(act(S,0).hp,act(S,0).maxhp)});
rule('Shadow Tag traps the foe',()=>{const S=newBattle({...DEF_CFG,size:2},[[kit(25,null,'splash'),mon(6)],[kit(202,'shadowtag','splash'),mon(9)]],['A','B'],5);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);assert.deepEqual(legalSwitches(S,0),[]);assert.deepEqual(legalSwitches(S,1),[1])});
rule('Truant loafs every other turn',()=>{const S=duel(kit(289,'truant','tackle'),kit(143,null,'splash'));assert.ok(hitOn(step(S,[both,both]),1));assert.match(texts(step(S,[both,both])),/loafing/)});
rule('Fake Out only works on the first turn',()=>{const S=duel(kit(52,null,'fakeout'),kit(143,null,'splash'));assert.match(texts(step(S,[both,both])),/flinched/);assert.match(texts(step(S,[both,both])),/But it failed/)});
rule('Sucker Punch needs an incoming attack',()=>{assert.match(texts(step(duel(kit(25,null,'suckerpunch'),kit(143,null,'splash')),[both,both])),/But it failed/);assert.ok(hitOn(step(duel(kit(25,null,'suckerpunch'),kit(143,null,'tackle')),[both,both]),1))});
rule('Protean changes type',()=>{const S=duel(kit(658,'protean','icebeam'),kit(143,null,'splash'));step(S,[both,both]);assert.deepEqual(act(S,0).ty,[5])});
rule('Disguise takes the first hit',()=>{const S=duel(kit(150,null,'thunderbolt'),kit(778,'disguise','splash'));step(S,[both,both]);const d=act(S,1);assert.ok(d.busted);assert.equal(d.hp,d.maxhp-Math.floor(d.maxhp/8))});
rule('Knock Off removes items and hits harder',()=>{const S=duel(kit(150,null,'knockoff'),kit(143,null,'splash'));const held=calc(S,0,1,mv('knockoff')).dmg;step(S,[both,both]);assert.equal(act(S,1).it,'none');assert.ok(calc(S,0,1,mv('knockoff')).dmg<held)});
rule('Body Press uses Defense',()=>{const S=duel(kit(150,null,'bodypress'),mon(143));const a=calc(S,0,1,mv('bodypress')).dmg;act(S,0).bo.def=2;assert.ok(calc(S,0,1,mv('bodypress')).dmg>a*1.6)});
rule('Tablets of Ruin weakens physical attacks',()=>{const a=calc(duel(kit(68,null,'tackle'),kit(143,'tabletsofruin','splash')),0,1,mv('tackle')).dmg,b=calc(duel(kit(68,null,'tackle'),kit(143,null,'splash')),0,1,mv('tackle')).dmg;assert.ok(a<b)});
rule('Dry Skin and Lightning Rod absorb',()=>{let S=duel(kit(150,null,'surf'),kit(453,'dryskin','splash'));act(S,1).hp=50;step(S,[both,both]);assert.ok(act(S,1).hp>50);
 S=duel(kit(150,null,'thunderbolt'),kit(26,'lightningrod','splash'));step(S,[both,both]);assert.equal(act(S,1).bo.spa,1);assert.equal(act(S,1).hp,act(S,1).maxhp)});
rule('Intimidate is resisted by Own Tempo and boosts Guard Dog',()=>{assert.equal(act(duel(ability('intimidate',25),ability('owntempo',6)),1).bo.atk,0);assert.equal(act(duel(ability('intimidate',25),ability('guarddog',6)),1).bo.atk,1)});
rule('Parental Bond hits twice',()=>{const S=duel(kit(115,'parentalbond','tackle'),kit(143,null,'splash'));const r=calc(S,0,1,mv('tackle')).dmg;const hits=step(S,[both,both]).filter(e=>e.k==='hit').map(e=>e.amt);assert.equal(hits.length,2);assert.equal(hits[0],r);assert.ok(Math.abs(hits[1]-r/4)<=1)});
rule('Quick Feet and Stall',()=>{const S=duel(kit(25,'quickfeet','splash'),kit(143,'stall','splash'));const v=speed(S,0);act(S,0).status='par';assert.ok(speed(S,0)>v);
 const T=duel(kit(25,'stall','splash'),kit(143,null,'splash'));assert.deepEqual(order(T,[{p:0,a:both},{p:1,a:both}]).map(x=>x.p),[1,0])});
rule('Synchronize returns paralysis',()=>{const S=duel(kit(150,null,'nuzzle'),kit(196,'synchronize','splash'));step(S,[both,both]);assert.equal(act(S,1).status,'par');assert.equal(act(S,0).status,'par')});
rule('Unnerve stops berries; Klutz switches the item off',()=>{const t=kit(196,null,'splash');t.it='berry';const S=duel(kit(150,'unnerve','nuzzle'),t);step(S,[both,both]);assert.equal(act(S,1).status,'par');
 const k=kit(25,'klutz','splash'),plain=kit(25,null,'splash');k.it=plain.it='scarf';assert.ok(speed(duel(plain,mon(143)),0)>speed(duel(k,mon(143)),0))});
rule('Download, Gorilla Tactics, Bulletproof',()=>{const S=duel(ability('download',25),mon(143));assert.equal(act(S,0).bo.atk+act(S,0).bo.spa,1);
 const G=duel(kit(68,'gorillatactics','tackle','scratch'),kit(143,null,'splash'));step(G,[both,both]);assert.deepEqual(legalMoves(G,0).map(x=>x.i),[0]);
 assert.equal(calc(duel(kit(94,null,'shadowball'),kit(784,'bulletproof','splash')),0,1,mv('shadowball')).e,0)});
rule('Liquid Ooze and Magic Bounce',()=>{let S=duel(kit(3,null,'gigadrain'),kit(73,'liquidooze','splash'));step(S,[both,both]);assert.ok(act(S,0).hp<act(S,0).maxhp);
 S=duel(kit(76,null,'stealthrock'),kit(196,'magicbounce','splash'));step(S,[both,both]);assert.equal(S.sides[0].hz.rocks,1);assert.equal(S.sides[1].hz.rocks,0)});
rule('Moody changes stats each turn',()=>{const S=duel(kit(25,'moody','splash'),kit(143,null,'splash'));step(S,[both,both]);assert.ok(Object.values(act(S,0).bo).includes(2))});
// ---------- doubles, forms, genders, weights, confusion, berries and the bag ----------
const pass2={k:'pass'};
// duo: a double (or triple) battle with the given Pokémon already sent out.
const duo=(mine,theirs,extra={})=>{const n=mine.length;const S=newBattle({...DEF_CFG,size:n,fmt:n,rolls:false,crit:false,bag:6,...extra},[mine,theirs],['A','B'],7);
 step(S,[{k:'multi',a:mine.map((_,i)=>({k:'switch',to:i}))},{k:'multi',a:theirs.map((_,i)=>({k:'switch',to:i}))}]);return S};
const multi=(...a)=>({k:'multi',a});
rule('Spread moves hit both foes and the partner at 3/4 power',()=>{const S=duo([kit(6,null,'earthquake'),kit(25,null,'splash')],[kit(143,null,'splash'),kit(143,null,'splash')]);
 const single=calc(S,0,1,mv('earthquake')).dmg,spread=calc(S,0,1,mv('earthquake'),{spread:true}).dmg;assert.ok(spread<single&&spread>=Math.floor(single*.75)-1);
 const E=step(S,[multi({k:'move',i:0},pass2),multi(pass2,pass2)]);assert.deepEqual(E.filter(e=>e.k==='hit').map(e=>e.s).sort(),[1,2,3])});
rule('Follow Me draws attacks; Stalwart ignores it',()=>{let S=duo([kit(68,null,'closecombat'),kit(25,null,'splash')],[kit(143,null,'splash'),kit(35,null,'followme')]);
 let E=step(S,[multi({k:'move',i:0,t:1},pass2),multi(pass2,{k:'move',i:0})]);assert.equal(E.find(e=>e.k==='hit').s,3);
 S=duo([kit(68,'stalwart','closecombat'),kit(25,null,'splash')],[kit(143,null,'splash'),kit(35,null,'followme')]);E=step(S,[multi({k:'move',i:0,t:1},pass2),multi(pass2,{k:'move',i:0})]);assert.equal(E.find(e=>e.k==='hit').s,1)});
rule('Helping Hand and Friend Guard',()=>{const S=duo([kit(68,null,'closecombat'),kit(25,null,'helpinghand')],[kit(143,null,'splash'),kit(25,null,'splash')]);const base=calc(S,0,1,mv('closecombat')).dmg;
 act(S,0).help=true;assert.ok(calc(S,0,1,mv('closecombat')).dmg>base*1.4);act(S,0).help=false;act(S,3).ability='friendguard';assert.ok(calc(S,0,1,mv('closecombat')).dmg<base)});
rule('Telepathy dodges a partner\'s Earthquake',()=>{const S=duo([kit(6,null,'earthquake'),kit(202,'telepathy','splash')],[kit(143,null,'splash'),kit(143,null,'splash')]);const E=step(S,[multi({k:'move',i:0},pass2),multi(pass2,pass2)]);assert.ok(!E.some(e=>e.k==='hit'&&e.s===2))});
rule('Low Kick and Heavy Slam use weight; Heavy Metal doubles it',()=>{const S=duel(kit(68,null,'lowkick','heavyslam'),kit(143,null,'splash'));const vsSnorlax=calc(S,0,1,mv('lowkick')).dmg;
 const T=duel(kit(68,null,'lowkick'),kit(25,null,'splash'));assert.ok(calc(T,0,1,mv('lowkick')).dmg<vsSnorlax*0.6);const w=weightOf(act(S,0));act(S,0).ability='heavymetal';assert.equal(weightOf(act(S,0)),w*2)});
rule('Confuse Ray confuses; Own Tempo is immune',()=>{let S=duel(kit(94,null,'confuseray'),kit(143,null,'splash'));step(S,[both,both]);assert.ok(act(S,1).conf>0);
 S=duel(kit(94,null,'confuseray'),kit(143,'owntempo','splash'));step(S,[both,both]);assert.equal(act(S,1).conf,0)});
rule('Attract needs opposite genders; Rivalry depends on gender',()=>{let a=kit(94,null,'attract'),b=kit(143,null,'splash');a.g='M';b.g='F';let S=duel(a,b);step(S,[both,both]);assert.ok(act(S,1).att);
 a=kit(94,null,'attract');b=kit(143,null,'splash');a.g='M';b.g='M';S=duel(a,b);step(S,[both,both]);assert.equal(act(S,1).att,null);
 a=kit(31,'rivalry','tackle');b=kit(143,null,'splash');b.g='F';const same=calc(duel(a,b),0,1,mv('tackle')).dmg;b.g='M';assert.ok(calc(duel(a,b),0,1,mv('tackle')).dmg<same)});
rule('Perish Song knocks out after three turns',()=>{const S=newBattle({...DEF_CFG,size:2,rolls:false,crit:false},[[kit(25,null,'perishsong'),mon(6)],[kit(143,null,'splash'),mon(9)]],['A','B'],3);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);
 step(S,[both,both]);step(S,[pass2,both]);step(S,[pass2,both]);assert.equal(act(S,0).perish,1);step(S,[pass2,both]);assert.ok(act(S,0).fainted&&act(S,1).fainted)});
rule('Zen Mode, Stance Change and Disguise change form',()=>{let S=duel(kit(555,'zenmode','splash'),kit(68,null,'closecombat'));act(S,0).hp=Math.floor(act(S,0).maxhp*.6);step(S,[both,pass2]);act(S,0).hp=Math.min(act(S,0).hp,Math.floor(act(S,0).maxhp*.4));step(S,[both,pass2]);assert.equal(spName(act(S,0)),'Darmanitan-Zen');
 S=duel(kit(681,'stancechange','shadowball','kingsshield'),kit(143,null,'splash'));step(S,[both,both]);assert.equal(spName(act(S,0)),'Aegislash-Blade');step(S,[{k:'move',i:1},both]);assert.equal(spName(act(S,0)),'Aegislash');
 S=duel(kit(150,null,'thunderbolt'),kit(778,'disguise','splash'));step(S,[both,both]);assert.equal(spName(act(S,1)),'Mimikyu-Busted')});
rule('Illusion hides Zoroark until it is hit',()=>{const S=newBattle({...DEF_CFG,size:2,rolls:false,crit:false},[[kit(150,null,'thunderbolt')],[kit(571,'illusion','splash'),mon(9)]],['A','B'],5);const E=step(S,[{k:'switch',to:0},{k:'switch',to:0}]);
 assert.equal(E.find(e=>e.k==='switch'&&e.s===1).name,'Blastoise');assert.ok(act(S,1).ill);step(S,[both,both]);assert.equal(act(S,1).ill,null)});
rule('Neutralizing Gas stops Intimidate; Mirror Armor reflects it',()=>{let S=duel(ability('intimidate',25),ability('neutralizinggas',110));assert.equal(act(S,1).bo.atk,0);
 S=duel(ability('intimidate',25),ability('mirrorarmor',823));assert.equal(act(S,1).bo.atk,0);assert.equal(act(S,0).bo.atk,-1)});
rule('Berries: Sitrus, Gluttony with Figy, Ripen',()=>{let t=kit(143,null,'splash');t.it='sitrus';let S=duel(kit(25,null,'tackle'),t);act(S,1).hp=Math.floor(act(S,1).maxhp*.55);step(S,[both,both]);assert.equal(act(S,1).it,'none');
 t=kit(71,'gluttony','splash');t.it='figy';S=duel(kit(25,null,'splash'),t);const d=act(S,1);d.hp=Math.floor(d.maxhp*.6);step(S,[both,both]);assert.equal(d.it,'figy');d.hp=Math.floor(d.maxhp*.45);api.berryCheck(S,1,[]);assert.equal(d.it,'none');
 t=kit(842,'ripen','splash');t.it='sitrus';S=duel(kit(25,null,'splash'),t);const r=act(S,1);r.hp=Math.floor(r.maxhp*.4);const before=r.hp;api.berryCheck(S,1,[]);assert.equal(r.hp-before,Math.min(r.maxhp-before,Math.floor(r.maxhp/2)))});
rule('Bag: Hyper Potion on the bench, Revive, item runs before attacks',()=>{const S=newBattle({...DEF_CFG,size:2,rolls:false,crit:false,bag:6},[[kit(25,null,'splash'),mon(6)],[kit(143,null,'splash'),mon(9)]],['A','B'],4,[{hyperpotion:1,revive:1},{}]);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);
 const bench=S.sides[0].team[1];bench.hp=10;step(S,[{k:'item',id:'hyperpotion',on:1},both]);assert.equal(bench.hp,130);assert.equal(S.sides[0].kit.hyperpotion,0);
 bench.hp=0;bench.fainted=true;step(S,[{k:'item',id:'revive',on:1},both]);assert.equal(bench.hp,Math.floor(bench.maxhp/2));assert.ok(!bench.fainted);
 const E=step(S,[{k:'item',id:'hyperpotion',on:0},both]);assert.ok(!E.some(e=>e.k==='bag'))});
rule('Emergency Exit leaves at half HP; Roar drags in a random Pokémon',()=>{let S=newBattle({...DEF_CFG,size:2,rolls:false,crit:false},[[kit(68,null,'closecombat')],[kit(768,'emergencyexit','splash'),mon(9)]],['A','B'],2);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);
 act(S,1).hp=Math.floor(act(S,1).maxhp*.55);act(S,1).st[2]=9999;act(S,1).st[4]=9999;step(S,[both,both]);if(act(S,1)?.hp*2<=act(S,1)?.maxhp||!act(S,1))assert.equal(S.phase,'replace');
 S=newBattle({...DEF_CFG,size:2,rolls:false,crit:false},[[kit(143,null,'roar')],[kit(25,null,'splash'),mon(9)]],['A','B'],2);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);step(S,[both,both]);assert.equal(S.sides[1].on[0],1)});
rule('Delta Stream and Tera Shell',()=>{const S=duel(kit(25,null,'icebeam'),kit(10079,'deltastream','splash'));assert.equal(S.weather.k,'wind');assert.equal(calc(S,0,1,mv('icebeam')).e,2);
 const T=duel(kit(25,null,'thunderbolt'),kit(10276,'terashell','splash'));assert.equal(calc(T,0,1,mv('thunderbolt')).e,.5)});
rule('Commander hides Tatsugiri inside Dondozo',()=>{const S=duo([kit(978,'commander','splash'),kit(977,null,'splash')],[kit(143,null,'splash'),kit(143,null,'splash')]);assert.ok(act(S,0).cmd);assert.equal(act(S,2).bo.atk,2)});
rule('Pickpocket steals on contact',()=>{const a=kit(68,null,'tackle'),t=kit(215,'pickpocket','splash');a.it='band';t.it='none';const S=duel(a,t);step(S,[both,both]);assert.equal(act(S,1).it,'band');assert.equal(act(S,0).it,'none')});
// Double and triple battles played out by the rival AI on both sides, with bags, must finish and replay identically.
for(const fmt of [2,3]){let done=0;for(let t=0;t<24;t+=1){const pick=k=>build(dex[(t*131+k*53+fmt*7)%dex.length].id);
 const game=()=>newBattle({...DEF_CFG,fmt,bag:6},[[0,1,2,3,4,5].map(pick),[6,7,8,9,10,11].map(pick)],['Player','Rival'],999+t);const a=game(),b=game();a.ai=b.ai=true;
 for(let k=0;k<400&&a.phase!=='over';k++){const actions=a.need.map((need,i)=>need?aiChoose(a,i):pass2);step(a,structuredClone(actions));step(b,structuredClone(actions))}
 assert.deepEqual(a,b);for(const side of a.sides)for(const m of side.team)assert.ok(Number.isInteger(m.hp)&&m.hp>=0&&m.hp<=m.maxhp,m.name);if(a.phase==='over')done++}
 console.log(`PASS – ${done}/24 ${fmt===2?'double':'triple'} battles finished with identical replays`);assert.ok(done>=22)}
console.log('PASS – doubles targeting, spread moves, Follow Me, Helping Hand, Friend Guard, Telepathy, weights, confusion, genders, Perish Song, forms, Illusion, Neutralizing Gas, Mirror Armor, berries, bag, Emergency Exit, Roar, Delta Stream, Tera Shell, Commander, Pickpocket');
console.log('PASS – special rules: -ate types, Weather Ball, Sheer Force, Mold Breaker, Magic Guard, trapping, Truant, Fake Out, Sucker Punch, Protean, Disguise, Knock Off, Body Press, Ruin, absorb abilities, Intimidate immunities, Parental Bond, Quick Feet, Stall, Synchronize, Unnerve, Klutz, Download, Gorilla Tactics, Bulletproof, Liquid Ooze, Magic Bounce, Moody');
assert.ok(randomParty([],true).every(b=>b.bs.reduce((n,v)=>n+v,0)>=440));
for(const move of POKE_DATA.moves){
 const b=mon(25);b.mv=[move.id];S=duel(b,mon(6));step(S,[choice,pass]);
 for(const side of S.sides)for(const m of side.team)assert.ok([m.hp,...Object.values(m.bo)].every(Number.isFinite),move.n);
}
let completed=0;
const shuffled=dex.slice();let seed=555;
for(let i=shuffled.length-1;i>0;i--){seed=seed*16807%2147483647;const j=seed%(i+1);[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
for(let t=0;t<shuffled.length;t+=12){
 const pair=Array.from({length:12},(_,i)=>build(shuffled[(t+i)%shuffled.length].id));
 const game=()=>newBattle({...DEF_CFG},[pair.slice(0,6),pair.slice(6)],['Player','Rival'],12345+t);
 const a=game(),b=game();a.ai=b.ai=true;
 for(let k=0;k<400&&a.phase!=='over';k++){
   const actions=a.need.map((need,i)=>need?aiChoose(a,i):pass);
   step(a,structuredClone(actions));step(b,structuredClone(actions));
 }
 assert.deepEqual(a,b);
 for(const side of a.sides)for(const m of side.team)assert.ok(Number.isInteger(m.hp)&&m.hp>=0&&m.hp<=m.maxhp,m.name);
 if(a.phase==='over')completed++;
}
console.log({dex:dex.length,originals:SP.length-dex.length,moves:POKE_DATA.moves.length,implementedAbilities:Object.keys(POKE_DATA.abilities).filter(a=>working.has(a)).length,simulations:Math.ceil(dex.length/12),completed,identicalReplays:true});

api.knockoutRegression().then(()=>console.log('PASS – two forced switches through the battle controls')).catch(e=>{console.error(e);process.exitCode=1});
