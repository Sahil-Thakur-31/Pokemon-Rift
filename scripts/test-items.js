// Checks the held items added with the Pokédex extras, one rule at a time. Run with: npm run items:test
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..','public',name),'utf8');
const G=new Function('document','localStorage',['pokemon.js','pokedex.js','js/data.js','js/engine.js','js/moves.js'].map(read).join('\n')+
 '\nreturn {SP,MV,IT,ITEM_GROUPS,itemName,dexIndex,build,newBattle,step,act,calc,DEF_CFG,canEvolve}')({},{getItem:()=>null,setItem(){}});
const {SP,MV,IT,ITEM_GROUPS,itemName,dexIndex,build,newBattle,step,act,calc,DEF_CFG,canEvolve}=G;
const mon=n=>build(dexIndex.get(n)),mv=k=>{const m=MV.find(m=>m.key===k);assert.ok(m,'no move '+k);return m};
const kit=(id,ab,moves,it='none')=>{const b=mon(id);if(ab)b.ab='pk_'+ab;b.mv=[].concat(moves).map(k=>mv(k).id);b.it=it;return b};
const CFG={...DEF_CFG,rotate:false,rolls:false,crit:false,bag:0,swRule:'off'};
const start=(A,B,seed=7)=>{const S=newBattle({...CFG,size:6,fmt:1},[A,B],['A','B'],seed);step(S,[{k:'switch',to:0},{k:'switch',to:0}]);return S};
const m0={k:'move',i:0},m1={k:'move',i:1},sw=to=>({k:'switch',to});
const tx=E=>E.filter(e=>e.k==='msg').map(e=>e.s).join(' | ');
const lost=(S,p)=>act(S,p).maxhp-act(S,p).hp;
const dmg=(it,move,atk=6,def=143,defIt='none')=>{const S=start([kit(atk,null,move,it)],[kit(def,'thickfat','splash',defIt)]);return calc(S,0,1,mv(move),{roll:100}).dmg};
const bad=[];let n=0;const rule=(name,fn)=>{n++;try{fn()}catch(e){bad.push(name);console.log('FAIL – '+name+': '+e.message.replace(/\s+/g,' ').slice(0,240))}};

rule('every item has a name, a description, a group and a picture',()=>{const grouped=ITEM_GROUPS.flatMap(g=>g[1]);
 for(const k of Object.keys(IT)){if(k==='none')continue;assert.ok(itemName({},k)&&IT[k][1],k);assert.ok(grouped.includes(k),'not grouped: '+k);assert.ok(fs.existsSync(path.join(__dirname,'../public/art/items',k+'.png')),'no picture: '+k)}
 assert.equal(new Set(grouped).size,grouped.length,'listed twice')});
rule('type boosters power up their own type by 1.2×',()=>{const a=dmg('none','flamethrower'),b=dmg('charcoal','flamethrower'),c=dmg('mysticwater','flamethrower');assert.ok(b/a>1.15&&b/a<1.25,b/a);assert.equal(c,a)});
rule('Expert Belt boosts only super-effective hits',()=>{assert.ok(dmg('belt','thunderbolt',25,130)>dmg('none','thunderbolt',25,130));assert.equal(dmg('belt','thunderbolt',25,143),dmg('none','thunderbolt',25,143))});
rule('Muscle Band boosts physical moves, Wise Glasses special ones',()=>{assert.ok(dmg('muscle','dragonclaw')>dmg('none','dragonclaw'));assert.equal(dmg('muscle','flamethrower'),dmg('none','flamethrower'));assert.ok(dmg('glasses','flamethrower')>dmg('none','flamethrower'))});
rule('a resist berry halves one super-effective hit, then is gone',()=>{const S=start([kit(25,null,'thunderbolt')],[kit(130,'intimidate','splash','wacan')]);
 const half=calc(S,0,1,mv('thunderbolt'),{roll:100}).dmg;act(S,1).it='none';const fullHit=calc(S,0,1,mv('thunderbolt'),{roll:100}).dmg;act(S,1).it='wacan';
 assert.ok(Math.abs(half*2-fullHit)<=2,half+' vs '+fullHit);const E=step(S,[m0,m0]);assert.match(tx(E),/ate its Wacan Berry/);assert.equal(act(S,1).it,'none')});
rule('a resist berry ignores hits that are not super effective',()=>{assert.equal(dmg('none','flamethrower',6,143,'occa'),dmg('none','flamethrower',6,143,'none'))});
rule('Eviolite: ×1.5 defenses only for Pokémon that can still evolve',()=>{assert.ok(canEvolve(mon(1)));assert.ok(!canEvolve(mon(3)));
 assert.ok(dmg('none','dragonclaw',6,1,'evio')<dmg('none','dragonclaw',6,1));assert.equal(dmg('none','dragonclaw',6,3,'evio'),dmg('none','dragonclaw',6,3))});
rule('Air Balloon: immune to Ground moves, and pops when hit',()=>{let S=start([kit(51,null,['earthquake','tackle'])],[kit(143,'thickfat','splash','balloon')]);
 let E=step(S,[m0,m0]);assert.equal(lost(S,1),0);S=start([kit(51,null,['earthquake','tackle'])],[kit(143,'thickfat','splash','balloon')]);
 assert.match(tx(step(S,[m1,m0])),/Air Balloon popped/);assert.equal(act(S,1).it,'none');step(S,[m0,m0]);assert.ok(lost(S,1)>0)});
rule('Heavy-Duty Boots keep Stealth Rock off',()=>{const S=start([kit(76,null,'stealthrock'),kit(6,null,'splash','boots')],[kit(143,'thickfat',['splash','roar'])]);step(S,[m0,m1]);
 const mine=S.sides[0].team[1];assert.equal(mine.hp,mine.maxhp)});
rule('Black Sludge heals Poison types and hurts the rest',()=>{let S=start([kit(89,null,'splash','sludge')],[kit(143,'thickfat','tackle')]);step(S,[m0,m0]);const a=act(S,0);assert.ok(a.maxhp-a.hp<a.maxhp*.2);
 S=start([kit(143,null,'splash','sludge')],[kit(143,'thickfat','splash')]);const E=step(S,[m0,m0]);assert.match(tx(E),/hurt by its Black Sludge/);assert.equal(lost(S,0),Math.floor(act(S,0).maxhp/8))});
rule('Toxic Orb and Flame Orb give their status at the end of the turn',()=>{let S=start([kit(143,'thickfat','splash','toxicorb')],[kit(143,'thickfat','splash')]);step(S,[m0,m0]);assert.equal(act(S,0).status,'tox');
 S=start([kit(143,null,'splash','flameorb')],[kit(143,'thickfat','splash')]);step(S,[m0,m0]);assert.equal(act(S,0).status,'brn');
 S=start([kit(6,null,'splash','flameorb')],[kit(143,'thickfat','splash')]);step(S,[m0,m0]);assert.equal(act(S,0).status,null,'Fire types cannot be burned')});
rule('Weakness Policy: +2 Attack and Sp. Atk after a super-effective hit',()=>{const S=start([kit(25,null,'thunderbolt')],[kit(130,'intimidate','splash','policy')]);bulkUp(S,1);
 assert.match(tx(step(S,[m0,m0])),/Weakness Policy/);assert.equal(act(S,1).bo.atk,2);assert.equal(act(S,1).bo.spa,2);assert.equal(act(S,1).it,'none')});
rule('Shell Bell heals 1/8 of the damage dealt',()=>{const S=start([kit(143,null,['bellydrum','bodyslam'],'bell')],[kit(143,'thickfat','splash')]);act(S,1).maxhp=act(S,1).hp=9000;
 step(S,[m0,m0]);const before=act(S,0).hp;step(S,[m1,m0]);assert.ok(act(S,0).hp>before)});
rule('Light Clay makes Reflect last 8 turns',()=>{const S=start([kit(65,null,['reflect','splash'],'clay')],[kit(143,'thickfat','splash')]);step(S,[m0,m0]);assert.equal(S.sides[0].scr.reflect,7)});
rule('Damp Rock makes Rain Dance last 8 turns',()=>{const S=start([kit(131,null,['raindance','splash'],'damprock')],[kit(143,'thickfat','splash')]);step(S,[m0,m0]);assert.equal(S.weather.left,7)});
rule('Quick Claw sometimes moves first',()=>{let first=0;for(let s=1;s<=60;s++){const S=start([kit(143,null,'tackle','claw')],[kit(101,null,'tackle')],s*977);const E=step(S,[m0,m0]);if(/Quick Claw/.test(tx(E)))first++}assert.ok(first>3&&first<25,first)});
rule('Scope Lens raises the critical-hit chance',()=>{let a=0,b=0;for(let s=1;s<=200;s++){for(const[it,f]of[['none',()=>a++],['scope',()=>b++]]){const S=newBattle({...CFG,crit:true,size:1,fmt:1},[[kit(143,null,'tackle',it)],[kit(143,'thickfat','splash')]],['A','B'],s);
 step(S,[sw(0),sw(0)]);if(step(S,[m0,m0]).some(e=>e.k==='hit'&&e.crit))f()}}assert.ok(b>a*1.8,a+' vs '+b)});
rule('White Herb undoes a stat drop, once',()=>{const S=start([kit(143,null,'splash','whiteherb')],[kit(143,'thickfat','growl')]);const E=step(S,[m0,m0]);assert.match(tx(E),/White Herb/);assert.equal(act(S,0).bo.atk,0);assert.equal(act(S,0).it,'none')});
function bulkUp(S,p){const m=act(S,p);m.maxhp=m.hp=9000}
console.log(bad.length?`FAIL – ${bad.length} of ${n} item rules`:`PASS – ${n} held-item rules`);process.exit(bad.length?1:0);
