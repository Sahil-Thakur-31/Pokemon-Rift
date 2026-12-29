// Pokémon Rift: Pokémon data tables, fields, natures and the default team.
// Loaded as a classic script; the files share one global scope, in the order index.html lists them.
// ===================== DATA =====================
const TY=POKE_DATA.types;
const TC=['#9a9680','#f0612c','#3d8af7','#f5c518','#3fbf4f','#6fd3e0','#c4372d','#a347b5','#c99a4a','#8fa8f0','#f04f86','#98b52a','#b09b56','#6b55a0','#6a3cf0','#4f3f38','#8c9cb0','#f08ed6'];
const CH=POKE_DATA.chart;
// Database effectiveness factors use the same type order as the arena. A type below 0 means no type.
const eff=(at,types)=>types.reduce((m,t)=>at<0||t<0?m:m*CH[at][t],1);
const SN=['HP','Atk','Def','SpA','SpD','Spe'];
const MV=[];
// Every move has the most PP it can have (three PP Ups), as in official link battles. A 1-PP move stays at 1.
const maxPP=id=>{const x=MV[id];return x.pp<=1?x.pp:Math.floor(x.pp*8/5)};
const STRUGGLE={id:-1,key:'struggle',n:'Struggle',t:-1,c:'P',p:50,a:0,pp:1,pr:0,ct:1,e:{rc:.25,no:'sacmfeitrk'},tg:'R'};
const AB={};
const IT={satchel:['Leftovers','Heals 1/16 HP each turn'],charm:['Focus Sash','Survives one knockout hit from full HP'],orb:['Life Orb','Moves hit ×1.3 and cost 1/10 HP per hit'],scarf:['Choice Scarf','Speed ×1.5; locked into one move'],band:['Choice Band','Attack ×1.5; locked into one move'],visor:['Choice Specs','Sp. Atk ×1.5; locked into one move'],vest:['Assault Vest','Sp. Def ×1.5; attacking moves only'],shell:['Rocky Helmet','Contact attackers lose 1/6 HP'],berry:['Lum Berry','Cures a status condition or confusion once'],sitrus:['Sitrus Berry','Restores 1/4 HP once, at half HP or less'],oran:['Oran Berry','Restores 10 HP once, at half HP or less'],chesto:['Chesto Berry','Wakes the holder up once'],figy:['Figy Berry','Restores 1/3 HP once, at 1/4 HP or less'],liechi:['Liechi Berry','Attack +1 once, at 1/4 HP or less'],petaya:['Petaya Berry','Sp. Atk +1 once, at 1/4 HP or less'],salac:['Salac Berry','Speed +1 once, at 1/4 HP or less'],belt:["Expert Belt","Super-effective hits ×1.2"],muscle:["Muscle Band","Physical moves ×1.1"],glasses:["Wise Glasses","Special moves ×1.1"],scope:["Scope Lens","Critical hits are more likely"],widelens:["Wide Lens","Moves are 10% more accurate"],claw:["Quick Claw","20% chance to move first in its priority"],policy:["Weakness Policy","Hit super-effectively: Attack and Sp. Atk +2, once"],bell:["Shell Bell","Heals 1/8 of the damage it deals"],whiteherb:["White Herb","Undoes lowered stats, once"],evio:["Eviolite","Defense and Sp. Def ×1.5 if it can still evolve"],balloon:["Air Balloon","Immune to Ground moves until it is hit"],boots:["Heavy-Duty Boots","No damage or effects from entry hazards"],bright:["Bright Powder","Moves aimed at it are 10% less accurate"],sludge:["Black Sludge","Poison types heal 1/16 HP each turn; others lose 1/8"],toxicorb:["Toxic Orb","Badly poisons the holder at the end of the turn"],flameorb:["Flame Orb","Burns the holder at the end of the turn"],clay:["Light Clay","Reflect, Light Screen and Aurora Veil last 8 turns"],damprock:["Damp Rock","Rain it starts lasts 8 turns"],heatrock:["Heat Rock","Sunshine it starts lasts 8 turns"],smoothrock:["Smooth Rock","Sandstorms it starts last 8 turns"],icyrock:["Icy Rock","Snow it starts lasts 8 turns"],silkscarf:["Silk Scarf","Normal moves ×1.2"],charcoal:["Charcoal","Fire moves ×1.2"],mysticwater:["Mystic Water","Water moves ×1.2"],magnet:["Magnet","Electric moves ×1.2"],miracleseed:["Miracle Seed","Grass moves ×1.2"],nevermeltice:["Never-Melt Ice","Ice moves ×1.2"],blackbelt:["Black Belt","Fighting moves ×1.2"],poisonbarb:["Poison Barb","Poison moves ×1.2"],softsand:["Soft Sand","Ground moves ×1.2"],sharpbeak:["Sharp Beak","Flying moves ×1.2"],twistedspoon:["Twisted Spoon","Psychic moves ×1.2"],silverpowder:["Silver Powder","Bug moves ×1.2"],hardstone:["Hard Stone","Rock moves ×1.2"],spelltag:["Spell Tag","Ghost moves ×1.2"],dragonfang:["Dragon Fang","Dragon moves ×1.2"],blackglasses:["Black Glasses","Dark moves ×1.2"],metalcoat:["Metal Coat","Steel moves ×1.2"],fairyfeather:["Fairy Feather","Fairy moves ×1.2"],chilan:["Chilan Berry","Halves one Normal hit, once"],occa:["Occa Berry","Halves one super-effective Fire hit, once"],passho:["Passho Berry","Halves one super-effective Water hit, once"],wacan:["Wacan Berry","Halves one super-effective Electric hit, once"],rindo:["Rindo Berry","Halves one super-effective Grass hit, once"],yache:["Yache Berry","Halves one super-effective Ice hit, once"],chople:["Chople Berry","Halves one super-effective Fighting hit, once"],kebia:["Kebia Berry","Halves one super-effective Poison hit, once"],shuca:["Shuca Berry","Halves one super-effective Ground hit, once"],coba:["Coba Berry","Halves one super-effective Flying hit, once"],payapa:["Payapa Berry","Halves one super-effective Psychic hit, once"],tanga:["Tanga Berry","Halves one super-effective Bug hit, once"],charti:["Charti Berry","Halves one super-effective Rock hit, once"],kasib:["Kasib Berry","Halves one super-effective Ghost hit, once"],haban:["Haban Berry","Halves one super-effective Dragon hit, once"],colbur:["Colbur Berry","Halves one super-effective Dark hit, once"],babiri:["Babiri Berry","Halves one super-effective Steel hit, once"],roseli:["Roseli Berry","Halves one super-effective Fairy hit, once"],booster:['Booster Energy','Protosynthesis or Quark Drive works without sun or Electric Terrain, once'],dice:['Loaded Dice','Moves that hit 2 to 5 times hit 4 or 5 times'],amulet:['Clear Amulet','Others cannot lower its stats'],cloak:['Covert Cloak','Protects from the added effects of attacks'],goggles:['Safety Goggles','Immune to powder moves and sandstorm damage'],none:['None','No item']};
// How the held items are listed in the team builder.
const ITEM_GROUPS=[['Recovery',['satchel','sludge','bell','sitrus','oran','figy','berry','chesto']],['Power',['orb','band','visor','belt','muscle','glasses','scope','widelens','policy','dice','booster','liechi','petaya']],['Speed',['scarf','claw','salac']],['Defense',['charm','vest','shell','evio','balloon','boots','amulet','cloak','goggles','bright','whiteherb']],['Type boost',["silkscarf","charcoal","mysticwater","magnet","miracleseed","nevermeltice","blackbelt","poisonbarb","softsand","sharpbeak","twistedspoon","silverpowder","hardstone","spelltag","dragonfang","blackglasses","metalcoat","fairyfeather"]],['Resist berries',["chilan","occa","passho","wacan","rindo","yache","chople","kebia","shuca","coba","payapa","tanga","charti","kasib","haban","colbur","babiri","roseli"]],['Status and field',['toxicorb','flameorb','clay','damprock','heatrock','smoothrock','icyrock']]];
const FIELDS=[
{n:'Standard Stadium',w:null,t:null,bg:['#2d6b3a','#1a3d22','#4a6d8a']},{n:'Volcanic Arena',w:'sun',t:null,bg:['#8a2a12','#3a0d06','#ff7a2e']},
{n:'Ocean Battlefield',w:'rain',t:null,bg:['#1c5a8a','#0b2440','#3aa0d8']},{n:'Desert Ruins',w:'sand',t:null,bg:['#b08a4a','#5a4020','#e0c080']},
{n:'Frozen Mountains',w:'snow',t:null,bg:['#9fc8e0','#4a6a8a','#e8f4fa']},{n:'Ancient Forest',w:null,t:'grassy',bg:['#2f6a2a','#123010','#7ac060']},
{n:'Thunder Valley',w:null,t:'electric',bg:['#4a4060','#1a1628','#f5d020']},{n:'Psychic Dimension',w:null,t:'psychic',bg:['#6a2a80','#240a30','#f070c0']},
{n:'Misty Sanctuary',w:null,t:'misty',bg:['#c0a8d0','#6a5a80','#ffe0f4']},{n:'Tropical Storm',w:'rain',t:'electric',bg:['#2a4a6a','#0a1626','#f5d020']},
{n:'Sunlit Jungle',w:'sun',t:'grassy',bg:['#4a8a2a','#1a3a10','#ffc040']},{n:'Frozen Sanctuary',w:'snow',t:'misty',bg:['#b8d8f0','#7a90b0','#ffe0f4']},
{n:'Ancient Ruins',w:'sand',t:'psychic',bg:['#8a6a4a','#3a2a1a','#f070c0']},{n:"Champion's Arena",w:null,t:null,bg:['#2a2a4a','#0a0a18','#f0b429']}];
const WN={sun:'Harsh sunlight',rain:'Rain',sand:'Sandstorm',snow:'Snow',wind:'Strong winds'},TN={grassy:'Grassy Terrain',electric:'Electric Terrain',psychic:'Psychic Terrain',misty:'Misty Terrain'};
// Training presets for physical and special attackers.
const E={sa:[0,0,0,252,4,252],pa:[0,252,0,0,4,252],tk:[252,0,252,0,4,0],ts:[252,0,0,252,4,0],tp:[252,252,0,0,4,0],sd:[252,0,4,0,252,0]};
// The playable roster and moves come exclusively from the Pokémon export.
const SP=[];
const BATTLE_VERSION=POKE_DATA.version+'-12';
// Battles recorded by these versions still play back the same: rpBuild marks them (cfg.v9, cfg.v10, cfg.v11), and the engine keeps to their rules.
const RECORD_OK=v=>[BATTLE_VERSION,POKE_DATA.version+'-11',POKE_DATA.version+'-10',POKE_DATA.version+'-9',POKE_DATA.version+'-8'].includes(v);
const moveIndex=new Map(), dexIndex=new Map();
for(const move of POKE_DATA.moves){
  move.id=MV.length; MV.push(move); moveIndex.set(move.num,move.id);
}
const equivalent={innerfocus:'steadfast',insomnia:'restless',vitalspirit:'restless',pixilate:'prism',thickfat:'thickhide',chlorophyll:'sunchaser',swiftswim:'rainrunner',intimidate:'menace',sturdy:'bulwark',levitate:'hover',static:'chargedcoat',regenerator:'regrowth',toughclaws:'keenedge',adaptability:'adaptive',overcoat:'overcoat'};
const lowHP={blaze:1,torrent:2,overgrow:4,swarm:11};
const entryWeather={drizzle:'rain',drought:'sun',sandstream:'sand',snowwarning:'snow',orichalcumpulse:'sun',desolateland:'sun',primordialsea:'rain'};
const entryTerrain={electricsurge:'electric',grassysurge:'grassy',mistysurge:'misty',psychicsurge:'psychic',hadronengine:'electric'};
const absorbType={eartheater:8,wellbakedbody:1,waterabsorb:2,voltabsorb:3,flashfire:1,lightningrod:3,stormdrain:2,sapsipper:4,motordrive:3,dryskin:2};
// Abilities added in the special-rules pass. Each is handled in engine.js (search for its name).
const extraWorking=['sheerforce','reckless','analytic','stakeout','megalauncher','flareboost','toxicboost','defeatist','slowstart','gorillatactics','steelworker','rockypayload',
 'firemane','dragonize','liquidvoice','neuroforce','fairyaura','darkaura','aurabreak','steelyspirit','supremeoverlord','parentalbond','fluffy','auraguard','tabletsofruin','swordofruin',
 'vesselofruin','beadsofruin','protosynthesis','quarkdrive','orichalcumpulse','hadronengine','protean','libero','colorchange','bulletproof','windrider','windpower','goodasgold',
 'wonderskin','moldbreaker','turboblaze','teravolt','quickfeet','stall','galewings','sandveil','snowcloak','victorystar','illuminate','effectspore','poisontouch','toxicchain',
 'gooey','tanglinghair','aftermath','innardsout','weakarmor','stamina','watercompaction','rattled','angerpoint','steamengine','thermalexchange','berserk','angershell','cottondown',
 'sandspit','seedsower','electromorphosis','toxicdebris','spicyspray','mummy','lingeringaroma','wanderingspirit','liquidooze','synchronize','battlebond','soulheart','serenegrace',
 'stench','download','screencleaner','supersweetsyrup','anticipation','forewarn','frisk','owntempo','oblivious','guarddog','trace','pastelveil','cloudnine','airlock','leafguard',
 'shedskin','earlybird','sweetveil','corrosion','comatose','magicguard','truant','moody','baddreams','magicbounce','damp','shadowtag','arenatrap','magnetpull','unnerve',
 'asoneglastrier','asonespectrier','klutz','disguise','iceface','eelevate','piercingdrill','megasol','specialorder','desolateland','primordialsea','dryskin','lightningrod','stormdrain'];
// Abilities that need a system added in the doubles/forms/berries pass (genders, weights, confusion, forms, held berries, bag).
const moreWorking=['tangledfeet','rivalry','cutecharm','gluttony','stickyhold','cursedbody','harvest','neutralizinggas','lightmetal','pickpocket','suctioncups','heavymetal','forecast','flowergift',
 'multitype','zenmode','illusion','magician','cheekpouch','stancechange','longreach','schooling','wimpout','emergencyexit','rkssystem','shieldsdown','mirrorarmor','ripen','gulpmissile','perishbody',
 'hungerswitch','myceliummight','opportunist','zerotohero','cudchew','terashift','poisonpuppeteer','deltastream','powerconstruct','quickdraw','mimicry','terashell','teraformzero','pickup','dancer','symbiosis','receiver','powerofalchemy'];
// In the official rules these only affect a partner Pokémon, so they work in double and triple battles and do nothing in a single battle.
const allyOnly=new Set(['telepathy','friendguard','plus','minus','healer','battery','powerspot','costar','curiousmedicine','hospitality',
 'commander','flowerveil','aromaveil','stalwart','propellertail']);
// These only matter outside trainer battles (wild encounters, the overworld).
const noBattle=new Set(['runaway','honeygather','ballfetch']);
const notes={multitype:'No Plates exist in this game, so Arceus keeps its own type. ',rkssystem:'No Memories exist in this game, so Silvally keeps its own type. ',teraformzero:'There is no Terastallization here, so it triggers the first time Terapagos-Stellar enters. ',pickup:'Picks up items other Pokémon used up this turn. '};
const working=new Set(['noguard','hustle','scrappy','mindseye','unaware','unseenfist','triage','queenlymajesty','armortail','dazzling','moxie','chillingneigh','grimneigh','beastboost','waterbubble','eartheater','wellbakedbody','purifyingsalt','clearbody','whitesmoke','fullmetalbody','bigpecks','hypercutter','keeneye','defiant','competitive','shielddust','unburden','merciless','normalize',...Object.keys(equivalent),...Object.keys(lowHP),...Object.keys(entryWeather),...Object.keys(entryTerrain),...Object.keys(absorbType),...moreWorking,...allyOnly,
 'hugepower','purepower','technician','pressure','speedboost','steadfast','limber','immunity','waterveil','magmaarmor','wonderguard','imposter','solarpower','guts','sandrush','slushrush','multiscale','shadowshield','furcoat','rockhead','sniper','skilllink','transistor','dragonsmaw','roughskin','ironbarbs','poisonpoint','flamebody','naturalcure','justified','dauntlessshield','intrepidsword','filter','solidrock','prismarmor','contrary','simple','marvelscale','heatproof','icescales','infiltrator','sharpness','strongjaw','tintedlens','poisonheal','hydration','raindish','icebody','sandforce','grasspelt','surgesurfer','battlearmor','shellarmor','superluck','compoundeyes','prankster','ironfist','aerilate','galvanize','refrigerate','punkrock','soundproof',...extraWorking]);
for(const [a,[name,desc]] of Object.entries(POKE_DATA.abilities)){
  AB['pk_'+a]=[name,(notes[a]||'')+(allyOnly.has(a)?'Double and triple battles only · '+desc:noBattle.has(a)?'No effect in trainer battles · '+desc:working.has(a)?desc:'No effect in battle · '+desc)];
}
const itemKeys=['satchel','charm','orb','scarf','band','visor','vest','shell','berry','sitrus','oran','chesto','figy','liechi','petaya','salac'];
// Bag items a trainer can use instead of attacking: [name, description, kind, value].
const BAG={potion:['Potion','Restores 20 HP','hp',20],superpotion:['Super Potion','Restores 60 HP','hp',60],hyperpotion:['Hyper Potion','Restores 120 HP','hp',120],maxpotion:['Max Potion','Fully restores HP','hp',1e9],
 fullrestore:['Full Restore','Fully restores HP and cures status and confusion','restore'],fullheal:['Full Heal','Cures status and confusion','cure','all'],revive:['Revive','Revives a fainted Pokémon with half its HP','revive',.5],maxrevive:['Max Revive','Revives a fainted Pokémon with full HP','revive',1],
 xattack:['X Attack','Attack +2 for the Pokémon on the field','x','atk'],xdefense:['X Defense','Defense +2 for the Pokémon on the field','x','def'],xspatk:['X Sp. Atk','Sp. Atk +2 for the Pokémon on the field','x','spa'],xspdef:['X Sp. Def','Sp. Def +2 for the Pokémon on the field','x','spd'],xspeed:['X Speed','Speed +2 for the Pokémon on the field','x','spe'],
 oranberry:['Oran Berry','Restores 10 HP','hp',10],sitrusberry:['Sitrus Berry','Restores 1/4 of max HP','frac',.25],lumberry:['Lum Berry','Cures status and confusion','cure','all'],cheri:['Cheri Berry','Cures paralysis','cure','par'],chestoberry:['Chesto Berry','Wakes the Pokémon up','cure','slp'],
 pecha:['Pecha Berry','Cures poison','cure','psn,tox'],rawst:['Rawst Berry','Cures a burn','cure','brn'],aspear:['Aspear Berry','Thaws the Pokémon out','cure','frz'],persim:['Persim Berry','Cures confusion','conf']};
const itemName=(b,k=b.it)=>k==='none'?'None':POKE_DATA.items[itemKeys.indexOf(k)]??IT[k]?.[0]??k;
for(const s of POKE_DATA.species){
  const physical=s.bs[1]>s.bs[3],fast=s.bs[5]>=75;
  const ab=s.abs.includes('imposter')?'imposter':s.abs.find(a=>working.has(a))||s.abs[0];
  const id=SP.length;
  SP.push({...s,id,abs:s.abs.map(a=>'pk_'+a),ab:'pk_'+ab,it:fast?'orb':'satchel',
    nat:physical?[fast?5:1,3]:[fast?5:3,1],ev:physical?(fast?E.pa:E.tp):(fast?E.sa:E.ts),
    mv:s.moves.map(x=>moveIndex.get(x)),learn:s.learn.map(x=>moveIndex.get(x))});
  dexIndex.set(s.pid,id);
}
const dex=SP.slice().sort((a,b)=>a.dex-b.dex||a.pid-b.pid);
const dexLabel=s=>'#'+String(s.dex).padStart(4,'0')+' · '+s.n;
// Each new guest gets a fresh copy. Stored accounts keep their own builds.
const NATURES={"Adamant":[1,3],"Bashful":[1,1],"Bold":[2,1],"Brave":[1,5],"Calm":[4,1],"Careful":[4,3],"Docile":[2,2],"Gentle":[4,2],"Hardy":[3,3],"Hasty":[5,2],"Impish":[2,3],"Jolly":[5,3],"Lax":[2,4],"Lonely":[1,2],"Mild":[3,2],"Modest":[3,1],"Naive":[5,4],"Naughty":[1,4],"Quiet":[3,5],"Quirky":[4,4],"Rash":[3,4],"Relaxed":[2,5],"Sassy":[4,5],"Serious":[5,5],"Timid":[5,1]};
const natureName=b=>Object.keys(NATURES).find(n=>NATURES[n][0]===b.nat[0]&&NATURES[n][1]===b.nat[1]);
const guestLineup=[
 {pid:6,role:'Special Attacker / Mixed Coverage',ability:'blaze',nature:'Mild',ev:[0,0,0,252,6,252],moves:[53,19,406,89]},
 {pid:254,role:'Fast Physical Attacker',ability:'overgrow',nature:'Jolly',ev:[6,252,0,0,0,252],moves:[348,89,337,157]},
 {pid:260,role:'Bulky All-Rounder',ability:'torrent',nature:'Relaxed',ev:[252,6,252,0,0,0],moves:[291,89,8,398]},
 {pid:466,role:'Mixed Punch Attacker',ability:'vitalspirit',nature:'Adamant',ev:[0,252,6,0,0,252],moves:[9,8,7,89]},
 {pid:700,role:'Special Tank / Fairy Cannon',ability:'pixilate',nature:'Modest',ev:[252,0,0,252,6,0],moves:[304,577,247,595]},
 {pid:448,role:'Special Sweeper',ability:'innerfocus',nature:'Timid',ev:[0,0,0,252,6,252],moves:[396,94,406,430]}
];
function guestBuild(set){
 const b=build(dexIndex.get(set.pid));
 return {...b,it:'satchel',ab:'pk_'+set.ability,nat:[...NATURES[set.nature]],ev:[...set.ev],mv:set.moves.map(n=>moveIndex.get(n))};
}
function pokeTeam(){return guestLineup.map(guestBuild)}
function presetFor(b){return guestLineup.find(s=>s.pid===SP[b.sp].pid)}
function roleOf(b){
 const set=presetFor(b);
 if(!set)return '';
 const base=guestBuild(set);
 return ['ab','it','nat','ev','mv','ty','bs'].every(k=>JSON.stringify(b[k])===JSON.stringify(base[k]))?set.role:'';
}
// The team editor's Pokémon picker: search, a type, a generation, and the groups and forms switches (they start from the battle rules).
let PK=null;
function showDex(){
  const normalize=v=>v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
  PK={t:PK?.t??-1,g:PK?.g??0,off:[...cfg.ban]};
  const chip=(attr,v,on,label,style='')=>`<button type="button" ${attr}="${v}" class="${on?'on':''}" aria-pressed="${on}" ${style}>${label}</button>`;
  modal(`<div class="sectionHead sheetHead"><h2>Pick a Pokémon <small>for slot ${sel+1}</small></h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
    <input type="search" id="dexq" aria-label="Search Pokémon" placeholder="Name or National Dex number" autocomplete="off">
    <div class="pkFilt"><div class="pkRow" id="pkTypes" role="group" aria-label="Type"></div><div class="pkRow" id="pkGens" role="group" aria-label="Generation"></div>
    <details class="pkGroups" id="pkGroups"><summary><span>Groups and forms</span><b id="pkGN"></b></summary><div id="pkGBody"></div></details></div>
    <div class="row dexnav"><span id="dexcount" class="sm mute" aria-live="polite"></span><button id="dprev" aria-label="Previous page">‹</button><button id="dnext" aria-label="Next page">›</button></div>
    <div id="dexlist"></div>`);
  let page=0;
  // Redrawing keeps each chip row where it was scrolled, and brings the chosen chip into view.
  const keep=(id,html)=>{const r=$(id),x=r.scrollLeft;r.innerHTML=html;r.scrollLeft=x;const on=r.querySelector('.on');if(on&&(on.offsetLeft<r.scrollLeft||on.offsetLeft+on.offsetWidth>r.scrollLeft+r.clientWidth))r.scrollLeft=on.offsetLeft-(r.clientWidth-on.offsetWidth)/2};
  const filters=()=>{
    keep('#pkTypes',chip('data-pkt',-1,PK.t<0,'All types')+TY.map((t,i)=>chip('data-pkt',i,PK.t===i,t,`style="--type:${TC[i]}" data-info="y:${i}"`)).join(''));
    keep('#pkGens',chip('data-pkg',0,!PK.g,'All gens')+[1,2,3,4,5,6,7,8,9].map(g=>chip('data-pkg',g,PK.g===g,'Gen '+g)).join(''));
    $('#pkGBody').innerHTML=groupSwitches(PK.off,'data-pkh',true)+`<div class="allowFoot"><span></span><span class="row"><button type="button" data-pkhall="1" ${PK.off.length?'':'disabled'}>All</button><button type="button" data-pkhall="0">None</button></span></div>`;
    $('#pkGN').textContent=PK.off.length?PK.off.length+' off':'All'};
  function refresh(){
    const q=normalize($('#dexq').value);
    const matches=dex.filter(s=>(!q||(/^\d+$/.test(q)?s.dex===+q:normalize(s.n).includes(q)))&&(PK.t<0||s.ty.includes(PK.t))&&(!PK.g||s.gen===PK.g)&&spAllowed(s,PK.off));
    const from=page*18,end=Math.min(from+18,matches.length);
    $('#dexcount').textContent=matches.length?(from+1)+'–'+end+' of '+matches.length.toLocaleString('en'):'No matches';
    $('#dprev').disabled=!page;$('#dnext').disabled=end>=matches.length;
    const list=$('#dexlist');
    list.innerHTML=matches.slice(from,end).map(s=>`<button data-pick="${s.id}" style="--type:${TC[s.ty[0]]}">${sprite({sp:s.id},false)}<span><small class="mute">#${String(s.dex).padStart(4,'0')} · Gen ${s.gen}</small><b>${esc(s.n)}</b><span class="chips">${s.ty.map(tchip).join('')}</span></span></button>`).join('')||'<p>Try a different name, number or filter.</p>';
    list.scrollTop=0;
  }
  $('#dexq').oninput=()=>{page=0;refresh()};
  $('#modalc').querySelector('.pkFilt').onclick=e=>{const b=e.target.closest('[data-pkt],[data-pkg],[data-pkh],[data-pkhall]');if(!b)return;const d=b.dataset;
    if(d.pkt!=null)PK.t=+d.pkt===PK.t?-1:+d.pkt;else if(d.pkg!=null)PK.g=+d.pkg===PK.g?0:+d.pkg;else if(d.pkh)PK.off=toggleOff(PK.off,d.pkh);else PK.off=d.pkhall==='1'?[]:groupList(1).map(g=>g[0]);
    page=0;filters();refresh()};
  $('#dprev').onclick=()=>{page--;refresh()};$('#dnext').onclick=()=>{page++;refresh()};
  $('#dexlist').onclick=e=>{const button=e.target.closest('[data-pick]');if(!button)return;rememberTeam();team[sel]=build(+button.dataset.pick);closeModal();commitTeam()};
  $('#modalc').onkeydown=e=>{if(e.key==='Escape')closeModal()};
  filters();refresh();searchFocus('#dexq');
}

const build=id=>{const s=SP[id];return{sp:id,g:s.gr<0?'N':s.gr>=8?'F':'M',nick:s.n,ty:[...s.ty],bs:[...s.bs],ab:s.ab,it:s.it,nat:[...s.nat],ev:[...s.ev],iv:[31,31,31,31,31,31],mv:[...s.mv]}};
const DEF_TEAM=pokeTeam;
// ---------- special groups and kinds of form (battle rules and filters) ----------
// Legendary and Mythical come from the species table (is_legendary, is_mythical): scripts/import-categories.js rewrites the next line.
const SP_LEGEND=new Set([144,145,146,150,243,244,245,249,250,377,378,379,380,381,382,383,384,480,481,482,483,484,485,486,487,488,638,639,640,641,642,643,644,645,646,716,717,718,772,773,785,786,787,788,789,790,791,792,800,888,889,890,891,892,894,895,896,897,898,905,1001,1002,1003,1004,1007,1008,1014,1015,1016,1017,1024]),SP_MYTH=new Set([151,251,385,386,489,490,491,492,493,494,647,648,649,719,720,721,801,802,807,808,809,893,1025]);
// Ultra Beasts and Paradox Pokémon have no flag in that table, so they are listed by National Dex number.
const SP_UB=new Set([793,794,795,796,797,798,799,803,804,805,806]),SP_PARADOX=new Set([984,985,986,987,988,989,990,991,992,993,994,995,1005,1006,1009,1010,1020,1021,1022,1023]);
const SP_GROUPS=[['legendary','Legendary'],['mythical','Mythical'],['ultrabeast','Ultra Beasts'],['paradox','Paradox'],['mega','Mega'],['primal','Primal'],['gmax','Gigantamax'],['regional','Regional forms'],['totem','Totem'],['forms','Other forms']];
const SP_KEYS=SP_GROUPS.map(g=>g[0]);
// The groups a species entry belongs to. A Mega of a Legendary is in both; an entry in none is a regular Pokémon.
const SP_TAGS=new Map();
function spTags(s){let t=SP_TAGS.get(s.id);if(t)return t;t=[];
 if(SP_LEGEND.has(s.dex))t.push('legendary');if(SP_MYTH.has(s.dex))t.push('mythical');if(SP_UB.has(s.dex))t.push('ultrabeast');if(SP_PARADOX.has(s.dex))t.push('paradox');
 if(s.alt)t.push(/Totem/.test(s.n)?'totem':/-Mega\b/.test(s.n)?'mega':/-Primal\b/.test(s.n)?'primal':/-(Gmax|Eternamax)\b/.test(s.n)?'gmax':/-(Alola|Galar|Hisui|Paldea)\b/.test(s.n)?'regional':'forms');
 SP_TAGS.set(s.id,t);return t}
// Allowed unless one of its groups is switched off. off may also hold 'regular' (filters only).
const spAllowed=(s,off)=>!off||!off.length||(spTags(s).length?!spTags(s).some(k=>off.includes(k)):!off.includes('regular'));
const DEF_CFG={me:'Guest',rival:'Rival',lvl:100,size:6,rotate:true,every:4,start:0,pool:FIELDS.map((_,i)=>i),clearHz:false,keepScreens:true,reveal:true,revealHard:false,std:false,swRule:'rival',swCD:2,diff:'normal',crit:true,rolls:true,narr:'full',speed:1,leadFirst:true,fmt:1,bag:6,ban:[],surge:false,clock:true,tod:'',season:'',draft:false};

