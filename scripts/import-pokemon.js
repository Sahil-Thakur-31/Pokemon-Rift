// Build an offline pack from the user's pokemon-data export. No network or npm dependencies.
// Only declarative fields are consumed. Showdown's $ts text is never evaluated.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(process.argv[2] || path.join(require('node:os').homedir(),'Downloads','pokemon-data'));
const read = name => fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,'');
const json = name => JSON.parse(read(name+'.json'));
// The selected CSVs have no multiline fields. Handle quoted commas and escaped quotes.
function csv(file) {
  const lines = read(file+'.csv').trimEnd().split(/\r?\n/), headers = lines.shift().split(',');
  return lines.map(line=>{
    const cells=line.includes('"') ? Array.from((line+',').matchAll(/(?:"((?:[^"]|"")*)"|([^,]*)),/g),m=>m[1]?.replace(/""/g,'"')??m[2]) : line.split(',');
    if(cells.length!==headers.length) throw Error(file+': invalid row '+line.slice(0,50));
    return Object.fromEntries(headers.map((k,i)=>[k,cells[i]]));
  });
}
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g,'');
const types = ['Normal','Fire','Water','Electric','Grass','Ice','Fighting','Poison','Ground','Flying','Psychic','Bug','Rock','Ghost','Dragon','Dark','Steel','Fairy'];
const typeById = Object.fromEntries(csv('types/types').map(x=>[x.id,types.map(norm).indexOf(x.identifier)]));
const chart=types.map(()=>types.map(()=>1));
for (const r of csv('types/type_efficacy')) {
  const a=typeById[r.damage_type_id], b=typeById[r.target_type_id];
  if(a>=0 && b>=0)chart[a][b]=Number(r.damage_factor)/100;
}
const {Moves}=json('battle/moves'), {Pokedex}=json('battle/pokedex');
const {AbilitiesText}=json('translations/showdown/abilities'), {MovesText}=json('translations/showdown/moves');
const {Learnsets}=json('learnsets/showdown'), sets=json('battle/random-battles/gen9/sets');
const abNames=Object.fromEntries(csv('abilities/abilities').map(a=>[norm(a.identifier),a.english_name]));
const itemNames=Object.fromEntries(csv('items/items').map(a=>[a.identifier,a.english_name]));
const items=['leftovers','focus-sash','life-orb','choice-scarf','choice-band','choice-specs','assault-vest','rocky-helmet','lum-berry','sitrus-berry','oran-berry','chesto-berry','figy-berry','liechi-berry','petaya-berry','salac-berry'].map(k=>itemNames[k]);
const moves=[], byNum=new Map(), byKey=new Map();
const stats=b=>b && Object.fromEntries(Object.entries(b).map(([k,v])=>[({accuracy:'acc',evasion:'eva'})[k]||k,v]).filter(([k,v])=>['atk','def','spa','spd','spe','acc','eva'].includes(k)&&Number.isFinite(v)));
const ratio=a=>a[0]/a[1];
const specials={
  protect:{pro:1},detect:{pro:1},recover:{hl:.5},roost:{hl:.5},softboiled:{hl:.5},
  milkdrink:{hl:.5},slackoff:{hl:.5},healorder:{hl:.5},shoreup:{hl:.5},synthesis:{hl:.5},moonlight:{hl:.5},morningsun:{hl:.5},
  sunnyday:{wx:'sun'},raindance:{wx:'rain'},snowscape:{wx:'snow'},sandstorm:{wx:'sand'},
  grassyterrain:{tr:'grassy'},electricterrain:{tr:'electric'},mistyterrain:{tr:'misty'},psychicterrain:{tr:'psychic'},
  reflect:{scr:'reflect'},lightscreen:{scr:'light'},tailwind:{tw:1},trickroom:{room:1},defog:{clr:1},
  toxicspikes:{hz:'tspikes'},stealthrock:{hz:'rocks'},stickyweb:{hz:'web'},spikes:{hz:'spikes'},
  thunder:{sure:'rain',hitsAir:1},hurricane:{sure:'rain',hitsAir:1},blizzard:{sure:'snow'},surf:{hitsWater:1},whirlpool:{hitsWater:1},
  bleakwindstorm:{sure:'rain'},wildboltstorm:{sure:'rain'},sandsearstorm:{sure:'rain'},
  // hitsAir 2: also doubles its power against a Pokémon in the sky.
  gust:{hitsAir:2},twister:{hitsAir:2},skyuppercut:{hitsAir:1},smackdown:{hitsAir:1},thousandarrows:{hitsAir:1},
  fly:{two:'air'},bounce:{two:'air'},dive:{two:'water'},dig:{two:'ground'},phantomforce:{two:'gone'},shadowforce:{two:'gone'},
  earthquake:{quake:1},magnitude:{quake:1},bulldoze:{soft:1},transform:{copy:1},splash:{splash:1},hail:{wx:'snow'},
  counter:{counter:'P'},mirrorcoat:{counter:'S'},metalburst:{counter:'any'},comeuppance:{counter:'any'},nightshade:{fixed:'level'},seismictoss:{fixed:'level'},
  sonicboom:{fixed:20},lowkick:{wt:'t'},grassknot:{wt:'t'},heavyslam:{wt:'r'},heatcrash:{wt:'r'},attract:{att:1},disable:{dis:1},perishsong:{perish:1},
  kingsshield:{pro:1,ks:1},helpinghand:{help:1},followme:{follow:1},ragepowder:{follow:1},aurawheel:{aw:1},dragonrage:{fixed:40},superfang:{fixed:'half'},naturesmadness:{fixed:'half'},ruination:{fixed:'half'}
};
// Left out on purpose: Struggle is built into the engine, and Sky Drop was removed from the official games after Generation 7.
const OMIT=new Set(['struggle','skydrop']);
// Moves that do nothing, or hurt the user, unless something else is set up first. They never go into a default move set.
const CONDITIONAL=new Set(['dreameater','snore','lastresort','belch','focuspunch','synchronoise','steelroller','shelltrap','futuresight','doomdesire','spitup','fling','naturalgift','present','endeavor','finalgambit','hyperspacefury','darkvoid','bide','beatup','stuffcheeks','upperhand','counter','mirrorcoat','metalburst','comeuppance','guillotine','horndrill','fissure','sheercold','frustration','return','uproar','rollout','iceball','smellingsalts','wakeupslap']);
const SPECIAL=new Set();
const csvMoves=new Map(csv('moves/moves').map(r=>[+r.id,r]));
for(const [key,m] of Object.entries(Moves).sort((a,b)=>a[1].num-b[1].num)){
  const r=csvMoves.get(m.num);
  if(!r||m.isZ||m.isMax||m.isNonstandard==='CAP'||m.num<=0||OMIT.has(key)||types.indexOf(m.type)<0||byNum.has(m.num))continue;
  if(m.num===237 && key!=='hiddenpower')continue;
  const e={...specials[key]}, c={Physical:'P',Special:'S',Status:'X'}[m.category];
  if(c==='X'){
    if(m.status)e.st=[m.status,100];
    if(m.boosts&&['self','normal','allAdjacentFoes','allAdjacent','any'].includes(m.target))e[m.target==='self'?'sb':'tb']=stats(m.boosts);
    if(m.heal&&m.target==='self')e.hl=ratio(m.heal);
    if(m.volatileStatus==='confusion')e.cf=100;
    if(m.forceSwitch)e.drag=1;
    if(['adjacentAlly'].includes(m.target)&&m.boosts)e.tb=stats(m.boosts);
    if(m.selfSwitch)e.piv=1;
    if(m.flags.charge)e.two='charge';
  }else{
    // vp: the power or damage depends on the situation, so there is no fixed number to show.
    if(!m.basePower&&!e.fixed)e.vp=1;
    if(m.flags.charge&&!e.two)e.two='charge';
    if(m.flags.recharge)e.rest=1;
    if(m.selfdestruct==='always')e.explode=1;
    if(m.critRatio>1)e.hc=1;
    if(m.selfSwitch===true)e.piv=1;
    if(m.drain)e.dr=ratio(m.drain);
    if(m.recoil)e.rc=ratio(m.recoil);
    if(m.multihit)e.multi=m.multihit;
    if(m.self?.boosts){e.sb=stats(m.self.boosts);if(m.self.chance)e.sc=m.self.chance}
    if(m.selfBoost?.boosts)e.sb=stats(m.selfBoost.boosts);
    if(m.willCrit)e.wc=1;
    if(m.ohko)e.ohko=1;
    if(m.ignoreDefensive)e.ig=1;
    if(m.ignoreAbility)e.ia=1;
    if(m.hasCrashDamage)e.crash=1;
    if(m.multiaccuracy)e.ma=1;
    if(m.mindBlownRecoil||m.chloroblastRecoil)e.half=1;
    if(m.thawsTarget)e.th=1;
    if(m.flags.cantusetwice)e.once=1;
    const sec=m.secondary;
    if(sec?.status)e.st=[sec.status,sec.chance??100];
    if(sec?.volatileStatus==='flinch')e.fl=sec.chance;
    if(sec?.volatileStatus==='confusion')e.cf=sec.chance??100;
    if(m.forceSwitch)e.drag=1;
    if(sec?.boosts){e.tb=stats(sec.boosts);e.tc=sec.chance??100}
    if(sec?.self?.boosts){e.sb=stats(sec.self.boosts);e.sc=sec.chance??100}
    // A few moves have two separate added effects (Fire Fang: burn and flinch).
    for(const x of m.secondaries||[]){if(x.status)e.st=[x.status,x.chance??100];if(x.volatileStatus==='flinch')e.fl=x.chance;if(x.boosts){e.tb=stats(x.boosts);e.tc=x.chance??100}}
  }
  // Status moves that only special rules can describe. Default move sets prefer a simpler status move.
  if(c==='X'&&!Object.keys(e).length)SPECIAL.add(key);
  for(const flag of ['powder','sound','slicing','punch','bite','dance','wind','bullet','pulse'])if(m.flags[flag])e[flag]=1;
  // np: goes through Protect, bp: breaks it. bs: goes past a substitute. rf: Magic Bounce sends it back. sn: can be snatched.
  if(!m.flags.protect&&!['self','allySide','foeSide','all','allyTeam','allies'].includes(m.target))e.np=1;
  if(m.breaksProtect)e.bp=1;
  if(m.flags.bypasssub&&!m.flags.sound)e.bs=1;
  if(m.flags.reflectable)e.rf=1;
  if(m.flags.snatch)e.sn=1;
  if(m.flags.heal)e.hf=1;
  if(m.flags.gravity)e.gv=1;
  if(m.flags.defrost)e.df=1;
  if(m.flags.minimize)e.mz=1;
  // no: which moves may not call or repeat this one (s Sleep Talk, a Assist, c Copycat, m Mimic, f Me First, e Encore, i Instruct, t Metronome, r Mirror Move, k Sketch).
  const no=[['s','nosleeptalk'],['a','noassist'],['c','failcopycat'],['m','failmimic'],['f','failmefirst'],['e','failencore'],['i','failinstruct'],['k','nosketch']].filter(([,x])=>m.flags[x]).map(x=>x[0]).join('')+(m.flags.metronome?'':'t')+(m.flags.mirror?'':'r');
  if(no)e.no=no;
  const move={num:m.num,key,n:m.name,t:types.indexOf(m.type),c,p:m.basePower,a:m.accuracy===true?0:m.accuracy,pp:m.pp,pr:m.priority,ct:+!!m.flags.contact,e};
  // Who a move aims at, for double and triple battles. Normal single-target moves leave it out.
  const tg={allAdjacentFoes:'F',allAdjacent:'A',self:'S',allySide:'S',allyTeam:'S',allies:'S',adjacentAllyOrSelf:'P',adjacentAlly:'Y',all:'L',foeSide:'L',any:'N',randomNormal:'R'}[m.target];
  if(tg)move.tg=tg;
  // d: the official one-line description.
  const text=MovesText[key]?.shortDesc;if(text&&!/^No (additional|competitive)/.test(text))move.d=text;
  if(!c||!Number.isFinite(move.pp)||!Number.isFinite(move.a)||!Number.isFinite(move.p))throw Error(key);
  moves.push(move);byNum.set(m.num,move);byKey.set(key,move);
}
const pools=new Map();
for(const line of read('learnsets/pokemon_moves.csv').split(/\r?\n/).slice(1)){
  if(!line)continue;
  const cells=line.split(',',6), id=+cells[0], move=byNum.get(+cells[4]);
  if(!move)continue;
  if(!pools.has(id))pools.set(id,new Set());
  pools.get(id).add(move.num);
}
const defaults=csv('pokemon/pokedex'), variants=csv('pokemon/alternate-varieties');
const rows=defaults.concat(variants.sort((a,b)=>a.pokemon_id-b.pokemon_id));
const bases=new Map(defaults.map(r=>[r.species_id,r]));
const abilities={}, art={}, species=[];
// Pictures are written to public/art/ (e.g. 6.png, 6b.png for the back view) so the game
// downloads only the ones it shows. pokemon.js lists the file names.
const artDir=path.resolve(__dirname,'../public/art');
fs.rmSync(artDir,{recursive:true,force:true});fs.mkdirSync(artDir,{recursive:true});
function image(file,name){
  const buf=fs.readFileSync(path.join(root,file));
  const kind=buf.toString('ascii',1,4)==='PNG'?'png':buf.toString('ascii',8,12)==='WEBP'?'webp':buf.toString('ascii',0,3)==='GIF'?'gif':null;
  if(!kind)throw Error('Unexpected image '+file);
  fs.writeFileSync(path.join(artDir,name+'.'+kind),buf);
  return name+'.'+kind;
}
const preferred={202:['counter','mirrorcoat','charm','amnesia'],6:['flamethrower','airslash','dragonpulse','roost'],254:['leafblade','earthquake','xscissor','swordsdance'],260:['earthquake','waterfall','icepunch','stealthrock'],25:['thunderbolt','quickattack','irontail','voltswitch'],700:['moonblast','hypervoice','shadowball','calmmind'],448:['aurasphere','flashcannon','darkpulse','nastyplot']};
for(const r of rows){
  const pid=+r.pokemon_id,dex=+r.species_id,key=r.showdown_id||norm(r.identifier),base=bases.get(r.species_id);
  const n=base===r?r.species_name:((Pokedex[key]?.name!==r.species_name && Pokedex[key]?.name)||r.identifier.split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join(' '));
  const ty=[r.type_1,r.type_2].filter(Boolean).map(t=>types.map(norm).indexOf(t));
  const bs=[r.hp,r.attack,r.defense,r.special_attack,r.special_defense,r.speed].map(Number);
  // Alternate forms take their abilities and gender from the simulator when it lists them (Cosplay Pikachu, Totems, Zen Mode, Meowstic-F…).
  const sim=base!==r?Pokedex[key]:null,simAbs=sim?.abilities&&Object.entries(sim.abilities).filter(([k])=>k!=='S').map(([k,v])=>[k,norm(v)]);
  const abs=simAbs?.length?simAbs.map(x=>x[1]):[r.ability_1,r.ability_2,r.hidden_ability].filter(Boolean).map(norm);
  const hidden=simAbs?.length?(simAbs.find(x=>x[0]==='H')?.[1]||''):r.hidden_ability?norm(r.hidden_ability):'';
  for(const a of abs)abilities[a]=[abNames[a]||AbilitiesText[a]?.name||a,AbilitiesText[a]?.shortDesc||''];
  const pool=new Set(pools.get(pid));
  for(const name of Object.keys(Learnsets[key]?.learnset||{}))if(byKey.has(name))pool.add(byKey.get(name).num);
  if(!pool.size&&base!==r)for(const id of pools.get(+base.pokemon_id)||[])pool.add(id);
  if(dex===235)for(const m of moves)if(!Moves[m.key].flags.nosketch)pool.add(m.num);
  if(!pool.size||!abs.length||ty.some(t=>t<0)||bs.some(v=>!v))throw Error('Missing data for '+r.identifier);
  const phys=bs[1]>bs[3], preferredSet=sets[key]?.sets?.[0], fav=preferred[pid]||preferredSet?.movepool.map(norm)||[];
  const list=Array.from(pool,id=>byNum.get(id)), chosen=[];
  function pick(m){if(m&&pool.has(m.num)&&!chosen.includes(m)&&chosen.length<4)chosen.push(m)}
  if(preferred[pid])fav.forEach(k=>pick(byKey.get(k)));
  const score=m=>m.c==='X'?(fav.includes(m.key)?SPECIAL.has(m.key)?55:65:0):Math.min(110,m.p)*(m.a||100)/100*(m.c===(phys?'P':'S')?1:.73)+(fav.includes(m.key)?30:0)+(m.pr>0?10:0)-(m.e.two||m.e.rest||m.e.once?42:0)-(m.e.explode||CONDITIONAL.has(m.key)||m.e.ohko?150:0);
  list.sort((a,b)=>score(b)-score(a)||a.num-b.num);
  for(const t of ty)pick(list.find(m=>m.t===t&&m.c!=='X'&&score(m)>0));
  for(const m of list)if(m.c!=='X'&&!chosen.some(x=>x.t===m.t)&&score(m)>0&&chosen.length<3)pick(m);
  pick(list.find(m=>m.c==='X'&&fav.includes(m.key)));
  list.forEach(pick);
  const front=r.sprite_path, back=front.replace(/front\.png$/,'back.png');
  art[pid]=[image(front,String(pid))];
  if(back!==front&&fs.existsSync(path.join(root,back)))art[pid].push(image(back,pid+'b'));
  // w: weight in hectograms (0.1 kg). gr: female share in eighths, -1 for genderless.
  const w=Math.round(+(r.weight_kg||base.weight_kg)*10)||1,own=Pokedex[key],gr=own?.gender?{M:0,F:8,N:-1}[own.gender]:sim?.genderRatio?Math.round(sim.genderRatio.F*8):+(base.gender_rate??4);
  species.push({pid,dex,n,ty,bs,abs,hidden,gen:+r.generation_id,alt:base!==r,w,gr,
    moves:chosen.map(m=>m.num),learn:list.sort((a,b)=>a.n.localeCompare(b.n,'en')).map(m=>m.num)});
}
const data={types,chart,moves,abilities,items,species};
data.version=crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,10);
data.art=art;
const output=path.resolve(__dirname,'../public/pokemon.js');
fs.writeFileSync(output,'const POKE_DATA = '+JSON.stringify(data).replace(/</g,'\\u003c')+';\n');
console.log({species:defaults.length,variants:variants.length,abilities:Object.keys(abilities).length,moves:moves.length,backs:Object.values(art).filter(a=>a[1]).length,bytes:fs.statSync(output).size,version:data.version});
console.log('Short sets:',species.filter(s=>s.moves.length<4).map(s=>s.n+': '+s.moves.map(i=>byNum.get(i).n).join('/')).join(', '));
