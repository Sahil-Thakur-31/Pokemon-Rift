// Pokémon Rift: what every move does. Damage, accuracy, targets, and the special rules of each move.
// Loaded as a classic script after engine.js; the files share one global scope. Rules follow the official Generation 9
// behaviour (older moves keep their last official form). Simple effects come from the flags in pokemon.js; anything a flag
// can't describe has its own entry in the tables below, under the move's key.
const moveByKey=new Map(MV.map(m=>[m.key,m]));
// The games round a half down after a multiplier.
const hr=x=>Math.max(0,Math.ceil(x-.5-1e-9));
const PSN=['psn','tox'];
const asleep=m=>m.status==='slp'||m.ability==='comatose';
// The action still waiting for this position this turn, if it is a move.
const willMove=(S,q)=>(S.q||[]).find(x=>x.p===q&&x.a.k==='move')||null;
const sourceMon=(S,r)=>S.sides[r.s].team[r.i];
const refOf=(S,p)=>({s:sideOf(p),i:S.sides[sideOf(p)].on[slotOf(p)]});
// Is the Pokémon that caused a lasting effect still on the field?
const stillOut=(S,r)=>!!r&&S.sides[r.s].on.includes(r.i)&&!sourceMon(S,r).fainted;
const ABILITY=k=>AB['pk_'+k]?.[0]||k;
const FLING={satchel:10,charm:10,orb:30,scarf:10,band:10,visor:10,vest:80,shell:60,berry:10,sitrus:10,oran:10,chesto:10,figy:10,liechi:10,petaya:10,salac:10};
// The items added later could not be flung in battles saved by older versions (v9). The type berries are 10 like every berry.
const FLING2={belt:10,muscle:10,glasses:10,scope:30,widelens:10,claw:80,policy:80,bell:30,whiteherb:10,evio:40,balloon:10,boots:80,bright:10,sludge:30,toxicorb:30,flameorb:30,clay:30,damprock:60,heatrock:60,smoothrock:10,icyrock:40,silkscarf:10,charcoal:30,mysticwater:30,magnet:30,miracleseed:30,nevermeltice:30,blackbelt:10,poisonbarb:70,softsand:10,sharpbeak:50,twistedspoon:30,silverpowder:10,hardstone:100,spelltag:30,dragonfang:70,blackglasses:30,metalcoat:30,fairyfeather:10,booster:30,dice:30,amulet:30,cloak:30,goggles:80};
const flingPow=(S,m)=>{const k=held(S,m);return FLING[k]||(S.cfg.v9||k==='booster'&&PARADOX.includes(m.ability)?0:FLING2[k]||(isBerry(k)?10:0))};
const FLING_ST={toxicorb:'tox',flameorb:'brn',poisonbarb:'psn'};
// Natural Gift: [type, power] for each Berry.
const GIFT={berry:[9,80],sitrus:[10,80],oran:[7,80],chesto:[2,80],figy:[11,80],liechi:[4,100],petaya:[7,100],salac:[6,100]};
// Hidden Power's type comes from the six IVs.
const hiddenType=m=>[6,9,7,8,12,11,13,16,1,2,4,3,10,5,14,15][Math.floor([0,1,2,5,3,4].reduce((n,k,i)=>n+((m.iv[k]&1)<<i),0)*15/63)];
const FIXED_TYPE=new Set(['judgment','multiattack','naturalgift','revelationdance','technoblast','terrainpulse','weatherball']);
const ATE={galvanize:3,aerilate:9,refrigerate:5,pixilate:17,dragonize:14};
// The type a move really has for this user right now.
function moveType(S,a,mv){let type=mv.t,boost=1;const aa=a.ability,k=mv.key,n=spName(a);if(type<0)return{type,boost};
 if(k==='weatherball')type={sun:1,rain:2,sand:12,snow:5}[wkFor(S,a)]??type;
 if(k==='terrainpulse'&&grounded(a,S))type={electric:3,grassy:4,psychic:10,misty:17}[S.terrain.k]??type;
 if(k==='aurawheel'&&n==='Morpeko-Hangry')type=15;
 if(k==='hiddenpower')type=hiddenType(a);
 if(k==='naturalgift')type=GIFT[held(S,a)]?.[0]??type;
 if(k==='revelationdance')type=a.ty.find(t=>t>=0)??-1;
 if(k==='ragingbull')type={'Tauros-Paldea-Combat':6,'Tauros-Paldea-Blaze':1,'Tauros-Paldea-Aqua':2}[n]??type;
 if(k==='ivycudgel')type={'Ogerpon-Wellspring':2,'Ogerpon-Hearthflame':1,'Ogerpon-Cornerstone':12}[n]??type;
 if(aa==='normalize'){if(!FIXED_TYPE.has(k)&&k!=='hiddenpower'){type=0;boost=1.2}}
 else if(type===0&&ATE[aa]!=null&&!FIXED_TYPE.has(k)){type=ATE[aa];boost=1.2}
 if(aa==='liquidvoice'&&mv.e.sound)type=2;
 if(a.v.elec||S.ion&&type===0)type=3;
 return{type,boost}}
// Type effectiveness of one attack, with every exception: Scrappy, Foresight, Gravity, Freeze-Dry, Flying Press, Tar Shot…
function effOf(S,a,d,mv,type,da=d.ability){if(type<0)return 1;const k=mv.key;
 // An Inverse Rift makes the Flying type weak to Ground moves. Levitate, an Air Balloon and the like still keep them off.
 const flip=S.surge?.k==='inverse'&&!S.cfg.v11;
 if(type===8&&airborne(d,S,da,!flip)){if(k!=='thousandarrows')return 0;if(d.ty.includes(9))return 1}
 const see=['scrappy','mindseye'].includes(a.ability)||d.v.fore;let e=1;
 for(const t of d.ty){if(t<0)continue;let x=CH[type][t];
  if(x===0&&(t===13&&see&&(type===0||type===6)||t===15&&d.v.miracle&&type===10||t===9&&type===8&&!flip||t===17&&k==='nihillight'))x=1;
  if(k==='freezedry'&&t===2)x=2;if(k==='flyingpress')x*=CH[9][t];
  // Strong winds take away the Flying type's weaknesses.
  if(t===9&&x>1&&wk(S)==='wind')x=1;
  // Inverse Rift: weaknesses become resistances and the other way round; immunities become weaknesses.
  if(S.surge?.k==='inverse')x=x===0?2:1/x;
  e*=x}
 if(d.v.tar&&type===1)e*=2;
 return e}
const ups=m=>Object.values(m.bo).reduce((n,v)=>n+Math.max(0,v),0);
// A move's power in this situation, before multipliers. o.pw: already rolled (Magnitude, Present, Fling).
function movePower(S,as,ds,a,d,mv,o){if(o.pw!=null)return o.pw;const k=mv.key,p=mv.p,sd=S.sides[sideOf(as)];
 const acted=o.last??(S.q?!willMove(S,ds):false),hit=o.hit||1,hpPart=n=>Math.floor(Math.floor((n*(100*Math.floor(d.hp*4096/d.maxhp))+2047)/4096)/100)||1;
 if(mv.e.wt==='t'){const w=weightOf(d,breaker(a,mv));return w<100?20:w<250?40:w<500?60:w<1000?80:w<2000?100:120}
 if(mv.e.wt==='r'){const r=weightOf(a)/weightOf(d,breaker(a,mv));return r>=5?120:r>=4?100:r>=3?80:r>=2?60:40}
 switch(k){
  case'flail':case'reversal':{const r=Math.max(1,Math.floor(a.hp*48/a.maxhp));return r<2?200:r<5?150:r<10?100:r<17?80:r<33?40:20}
  case'gyroball':return Math.min(150,Math.floor(25*speed(S,ds)/Math.max(1,speed(S,as)))+1);
  case'electroball':return[40,60,80,120,150][Math.min(4,Math.floor(speed(S,as)/Math.max(1,speed(S,ds))))];
  case'crushgrip':case'wringout':return hpPart(120);case'hardpress':return hpPart(100);
  case'punishment':return Math.min(200,60+20*ups(d));case'storedpower':case'powertrip':return 20+20*ups(a);
  // Friendship isn't part of this game, so these are always at full strength.
  case'return':case'frustration':case'pikapapow':case'veeveevolley':return 102;
  case'trumpcard':return{0:200,1:80,2:60,3:50}[o.pp??4]??40;
  case'spitup':return 100*(a.v.stock?.n||0);
  case'fling':return flingPow(S,a);case'naturalgift':return GIFT[held(S,a)]?.[1]||0;
  case'magnitude':return 70;case'present':return 52;
  case'beatup':{const x=(o.crew||[a])[hit-1]||a;return 5+Math.floor(SP[x.sp].bs[1]/10)}
  case'triplekick':return 10*hit;case'tripleaxel':return 20*hit;
  case'rollout':case'iceball':return p*2**(a.v.roll&&a.v.roll.id===mv.id?a.v.roll.n:0)*(a.v.curl?2:1);
  case'furycutter':return p<<(a.v.fury&&a.v.fury.t===S.turn-1?Math.min(2,a.v.fury.n+1):0);
  case'echoedvoice':return p*(S.echo&&S.echo.t>=S.turn-1?Math.min(5,S.echo.t===S.turn?S.echo.n:S.echo.n+1):1);
  case'waterspout':case'eruption':case'dragonenergy':return Math.max(1,Math.floor(p*a.hp/a.maxhp));
  case'lastrespects':return Math.min(5050,50+50*(sd.fallen||0));case'ragefist':return Math.min(350,50+50*(a.hitN||0));
  case'round':return o.round?120:p;case'waterpledge':case'firepledge':case'grasspledge':return o.pledge?150:p;
  case'wakeupslap':return asleep(d)?p*2:p;case'smellingsalts':return d.status==='par'?p*2:p;
  case'hex':case'infernalparade':return d.status||d.ability==='comatose'?p*2:p;
  case'revenge':case'avalanche':return a.hurtBy?.includes(ds)?p*2:p;
  case'assurance':return d.hurt?p*2:p;case'payback':return acted&&!d.swapped?p*2:p;
  case'boltbeak':case'fishiousrend':return d.swapped||!acted&&(S.q||o.first)?p*2:p;
  case'pursuit':return o.chase?p*2:p;
  case'stompingtantrum':case'temperflare':return a.failPrev?p*2:p;
  case'acrobatics':return a.it==='none'?p*2:p;
  case'weatherball':{const w=wkFor(S,a);return w&&w!=='wind'?p*2:p}case'terrainpulse':return S.terrain.k&&grounded(a,S)?p*2:p;
  case'risingvoltage':return S.terrain.k==='electric'&&grounded(d,S)?p*2:p;
  case'watershuriken':return spName(a)==='Greninja-Ash'&&a.ability==='battlebond'?p+5:p}
 return p}
// Physical or special? Photon Geyser and Shell Side Arm pick the stronger side.
function moveClass(S,a,d,mv){if(mv.key==='photongeyser')return a.st[1]*stage(a.bo.atk)>a.st[3]*stage(a.bo.spa)?'P':'S';
 if(mv.key==='shellsidearm'&&d)return a.st[1]*stage(a.bo.atk)/(d.st[2]*stage(d.bo.def))>a.st[3]*stage(a.bo.spa)/(d.st[4]*stage(d.bo.spd))?'P':'S';return mv.c}
// Does the attacker ignore the target's ability?
const breaker=(m,mv)=>ign(m)||!!mv.e.ia||m.ability==='myceliummight'&&mv.c==='X';
// o: crit, roll, first (attacker moves before the target this turn), last (target has already moved), spread (hits more than one target),
// hit (which strike of a multi-hit move), a (an attacker that has left the field, for Future Sight).
// Chains one multiplier onto a running modifier kept in 4096ths, rounding the way the games do.
const cm=(acc,x)=>(acc*Math.round(x*4096)+2048)>>12;
function calc(S,as,ds,mv,o={}){const a=o.a||act(S,as),d=act(S,ds),L=S.cfg.lvl,flags=mv.e,k=mv.key,W=wk(S),T=S.terrain.k;const mt=moveType(S,a,mv),type=o.pledge?pledgeType(o.pledge,k):mt.type;
 const aa=a.ability,mb=breaker(a,mv),da=mb?'':d.ability;
 const aTeam=o.a?[a]:[a,...allies(S,as).map(q=>act(S,q))],dPals=allies(S,ds).map(q=>act(S,q));
 if(flags.sound&&da==='soundproof'||absorbType[da]===type||flags.bullet&&da==='bulletproof'||flags.wind&&da==='windrider')return{dmg:0,e:0,type};
 let e=effOf(S,a,d,mv,type,da);if(e===0||da==='wonderguard'&&e<=1&&type>=0)return{dmg:0,e:0,type};
 // Tera Shell: at full HP every attack is not very effective, and so is every later hit of the same move.
 if(da==='terashell'&&spName(d)==='Terapagos-Terastal'&&(o.shell??d.hp===d.maxhp)&&type>=0)e=.5;
 if(flags.ohko)return{dmg:d.hp,e:1,type};
 // An Echo Rift repeats fixed damage at half, too.
 const set=n=>({dmg:o.echo&&!S.cfg.v11&&n>0?Math.max(1,Math.floor(n/2)):n,e:1,type});
 if(flags.fixed)return set(flags.fixed==='level'?L:flags.fixed==='half'?Math.max(1,Math.floor(d.hp/2)):flags.fixed);
 if(k==='psywave')return set(Math.max(1,Math.floor((o.wave??100)*L/100)));
 if(k==='endeavor')return set(Math.max(0,d.hp-a.hp));
 if(k==='finalgambit')return{dmg:a.hp,e:1,type};
 if(flags.counter){const hit=a.hitBy?.[flags.counter==='any'?'A':flags.counter];return set(hit?Math.max(1,Math.floor(hit.dmg*(flags.counter==='any'?1.5:2))):0)}
 const base=movePower(S,as,ds,a,d,mv,o);if(!base)return{dmg:0,e,type};
 const phys=moveClass(S,a,d,mv)==='P',defKey=phys||['psyshock','psystrike','secretsword'].includes(k);
 // Shell Side Arm makes contact when it turns physical.
 const ct=contact(a,mv)||k==='shellsidearm'&&phys&&aa!=='longreach';
 // ---- power ----
 // Power, and later the final damage, chain their multipliers in 4096ths and round once, as the games do.
 let P=Math.round(mt.boost*4096);
 if(aa==='technician'&&base<=60)P=cm(P,1.5);
 if(aa==='punkrock'&&flags.sound||aa==='sandforce'&&W==='sand'&&[8,12,16].includes(type)||aa==='toughclaws'&&ct||sheer(a,mv)||aa==='analytic'&&(o.last||S.q&&!actives(S).some(q=>q!==as&&willMove(S,q))))P=cm(P,5325/4096);
 if(aa==='strongjaw'&&flags.bite||aa==='sharpness'&&flags.slicing||aa==='megalauncher'&&flags.pulse)P=cm(P,1.5);
 if(aa==='ironfist'&&flags.punch||aa==='reckless'&&(flags.rc||flags.crash)&&k!=='struggle')P=cm(P,1.2);
 if(!phys&&aa==='flareboost'&&a.status==='brn'||phys&&aa==='toxicboost'&&PSN.includes(a.status))P=cm(P,1.5);
 if(aa==='supremeoverlord')P=cm(P,1+.1*(a.lord||0));
 // Rivalry: stronger against the same gender, weaker against the other.
 if(aa==='rivalry'&&a.g!=='N'&&d.g!=='N')P=cm(P,a.g===d.g?1.25:.75);
 // Partner boosts: Helping Hand, Battery (special moves), Power Spot (all moves), Steely Spirit (Steel moves).
 if(a.help)P=cm(P,1.5**a.help);
 for(const x of aTeam){if(x!==a&&(x.ability==='battery'&&!phys||x.ability==='powerspot'))P=cm(P,5325/4096);if(x.ability==='steelyspirit'&&type===16)P=cm(P,1.5)}
 // Fairy Aura and Dark Aura boost that type for everyone; Aura Break reverses them.
 if(type===17&&hasActive(S,['fairyaura'])||type===15&&hasActive(S,['darkaura']))P=cm(P,!mb&&hasActive(S,['aurabreak'])?.75:5448/4096);
 if(da==='dryskin'&&type===1)P=cm(P,1.25);
 if(a.charged&&type===3||k==='facade'&&a.status&&a.status!=='slp'||k==='brine'&&d.hp*2<=d.maxhp||(k==='venoshock'||k==='barbbarrage')&&PSN.includes(d.status)||k==='lashout'&&a.dropped
  ||k==='retaliate'&&S.sides[sideOf(as)].downT===S.turn-1||k==='fusionflare'&&S.lastOK==='fusionbolt'||k==='fusionbolt'&&S.lastOK==='fusionflare'||o.lucky)P=cm(P,2);
 if(k==='knockoff'&&d.it!=='none'&&(S.cfg.v10||!boundItem(d))||k==='expandingforce'&&T==='psychic'&&grounded(a,S)||k==='mistyexplosion'&&T==='misty'&&grounded(a,S)||k==='psyblade'&&T==='electric'||k==='gravapple'&&S.grav||o.first15)P=cm(P,1.5);
 if((k==='collisioncourse'||k==='electrodrift')&&e>1)P=cm(P,5461/4096);
 if((k==='solarbeam'||k==='solarblade')&&['rain','sand','snow'].includes(wkFor(S,a)))P=cm(P,.5);
 if(S.mud&&type===3||S.wsp&&type===1)P=cm(P,1352/4096);
 if(grounded(a,S)&&(T==='electric'&&type===3||T==='grassy'&&type===4||T==='psychic'&&type===10))P=cm(P,5325/4096);
 if(T==='misty'&&type===14&&grounded(d,S))P=cm(P,.5);if(T==='grassy'&&['earthquake','magnitude','bulldoze'].includes(k)&&grounded(d,S))P=cm(P,.5);
 const pw=Math.max(1,hr(base*P/4096));
 // ---- attacking stat ----
 const gift=t=>W==='sun'&&t.some(x=>x.ability==='flowergift'&&spName(x).startsWith('Cherrim')),pa=paradox(S,a),pd=paradox(S,d),ruin=x=>activeMons(S).some(y=>y.ability===x);
 let A=1,D=1;const ai=held(S,a),di=held(S,d),bp=k==='bodypress';
 // Body Press attacks with the user's Defense, so Defense modifiers count instead of Attack ones.
 if(bp){if(aa==='furcoat')A*=2;if(aa==='marvelscale'&&a.status||aa==='grasspelt'&&T==='grassy'||W==='snow'&&a.ty.includes(5))A*=1.5;if(ruin('swordofruin')&&aa!=='swordofruin')A*=.75;if(pa===2)A*=5325/4096}
 else{
 if(phys&&['hugepower','purepower'].includes(aa)||aa==='waterbubble'&&type===2||aa==='stakeout'&&d.swapped)A*=2;
 if(phys&&(aa==='hustle'||aa==='gorillatactics'||aa==='guts'&&a.status)||!phys&&aa==='solarpower'&&W==='sun'||lowHP[aa]===type&&a.hp*3<=a.maxhp||a.flash&&aa==='flashfire'&&type===1||aa==='dragonsmaw'&&type===14
  ||aa==='steelworker'&&type===16||aa==='rockypayload'&&type===12||aa==='firemane'&&type===1)A*=1.5;
 if(aa==='transistor'&&type===3)A*=5325/4096;
 if(phys&&aa==='orichalcumpulse'&&W==='sun'||!phys&&aa==='hadronengine'&&T==='electric')A*=5461/4096;
 if(aa==='defeatist'&&a.hp*2<=a.maxhp||phys&&aa==='slowstart'&&a.slow>0)A*=.5;
 // Plus and Minus power each other up; Flower Gift boosts its whole side in sunshine.
 if(!phys&&['plus','minus'].includes(aa)&&aTeam.slice(1).some(x=>['plus','minus'].includes(x.ability)))A*=1.5;
 if(phys&&gift(aTeam))A*=1.5;if(pa&&pa===(phys?1:3))A*=5325/4096;
 if((da==='waterbubble'||da==='heatproof')&&type===1||da==='purifyingsalt'&&type===13||da==='thickfat'&&(type===1||type===5))A*=.5;
 // Ruin abilities weaken one stat of every other Pokémon on the field.
 if(phys&&ruin('tabletsofruin')&&aa!=='tabletsofruin'||!phys&&ruin('vesselofruin')&&aa!=='vesselofruin')A*=.75;
 if(phys&&ai==='band'||!phys&&ai==='visor')A*=1.5}
 // ---- defending stat ----
 if(defKey&&ruin('swordofruin')&&d.ability!=='swordofruin'||!defKey&&ruin('beadsofruin')&&d.ability!=='beadsofruin')D*=.75;
 if(defKey&&da==='furcoat')D*=2;
 if(defKey&&(da==='marvelscale'&&d.status||da==='grasspelt'&&T==='grassy'||W==='snow'&&d.ty.includes(5))||!defKey&&(di==='vest'||W==='sand'&&d.ty.includes(12)||!mb&&gift([d,...dPals])))D*=1.5;
 if(pd&&pd===(defKey?2:4))D*=5325/4096;
 if(di==='evio'&&canEvolve(S.cfg.v9?d:d.original||d,S.cfg.v9))D*=1.5;
 let sa=k==='bodypress'?a.bo.def:k==='foulplay'?d.bo.atk:phys?a.bo.atk:a.bo.spa,sd=defKey?d.bo.def:d.bo.spd;
 if(da==='unaware')sa=0;if(aa==='unaware'||flags.ig)sd=0;if(o.crit){sa=Math.max(0,sa);sd=Math.min(0,sd)}
 const defStat=(x,i)=>x.st[S.wonder?6-i:i];
 A=Math.max(1,hr(Math.floor((k==='bodypress'?defStat(a,2):k==='foulplay'?d.st[1]:a.st[phys?1:3])*stage(sa))*A));
 D=Math.max(1,hr(Math.floor(defStat(d,defKey?2:4)*stage(sd))*D));
 // ---- damage ----
 let dm=Math.floor(Math.floor(Math.floor(2*L/5+2)*pw*A/D)/50)+2;
 // A move that hits more than one target does 3/4 damage to each. Parental Bond's second hit does a quarter.
 if(o.spread)dm=hr(dm*.75);if(o.bond)dm=hr(dm*.25);if(o.echo)dm=hr(dm*.5);
 // Mega Sol: this Pokémon's moves work as if the sunlight were harsh, whatever the weather.
 const sunny=W==='sun'||aa==='megasol',rainy=W==='rain'&&aa!=='megasol';
 if(sunny&&(type===1||k==='hydrosteam')||rainy&&type===2)dm=hr(dm*1.5);else if(sunny&&type===2||rainy&&type===1)dm=hr(dm*.5);
 if(o.crit)dm=Math.floor(dm*1.5);dm=Math.floor(dm*(o.roll??100)/100);
 if(type>=0&&(a.ty.includes(type)||o.pledge))dm=hr(dm*(aa==='adaptability'?2:1.5));dm=Math.floor(dm*e);
 if(phys&&a.status==='brn'&&aa!=='guts'&&k!=='facade')dm=hr(dm*.5);
 // ---- final multipliers ----
 let F=4096;const scr=S.sides[sideOf(ds)].scr;
 // Screens soften every hit on their side except a Pokémon hitting itself, partners' hits included.
 if(aa!=='infiltrator'&&!o.crit&&(scr[phys?'reflect':'light']||scr.veil)&&ds!==as)F=cm(F,S.n>1?2732/4096:.5);
 if(aa==='tintedlens'&&e<1)F=cm(F,2);if(aa==='sniper'&&o.crit)F=cm(F,1.5);if(aa==='neuroforce'&&e>1)F=cm(F,1.25);
 if(e>1&&(['filter','solidrock'].includes(da)||d.ability==='prismarmor'))F=cm(F,.75);
 if((da==='multiscale'||d.ability==='shadowshield')&&d.hp===d.maxhp||da==='punkrock'&&flags.sound||da==='icescales'&&!phys||ct&&(da==='fluffy'||da==='auraguard'))F=cm(F,.5);
 if(type===1&&da==='fluffy')F=cm(F,2);if(!mb&&dPals.some(x=>x.ability==='friendguard'))F=cm(F,.75);
 if(d.v.glaive||flags.mz&&d.v.mini||d.semi==='ground'&&flags.quake||d.semi==='water'&&flags.hitsWater||d.semi==='air'&&flags.hitsAir===2)F=cm(F,2);
 if(ai==='orb')F=cm(F,5324/4096);if(o.quarter)F=cm(F,.25);
 // Held items: Expert Belt, Muscle Band, Wise Glasses and the type boosters.
 if(ai==='belt'&&e>1)F=cm(F,4915/4096);if(ai==='muscle'&&phys||ai==='glasses'&&!phys)F=cm(F,4505/4096);if(TYPE_ITEM[ai]===type)F=cm(F,4915/4096);
 // A resist berry halves one super-effective hit of its type (Chilan: any Normal hit), unless a substitute takes it or Unnerve stops it.
 const rb=RESIST_BERRY[di];let berry=false;if(rb!=null&&type===rb&&(rb===0||e>1)&&!(d.v.sub&&!subSafe(a,mv)&&as!==ds)&&!nerved(S,ds)){F=cm(F,d.ability==='ripen'?.25:.5);berry=true}
 return{dmg:Math.max(1,hr(dm*F/4096)),e,type,phys,berry}}
// The highest damage roll is 100%; a random roll is 85–100%.
const damageRoll=S=>S.cfg.rolls?85+ri(S,16):100;
// Critical hits: 1/24, then 1/8, 1/2 and always as the critical-hit stage goes up.
// With critical hits off in the rules, nothing crits (not even Frost Breath or Laser Focus).
function critChance(S,m,d,ds,mv,da){if(!S.cfg.crit||['shellarmor','battlearmor'].includes(da)||S.sides[sideOf(ds)].lucky)return 0;
 if(mv.e.wc||m.v.laser||m.ability==='merciless'&&PSN.includes(d.status))return 1;
 return[1/24,1/8,1/2][(mv.e.hc||0)+(m.ability==='superluck'?1:0)+(held(S,m)==='scope'?1:0)+(m.v.focus?2:0)+(m.v.cheer||0)]??1}

// Expanding Force on Psychic Terrain and Stellar Terapagos's Tera Starstorm hit every foe.
const reachOf=(S,m,mv)=>mv.key==='expandingforce'&&S.terrain.k==='psychic'&&grounded(m,S)||mv.key==='terastarstorm'&&spName(m)==='Terapagos-Stellar'?'F':mv.tg||'n';
// Who a move hits. t is the position the trainer aimed at (single-target moves in double and triple battles).
function targetsOf(S,p,mv,t,fixed){const m=act(S,p),tg=reachOf(S,m,mv);
 if(tg==='S'||tg==='L')return[];
 if(tg==='Y')return allies(S,p,true).slice(0,1);
 if(tg==='P')return[t!=null&&allies(S,p,true).includes(+t)?+t:p];
 if(tg==='F')return foes(S,p).filter(q=>!act(S,q).cmd);
 if(tg==='A')return positions(S).filter(q=>q!==p&&live(S,q)&&adj(S,p,q)&&!act(S,q).cmd);
 const reach=q=>live(S,q)&&q!==p&&!act(S,q).cmd&&(tg==='N'||adj(S,p,q));
 let q=t!=null&&reach(+t)?+t:-1;
 if(tg==='R'){const f=foes(S,p).filter(q=>!act(S,q).cmd);q=f.length?f[f.length>1?ri(S,f.length):0]:-1}
 else if(q<0){const f=foes(S,p,tg!=='N').filter(reach);q=f.includes(p^1)?p^1:f[0]??-1}
 // Follow Me and Rage Powder (and Lightning Rod / Storm Drain for their type) draw single-target moves aimed at that side.
 if(q>=0&&S.n>1&&!fixed&&!['stalwart','propellertail'].includes(m.ability)&&mv.key!=='snipeshot'){
  const sd=S.sides[sideOf(q)],k=sideOf(q)!==sideOf(p)&&sd.follow>=0?sd.on.indexOf(sd.follow):-1,f=k>=0?posOf(sideOf(q),k):-1;
  if(f>=0&&live(S,f)&&reach(f)&&!(sd.followPowder&&(m.ty.includes(4)||m.ability==='overcoat'||held(S,m)==='goggles')))q=f;
  else if(!mv.key.endsWith('pledge')&&!breaker(m,mv)){const type=moveType(S,m,mv).type,want=type===3?'lightningrod':type===2?'stormdrain':null;
   const rod=want?positions(S).find(x=>reach(x)&&act(S,x).ability===want):undefined;if(rod!=null)q=rod}}
 return q>=0?[q]:[]}

// ---------- shared small steps ----------
const gone=(S,q,ev)=>{const m=act(S,q);m.status=null;m.tox=0;delete m.v.night;ev.push({k:'status',s:q,st:null,name:N(m)})};
// Heals every status problem of a Pokémon on the field or on the bench.
function cureMon(S,s,i,ev){const m=S.sides[s].team[i],k=S.sides[s].on.indexOf(i);if(!m.status||m.fainted)return false;if(k>=0)gone(S,posOf(s,k),ev);else{m.status=null;m.tox=0}return true}
function setTypes(m,ty){m.tyBackup??=m.v.roost||m.ty;delete m.v.roost;delete m.v.added;m.ty=ty}
// Gives a Pokémon another ability for as long as it stays in ('' switches its ability off).
// The ability a Pokémon really has, even while Neutralizing Gas switches it off.
const realAb=m=>m.ng?m.ng.ability:m.ability;
function setAb(S,p,ability,ev){const m=act(S,p);m.unburden=false;if(m.v)delete m.v.para;
 // Under Neutralizing Gas the new ability waits, switched off, until the gas clears.
 if(m.ng&&!UNSUPPRESSED.has(ability)){m.abBackup??={...m.ng};m.ng={ab:ability?(equivalent[ability]||'pk_'+ability):'',ability};return}
 const old=m.ability;m.abBackup??={ab:m.ab,ability:m.ability};m.ability=ability;m.ab=ability?(equivalent[ability]||'pk_'+ability):'';
 if(old===ability)return;m.flash=false;strongEnds(S,{ability:old},ev);if(m.ill){m.ill=null;ev.push({k:'form',s:p,sp:m.sp,name:m.name,ty:m.ty,hp:m.hp,max:m.maxhp})}
 if(old==='neutralizinggas'&&!gasOn(S,m))unsuppress(S,ev);
 if(ability){abilityCures(S,p,ev);startAbility(S,p,ev,true)}}
// Abilities such as Limber cure the matching status the moment a Pokémon gets them.
function abilityCures(S,p,ev){const m=act(S,p),a=m.ability;
 if(({limber:['par'],waterveil:['brn'],waterbubble:['brn'],thermalexchange:['brn'],immunity:PSN,pastelveil:PSN,magmaarmor:['frz'],insomnia:['slp'],vitalspirit:['slp']}[a]||[]).includes(m.status)){gone(S,p,ev);ev.push({k:'msg',s:`${N(m)}'s ${ABILITY(a)} cured it!`,c:'x'})}
 if(a==='owntempo')m.conf=0;if(a==='oblivious'){m.att=null;delete m.v.taunt}}
const CANT_SUPPRESS=new Set(['multitype','zenmode','stancechange','schooling','rkssystem','shieldsdown','comatose','disguise','gulpmissile','iceface','zerotohero','terashift','battlebond','powerconstruct','asoneglastrier','asonespectrier']);
const CANT_COPY=NO_COPY,CANT_SWAP=new Set([...NO_COPY].filter(a=>!['imposter','trace','forecast','flowergift','receiver','powerofalchemy'].includes(a)));
// Takes a held item away; Sticky Hold keeps it. Returns the item, or null.
// Booster Energy can't be taken from (or handed to) a Pokémon it works for.
const boundItem=(m,it=m.it)=>it==='booster'&&PARADOX.includes(m.ability);
function takeItem(S,q,by){const d=act(S,q);if(d.it==='none'||boundItem(d)||d.ability==='stickyhold'&&d.hp>0&&by!=null&&by!==q&&!breaker(act(S,by),{e:{},c:'P'}))return null;const it=d.it;d.it='none';d.unburden=d.ability==='unburden';return it}
function giveItem(S,p,it,ev){const m=act(S,p);m.it=it;m.unburden=false;m.lock=-1;itemReady(S,p,ev)}
// A Berry that is useful right now is eaten the moment its holder gets it.
function itemReady(S,p,ev){const m=act(S,p),k=held(S,m);if(k==='booster'&&!m.fainted&&!S.entry&&!S.cfg.v11)paradoxCheck(S,ev);if(m.fainted||nerved(S,p))return;if(k==='berry'&&(m.status||m.conf>0)||k==='chesto'&&m.status==='slp')eatBerry(S,p,ev);else berryCheck(S,p,ev)}
function clearHazards(S,s){const h=S.sides[s].hz,any=Object.values(h).some(x=>x);S.sides[s].hz={rocks:0,spikes:0,tspikes:0,web:0};return any}
function addHazard(S,s,k,ev){const h=S.sides[s].hz;if(h[k]>={rocks:1,spikes:3,tspikes:2,web:1}[k])return false;h[k]++;
 ev.push({k:'msg',s:{rocks:'Jagged shards float around',spikes:'Spikes scatter across',tspikes:'Toxic Spikes scatter across',web:'A Sticky Web stretches over'}[k]+` ${S.sides[s].name}'s side!`,c:'x'});return true}
function clearTerrain(S,ev){if(!S.terrain.k)return false;S.terrain={k:null,left:0};ev.push({k:'msg',s:'The terrain disappeared from the battlefield.',c:'x'});ev.push({k:'tr',t:null});fieldForms(S,ev,null,'tr');return true}
function breakScreens(S,s,ev){const sd=S.sides[s];if(!Object.values(sd.scr).some(x=>x))return false;sd.scr={reflect:0,light:0,veil:0};ev.push({k:'msg',s:`The screens on ${sd.name}'s side shattered!`,c:'x'});return true}
const clearBoosts=m=>{m.bo={atk:0,def:0,spa:0,spd:0,spe:0,acc:0,eva:0}};
// Traps the target until the Pokémon that trapped it leaves. Ghost types can't be trapped.
function trap(S,p,q,ev){const d=act(S,q);if(d.ty.includes(13)||d.v.trap)return false;d.v.trap=refOf(S,p);ev.push({k:'msg',s:`${N(d)} can no longer escape!`,c:col(q)});return true}
// Wrap, Fire Spin and the like: 4–5 turns of 1/8 HP damage, and no switching out.
function squeeze(S,p,q,mv,ev){const d=act(S,q);if(d.v.bound||d.v.sub)return;d.v.bound={...refOf(S,p),left:5+ri(S,2),n:mv.n};ev.push({k:'msg',s:`${N(d)} was trapped by ${mv.n}!`,c:col(q)})}
function losePP(S,q,n,ev){const d=act(S,q),i=d.lastMv;if(!(i>=0)||!(d.pp[i]>0))return false;const cut=Math.min(n,d.pp[i]);d.pp[i]-=cut;ev.push({k:'msg',s:`It reduced the PP of ${N(d)}'s ${MV[d.mv[i]].n} by ${cut}!`,c:'x'});return true}
// Protect-style moves work less often when repeated, and never when nobody is left to act this turn.
const stallCount=(S,m)=>m.proT===S.turn-1?m.proN||0:0;
const someoneActs=S=>(S.q||[]).some(x=>x.a.k!=='pass');
function stall(S,m){if(!someoneActs(S))return false;const n=stallCount(S,m);if(n&&rnd(S)>=3**-n){m.proN=0;return false}m.proN=Math.min(6,n+1);m.proT=S.turn;return true}
function guardNext(S,m){m.proN=Math.min(6,stallCount(S,m)+1);m.proT=S.turn}
// Healing Wish and friends faint the user.
function sacrifice(S,p,ev){const m=act(S,p);ev.push({k:'hp',s:p,hp:0,max:m.maxhp});m.hp=0;downNow(S,m);faintCheck(S,ev,null)}
const benchOK=(S,p)=>bench(S,sideOf(p)).length>0&&!swLocked(S,sideOf(p),p);
// Asks the trainer for a replacement in the middle of the turn (U-turn, Baton Pass, Emergency Exit…).
function askSwitch(S,p,kind){if(!benchOK(S,p)||S.wait)return false;S.wait={p,kind};return true}
const callMove=(c,id,t)=>{useMove(c.S,c.p,{k:'move',i:-2,id,t},c.ev,{by:c.mv.key,ci:c.a.i,pri:priority(c.m,c.mv,c.S),prank:c.m.ability==='prankster'});return true};
// The Pokémon's own move that the opponent last saw it use.
const lastMove=m=>m.lastId!=null&&m.lastId>=0?MV[m.lastId]:null;

// ---------- status moves without a target ----------
// Each gets c: S, p (user's position), m (user), s/sd (its side), ev, say, mv. Returning false means "But it failed!"; null means it failed and said so.
const onField=c=>[c.p,...allies(c.S,c.p)];
const countdown=(c,o,k,n,text)=>{if(o[k])return false;o[k]=n;c.say(text,'x')};
// Official rounding: moves with a plain heal fraction round to nearest; weather-based heals use the 4096ths multiplier.
const modHP=(n,f)=>Math.floor((n*Math.trunc(f*4096)+2047)/4096);
const healPart=(c,amt)=>{if(c.m.hp>=c.m.maxhp){c.say(`${N(c.m)}'s HP is already full!`,'x');return null}return heal(c.S,c.p,amt,c.ev,c.mv.n)?undefined:false};
const byWeather=c=>{const W=wkFor(c.S,c.m);return healPart(c,modHP(c.m.maxhp,W==='sun'?.667:W&&W!=='wind'?.25:.5))};
const plusMinus=(c,b)=>{let any=false;for(const q of onField(c))if(['plus','minus'].includes(act(c.S,q).ability))any=boost(c.S,q,b,c.ev)||any;return any};
const payHP=(c,cost,b)=>{const{m}=c;if(m.hp<=cost||m.maxhp===1||Object.keys(b).every(k=>m.bo[k]>=6))return false;dmgHP(c.S,c.p,cost,c.ev);c.say(`${N(m)} gave up some of its HP for power!`,'x');boost(c.S,c.p,b,c.ev)};
const guard=(c,kind)=>{if(!stall(c.S,c.m))return false;c.m.protect=kind;c.say(`${N(c.m)} protected itself!`)};
const room=(c,k,on,off)=>{const{S}=c;S[k]=S[k]?0:5;c.say(S[k]?on:off,'x')};
const SELF={
 protect:c=>guard(c,'pro'),detect:c=>guard(c,'pro'),kingsshield:c=>guard(c,'ks'),spikyshield:c=>guard(c,'spiky'),banefulbunker:c=>guard(c,'bunker'),silktrap:c=>guard(c,'silk'),burningbulwark:c=>guard(c,'burn'),obstruct:c=>guard(c,'obstruct'),
 endure:c=>{if(!stall(c.S,c.m))return false;c.m.v.endure=1;c.say(`${N(c.m)} braced itself!`)},
 wideguard:c=>{if(!someoneActs(c.S))return false;guardNext(c.S,c.m);c.sd.wide=1;c.say(`Wide Guard protected ${c.sd.name}'s team!`,'x')},
 quickguard:c=>{if(!someoneActs(c.S))return false;guardNext(c.S,c.m);c.sd.quick=1;c.say(`Quick Guard protected ${c.sd.name}'s team!`,'x')},
 craftyshield:c=>{if(!someoneActs(c.S))return false;c.sd.crafty=1;c.say(`Crafty Shield protected ${c.sd.name}'s team!`,'x')},
 matblock:c=>{if(c.m.acts||!someoneActs(c.S))return false;c.sd.mat=1;c.say(`${N(c.m)} kicked up a mat to block attacks!`)},
 mist:c=>countdown(c,c.sd,'mist',5,`${c.sd.name}'s team became shrouded in mist!`),
 safeguard:c=>countdown(c,c.sd,'safe',5,`${c.sd.name}'s team became cloaked in a mystical veil!`),
 luckychant:c=>countdown(c,c.sd,'lucky',5,`The Lucky Chant shielded ${c.sd.name}'s team from critical hits!`),
 auroraveil:c=>{if(wk(c.S)!=='snow')return false;return countdown(c,c.sd.scr,'veil',held(c.S,c.m)==='clay'?8:5,`Aurora Veil made ${c.sd.name}'s team stronger against attacks!`)},
 mudsport:c=>countdown(c,c.S,'mud',5,'Electricity\'s power was weakened!'),watersport:c=>countdown(c,c.S,'wsp',5,'Fire\'s power was weakened!'),
 iondeluge:c=>{c.S.ion=1;c.say('A deluge of ions showers the battlefield!','x')},
 fairylock:c=>{if(c.S.flock)return false;c.S.flock=2;c.say('No one will be able to run away during the next turn!','x')},
 trickroom:c=>room(c,'room','The dimensions twisted! Slower Pokémon move first!','The twisted dimensions returned to normal!'),
 wonderroom:c=>room(c,'wonder','It created a bizarre area in which Defense and Sp. Def stats are swapped!','Wonder Room wore off!'),
 magicroom:c=>room(c,'magic','It created a bizarre area in which held items lose their effects!','Magic Room wore off!'),
 gravity:c=>{const{S,ev}=c;if(S.grav)return false;S.grav=5;c.say('Gravity intensified!','x');
  for(const q of actives(S)){const x=act(S,q);delete x.v.magnet;delete x.v.tele;if(x.semi==='air'){x.semi=null;endForced(x);S.q=S.q?.filter(y=>y.p!==q);ev.push({k:'land',s:q});c.say(`${N(x)} couldn't stay airborne because of gravity!`,'x')}}},
 haze:c=>{for(const q of actives(c.S))clearBoosts(act(c.S,q));c.say('All stat changes were eliminated!','x')},
 focusenergy:c=>{if(c.m.v.focus||c.m.v.cheer)return false;c.m.v.focus=1;c.say(`${N(c.m)} is getting pumped!`)},
 laserfocus:c=>{c.m.v.laser=2;c.say(`${N(c.m)} concentrated intensely!`)},
 rest:c=>{const{S,p,m,ev}=c;if(asleep(m))return false;if(m.hp>=m.maxhp){c.say(`${N(m)}'s HP is already full!`,'x');return null}
  const old=m.status,tox=m.tox;m.status=null;if(!canStatus(S,p,'slp',m)){m.status=old;m.tox=tox;return false}m.tox=0;c.say(`${N(m)} slept and became healthy!`);setStatus(S,p,'slp',ev,m);if(m.status==='slp')m.slp=3;heal(S,p,m.maxhp,ev,'Rest')},
 conversion:c=>{const t=MV[c.m.mv[0]].t;if(t<0||c.m.ty.includes(t))return false;setTypes(c.m,[t]);c.say(`${N(c.m)} became the ${TY[t]} type!`)},
 camouflage:c=>{const t={electric:3,grassy:4,misty:17,psychic:10}[c.S.terrain.k]??0;if(c.m.ty.length===1&&c.m.ty[0]===t)return false;setTypes(c.m,[t]);c.say(`${N(c.m)} became the ${TY[t]} type!`)},
 substitute:c=>{const{S,p,m,ev}=c,cost=Math.floor(m.maxhp/4);if(m.v.sub||m.hp<=cost||m.maxhp===1)return false;dmgHP(S,p,Math.max(1,cost),ev);m.v.sub=Math.max(1,cost);delete m.v.bound;ev.push({k:'sub',s:p,on:true});c.say(`${N(m)} put in a substitute!`)},
 bellydrum:c=>{const{S,p,m,ev}=c;if(m.hp*2<=m.maxhp||m.bo.atk>=6||m.maxhp===1)return false;dmgHP(S,p,Math.floor(m.maxhp/2),ev);c.say(`${N(m)} cut its own HP and maximized its Attack!`,'x');boost(S,p,{atk:12},ev,false,null,{quiet:true})},
 filletaway:c=>payHP(c,Math.floor(c.m.maxhp/2),{atk:2,spa:2,spe:2}),clangoroussoul:c=>payHP(c,Math.floor(c.m.maxhp*33/100),{atk:1,def:1,spa:1,spd:1,spe:1}),
 noretreat:c=>{if(c.m.v.noret)return false;if(!boost(c.S,c.p,c.mv.e.sb,c.ev))return null;if(!c.m.v.trap){c.m.v.noret=1;c.say(`${N(c.m)} can no longer escape because it used No Retreat!`,'x')}},
 destinybond:c=>{if(c.m.v.dbond){delete c.m.v.dbond;return false}c.m.v.dbond=1;c.say(`${N(c.m)} is hoping to take its attacker down with it!`)},
 grudge:c=>{c.m.v.grudge=1;c.say(`${N(c.m)} wants its target to bear a grudge!`)},
 sleeptalk:c=>{const l=c.m.mv.filter(id=>!(MV[id].e.no||'').includes('s')&&!MV[id].e.two);return asleep(c.m)&&l.length?callMove(c,l[ri(c.S,l.length)]):false},
 metronome:c=>{const l=MV.filter(x=>!(x.e.no||'').includes('t'));c.say('Waggling a finger let it use something!','x');return callMove(c,l[ri(c.S,l.length)].id)},
 assist:c=>{const l=c.sd.team.filter(x=>x!==c.m).flatMap(x=>x.mv).filter(id=>!(MV[id].e.no||'').includes('a'));return l.length?callMove(c,l[ri(c.S,l.length)]):false},
 copycat:c=>{const id=c.lastId;return id==null||id<0||(MV[id].e.no||'').includes('c')?false:callMove(c,id)},
 healbell:c=>teamCure(c,'soundproof','A bell chimed!'),aromatherapy:c=>teamCure(c,'sapsipper','A soothing aroma wafted through the area!'),
 junglehealing:c=>teamHeal(c,true),lunarblessing:c=>teamHeal(c,true),lifedew:c=>teamHeal(c,false),
 takeheart:c=>{const ok=cureMon(c.S,c.s,c.sd.team.indexOf(c.m),c.ev);return boost(c.S,c.p,{spa:1,spd:1},c.ev)||ok?undefined:null},
 refresh:c=>{if(!['brn','par','psn','tox'].includes(c.m.status))return false;gone(c.S,c.p,c.ev);c.say(`${N(c.m)}'s status returned to normal!`)},
 stockpile:c=>{const{m}=c,st=m.v.stock??={n:0,def:0,spd:0};if(st.n>=3)return false;st.n++;const d=m.bo.def,e=m.bo.spd;c.say(`${N(m)} stockpiled ${st.n}!`);boost(c.S,c.p,{def:1,spd:1},c.ev);st.def+=m.bo.def-d;st.spd+=m.bo.spd-e},
 swallow:c=>{const n=c.m.v.stock?.n||(c.by==='snatch'?1:0);if(!n)return false;const ok=heal(c.S,c.p,modHP(c.m.maxhp,[.25,.5,1][n-1]),c.ev,'Swallow');dropStock(c);return ok?undefined:null},
 wish:c=>{const k=slotOf(c.p);c.sd.wish??=[];if(c.sd.wish[k])return false;c.sd.wish[k]={hp:Math.floor(c.m.maxhp/2),t:c.S.turn+1,n:N(c.m)};c.say(`${N(c.m)} made a wish!`)},
 healingwish:c=>lastGift(c,'heal'),lunardance:c=>lastGift(c,'lunar'),
 batonpass:c=>askSwitch(c.S,c.p,'pass')?undefined:false,teleport:c=>askSwitch(c.S,c.p,'out')?undefined:false,
 chillyreception:c=>{c.say(`${N(c.m)} is preparing to tell a chillingly bad joke!`,'x');const w=c.S.weather.k!=='snow'&&setWeather(c.S,'snow',c.ev,null);if(w&&!c.S.cfg.v11)rockTurns(c.S,c.m);return askSwitch(c.S,c.p,'out')||w?undefined:false},
 shedtail:c=>{const{S,p,m,ev}=c,cost=Math.ceil(m.maxhp/2);if(m.v.sub||m.hp<=cost||!benchOK(S,p))return false;dmgHP(S,p,cost,ev);m.v.shed=Math.floor(m.maxhp/4);c.say(`${N(m)} shed its tail to create a decoy!`);askSwitch(S,p,'shed')},
 revivalblessing:c=>{if(c.S.wait||!c.sd.team.some(x=>x.fainted))return false;c.S.wait={p:c.p,kind:'revive'}},
 ingrain:c=>{if(c.m.v.ingrain)return false;c.m.v.ingrain=1;delete c.m.v.magnet;c.say(`${N(c.m)} planted its roots!`)},
 aquaring:c=>{if(c.m.v.aqua)return false;c.m.v.aqua=1;c.say(`${N(c.m)} surrounded itself with a veil of water!`)},
 magnetrise:c=>{const v=c.m.v;if(v.magnet||v.ingrain||v.smack||c.S.grav)return false;v.magnet=5;c.say(`${N(c.m)} levitated with electromagnetism!`)},
 magiccoat:c=>{c.m.v.coat=1;c.say(`${N(c.m)} shrouded itself with Magic Coat!`)},snatch:c=>{c.m.v.snatch=1;c.say(`${N(c.m)} is waiting for a target to make a move!`)},
 imprison:c=>{if(c.m.v.impr)return false;c.m.v.impr=1;c.say(`${N(c.m)} sealed any moves its opponents share with it!`)},
 recycle:c=>{if(c.m.it!=='none'||!c.m.lastItem)return false;const it=c.m.lastItem;c.m.lastItem=null;c.m.lastBerry=null;c.say(`${N(c.m)} found one ${itemName(c.m,it)}!`);giveItem(c.S,c.p,it,c.ev)},
 powertrick:c=>{const{m}=c;m.stBack??=[...m.st];[m.st[1],m.st[2]]=[m.st[2],m.st[1]];m.v.ptrick=!m.v.ptrick;c.say(`${N(m)} switched its Attack and Defense!`)},
 get powershift(){return this.powertrick},
 growth:c=>{const n=wkFor(c.S,c.m)==='sun'?2:1;return boost(c.S,c.p,{atk:n,spa:n},c.ev)?undefined:null},
 howl:c=>{let any=false;const mb=breaker(c.m,c.mv);for(const q of onField(c)){if(q!==c.p&&act(c.S,q).ability==='soundproof'&&!mb)continue;any=boost(c.S,q,{atk:1},c.ev)||any}return any?undefined:null},
 magneticflux:c=>plusMinus(c,{def:1,spd:1}),gearup:c=>plusMinus(c,{atk:1,spa:1}),
 rototiller:c=>{let any=false;for(const q of actives(c.S)){const x=act(c.S,q);if(x.ty.includes(4)&&grounded(x,c.S))any=boost(c.S,q,{atk:1,spa:1},c.ev)||any}return any},
 flowershield:c=>{let any=false;for(const q of actives(c.S))if(act(c.S,q).ty.includes(4))any=boost(c.S,q,{def:1},c.ev)||any;return any},
 stuffcheeks:c=>{if(!isBerry(held(c.S,c.m)))return false;if(!boost(c.S,c.p,{def:2},c.ev))return null;eatBerry(c.S,c.p,c.ev)},
 teatime:c=>{const l=actives(c.S).filter(q=>isBerry(act(c.S,q).it)&&!act(c.S,q).semi);if(!l.length)return false;c.say('It\'s teatime! Everyone dug in to their Berries!','x');for(const q of l)eatBerry(c.S,q,c.ev)},
 courtchange:c=>{const[a,b]=c.S.sides,KS=['tw','mist','safe','lucky','fire','rainbow','swamp'];if(![a,b].some(x=>Object.values(x.hz).some(v=>v)||Object.values(x.scr).some(v=>v)||KS.some(k=>x[k])))return false;for(const k of ['hz','scr','tw','mist','safe','lucky','fire','rainbow','swamp'])[a[k],b[k]]=[b[k],a[k]];c.say(`${N(c.m)} swapped the battle effects affecting each side of the field!`,'x')},
 tidyup:c=>{const{S}=c;let any=false;for(const s of[0,1])any=clearHazards(S,s)||any;for(const q of actives(S))if(act(S,q).v.sub){breakSub(S,q,c.ev);any=true}if(any)c.say('Tidying up complete!','x');return boost(S,c.p,{atk:1,spe:1},c.ev)||any?undefined:null},
 allyswitch:c=>{const{S,sd,p,s}=c,k=slotOf(p),to=S.n===3&&k===1?-1:k===0?S.n-1:0,q=posOf(s,to);const n=c.m.swapT===S.turn-1?(c.m.swapN||0)+1:0;if(S.n<2||to<0||to===k||!live(S,q)||n&&rnd(S)>=3**-n)return false;
  c.m.swapT=S.turn;c.m.swapN=n;[sd.on[k],sd.on[to]]=[sd.on[to],sd.on[k]];for(const x of S.q||[])if(x.p===p||x.p===q)x.p=x.p===p?q:p;if(S.moved)[S.moved[p],S.moved[q]]=[S.moved[q],S.moved[p]];
  for(const x of[p,q]){const m=act(S,x);c.ev.push({k:'form',s:x,sp:m.ill?m.ill.sp:m.sp,name:N(m),ty:m.ty,hp:m.hp,max:m.maxhp,st:m.status})}c.say(`${N(act(S,q))} and ${N(act(S,p))} switched places!`,'x')},
 celebrate:c=>{c.say('Congratulations!','x')},happyhour:c=>{c.say('Everyone is caught up in the happy atmosphere!','x')},
 splash:c=>{c.say('But nothing happened!','x')},
 perishsong:c=>{let any=false;const mb=breaker(c.m,c.mv);for(const q of actives(c.S)){const x=act(c.S,q);if(q!==c.p&&x.semi&&c.m.ability!=='noguard'&&x.ability!=='noguard'){c.ev.push({k:'miss',s:q,name:N(x)});any=true;continue}
  if(x.ability==='soundproof'&&q!==c.p&&!mb){any=true;continue}if(!x.perish){x.perish=4;any=true}}if(!any)return false;c.say('All Pokémon that heard the song will faint in three turns!','x')},
 followme:c=>follow(c),ragepowder:c=>follow(c),
 tailwind:c=>{if(c.sd.tw)return false;c.sd.tw=4;c.say(`A roaring tailwind blows behind ${c.sd.name}'s team!`,'x');for(const q of onField(c)){const x=act(c.S,q);if(x.ability==='windrider')boost(c.S,q,{atk:1},c.ev);if(x.ability==='windpower')x.charged=true}},
 moonlight:byWeather,synthesis:byWeather,morningsun:byWeather,shoreup:c=>healPart(c,modHP(c.m.maxhp,wk(c.S)==='sand'?.667:.5)),
 roost:c=>{const r=healPart(c,Math.round(c.m.maxhp/2));if(r===undefined&&c.m.ty.includes(9)){c.m.v.roost=c.m.ty;const l=c.m.ty.filter(t=>t!==9);c.m.ty=l.length?l:[0]}return r}
};
// What a stat-raising move also does.
const EXTRA={defensecurl:m=>{m.v.curl=1},minimize:m=>{m.v.mini=1},charge:m=>{m.charged=true},autotomize:m=>{m.v.light=(m.v.light||0)+1000}};
function follow(c){if(c.S.n<2)return false;c.sd.follow=c.sd.on[slotOf(c.p)];c.sd.followPowder=!!c.mv.e.powder;c.say(`${N(c.m)} became the center of attention!`)}
function teamCure(c,immune,text){c.say(text,'x');let any=false;c.sd.team.forEach((x,i)=>{const k=c.sd.on.indexOf(i);
  // Active partners: the immune ability blocks the cure; Aromatherapy and Sparkly Swirl (not Heal Bell) skip a partner behind a substitute.
  if(x!==c.m&&k>=0){if(immune&&(x.ability===immune||x.ability==='goodasgold'))return;if(immune!=='soundproof'&&x.v.sub&&c.m.ability!=='infiltrator')return}
  any=cureMon(c.S,c.s,i,c.ev)||any});return any}
function teamHeal(c,cure){let any=false;for(const q of onField(c)){const x=act(c.S,q);if(heal(c.S,q,cure?modHP(x.maxhp,.25):Math.round(x.maxhp/4),c.ev,c.mv.n))any=true;if(cure&&x.status){gone(c.S,q,c.ev);any=true}}return any}
function dropStock(c){const st=c.m.v.stock;if(!st)return;delete c.m.v.stock;const b={};if(st.def)b.def=-st.def;if(st.spd)b.spd=-st.spd;if(Object.keys(b).length)boost(c.S,c.p,b,c.ev,false,null,{raw:true})}
function lastGift(c,kind){if(!bench(c.S,c.s).length)return false;c.sd.hw??=[];c.sd.hw[slotOf(c.p)]=kind;sacrifice(c.S,c.p,c.ev)}
function breakSub(S,q,ev){const d=act(S,q);delete d.v.sub;ev.push({k:'sub',s:q,on:false});ev.push({k:'msg',s:`${N(d)}'s substitute faded!`,c:'x'})}

// ---------- status moves aimed at a Pokémon ----------
// c also has q (target's position), d (target), ally (is it on the user's side?).
const swapBoosts=(c,ks)=>{for(const k of ks)[c.m.bo[k],c.d.bo[k]]=[c.d.bo[k],c.m.bo[k]]};
const avgStats=(c,ks)=>{const{m,d}=c;for(const i of ks){m.stBack??=[...m.st];d.stBack??=[...d.st];const v=Math.floor((m.st[i]+d.st[i])/2);m.st[i]=v;d.st[i]=v}};
const onlyType=(c,t)=>{if(c.d.ty.length===1&&c.d.ty[0]===t||['Arceus','Silvally'].some(n=>spName(c.d).startsWith(n)))return false;setTypes(c.d,[t]);c.say(`${N(c.d)} became the ${TY[t]} type!`,col(c.q))};
// Trick-or-Treat and Forest's Curse add one type; a newer one replaces the type added before.
const alsoType=(c,t)=>{if(c.d.ty.includes(t))return false;const base=c.d.v.added!=null?c.d.ty.filter(x=>x!==c.d.v.added):c.d.ty;setTypes(c.d,[...base,t]);c.d.v.added=t;c.say(`The ${TY[t]} type was added to ${N(c.d)}!`,col(c.q))};
const veiled=c=>[c.d,...allies(c.S,c.q).map(x=>act(c.S,x))].some(x=>x.ability==='aromaveil'&&!breaker(c.m,c.mv));
const lockOn=c=>{if(c.m.v.aim)return false;c.m.v.aim={...refOf(c.S,c.q),left:2};c.say(`${N(c.m)} took aim at ${N(c.d)}!`)};
const swapItems=c=>{const{S,p,q,m,d}=c;if(d.ability==='stickyhold'&&!breaker(m,c.mv)||m.it==='none'&&d.it==='none')return false;if(!S.cfg.v10&&[m,d].some(x=>boundItem(x,m.it)||boundItem(x,d.it)))return false;const a=m.it,b=d.it;m.it=d.it='none';c.say(`${N(m)} switched items with its target!`);
 m.unburden=b==='none'&&a!=='none'&&m.ability==='unburden';d.unburden=a==='none'&&b!=='none'&&d.ability==='unburden';if(b!=='none'){c.say(`${N(m)} obtained one ${itemName(m,b)}.`);giveItem(S,p,b,c.ev)}if(a!=='none'){c.say(`${N(d)} obtained one ${itemName(d,a)}.`,col(q));giveItem(S,q,a,c.ev)}};
const seeThrough=(c,k)=>{if(c.d.v.fore||c.d.v.miracle)return false;c.d.v[k]=1;c.say(`${N(c.d)} was identified!`,col(c.q))};
const TGT={
 leechseed:c=>{if(c.d.ty.includes(4))return c.none();if(c.d.v.seed)return false;c.d.v.seed={p:c.p};c.say(`${N(c.d)} was seeded!`,col(c.q))},
 mimic:c=>{const{m,d}=c,id=d.lastId,i=m.mv.findIndex(x=>MV[x].key==='mimic');if(id==null||id<0||i<0||m.original||m.mv.includes(id)||(MV[id].e.no||'').includes('m'))return false;m.mvBack??={mv:[...m.mv],pp:m.pp};m.mv=m.mv.map((x,j)=>j===i?id:x);m.mimPP=m.pp[i];m.pp=m.pp.map((x,j)=>j===i?MV[id].pp:x);c.say(`${N(m)} learned ${MV[id].n}!`)},
 sketch:c=>{const{m,d}=c,id=d.lastId,i=m.mv.findIndex(x=>MV[x].key==='sketch');if(id==null||id<0||i<0||m.original||m.mv.includes(id)||(MV[id].e.no||'').includes('k'))return false;m.mv=m.mv.map((x,j)=>j===i?id:x);m.pp=m.pp.map((x,j)=>j===i?MV[id].pp:x);c.say(`${N(m)} sketched ${MV[id].n}!`)},
 transform:c=>transformInto(c.m,c.d,c.ev,c.S,c.p)?undefined:false,
 mirrormove:c=>{const l=lastMove(c.d);return!l||(l.e.no||'').includes('r')?false:callMove(c,l.id,c.q)},
 naturepower:c=>callMove(c,moveByKey.get({electric:'thunderbolt',grassy:'energyball',misty:'moonblast',psychic:'psychic'}[c.S.terrain.k]||'triattack').id,c.q),
 mefirst:c=>{const x=willMove(c.S,c.q),l=x&&actMove(c.d,x.a);if(!l||l.c==='X'||l.id<0||(l.e.no||'').includes('f'))return false;useMove(c.S,c.p,{k:'move',i:-2,id:l.id,t:c.q,first15:true},c.ev,{by:'mefirst'})},
 spiderweb:c=>trap(c.S,c.p,c.q,c.ev),meanlook:c=>trap(c.S,c.p,c.q,c.ev),block:c=>trap(c.S,c.p,c.q,c.ev),
 octolock:c=>{if(c.d.ty.includes(13)||c.d.v.octo)return false;c.d.v.octo=refOf(c.S,c.p);c.say(`${N(c.d)} can no longer escape because of Octolock!`,col(c.q))},
 mindreader:lockOn,lockon:lockOn,
 nightmare:c=>{if(!asleep(c.d)||c.d.v.night)return false;c.d.v.night=1;c.say(`${N(c.d)} began having a nightmare!`,col(c.q))},
 curse:c=>{if(c.d.v.curse)return false;dmgHP(c.S,c.p,Math.max(1,Math.floor(c.m.maxhp/2)),c.ev);c.d.v.curse=1;c.say(`${N(c.m)} cut its own HP and put a curse on ${N(c.d)}!`);faintCheck(c.S,c.ev,null)},
 conversion2:c=>{const l=c.d.lastUse!=null&&c.d.lastUse>=0?MV[c.d.lastUse]:null;if(!l)return false;const o=TY.map((_,t)=>t).filter(t=>!c.m.ty.includes(t)&&CH[l.t][t]<1);if(!o.length)return false;const t=o[ri(c.S,o.length)];setTypes(c.m,[t]);c.say(`${N(c.m)} became the ${TY[t]} type!`)},
 spite:c=>losePP(c.S,c.q,4,c.ev),
 foresight:c=>seeThrough(c,'fore'),odorsleuth:c=>seeThrough(c,'fore'),miracleeye:c=>seeThrough(c,'miracle'),
 painsplit:c=>{const{S,p,q,m,d,ev}=c,v=Math.max(1,Math.floor((m.hp+d.hp)/2));for(const[x,y]of[[q,d],[p,m]]){y.hp=Math.min(y.maxhp,v);ev.push({k:'hp',s:x,hp:y.hp,max:y.maxhp})}c.say('The battlers shared their pain!','x');berryCheck(S,q,ev);berryCheck(S,p,ev)},
 encore:c=>{const{S,d,q}=c,i=d.lastMv,l=i>=0?MV[d.mv[i]]:null;if(!l||d.v.enc||d.pp[i]<=0||(l.e.no||'').includes('e')||veiled(c))return false;const w=willMove(S,q);d.v.enc={i,left:w?3:4};if(w&&!w.a.forced){w.a.i=i;delete w.a.id}c.say(`${N(d)} must do an encore!`,col(q))},
 disable:c=>veiled(c)?false:disable(c.S,c.q,c.d.lastMv,c.ev,false,breaker(c.m,c.mv)),
 torment:c=>{if(c.d.v.torm||veiled(c))return false;c.d.v.torm=1;c.say(`${N(c.d)} was subjected to torment!`,col(c.q))},
 taunt:c=>{const{d}=c;if(d.v.taunt||veiled(c))return false;if(d.ability==='oblivious'&&!breaker(c.m,c.mv))return c.none();d.v.taunt=willMove(c.S,c.q)||d.swapped?3:4;c.say(`${N(d)} fell for the taunt!`,col(c.q))},
 psychup:c=>{c.m.bo={...c.d.bo};for(const k of['focus','cheer','laser']){delete c.m.v[k];if(c.d.v[k])c.m.v[k]=c.d.v[k]}c.say(`${N(c.m)} copied ${N(c.d)}'s stat changes!`)},
 trick:swapItems,switcheroo:swapItems,
 bestow:c=>{if(c.d.it!=='none'||c.m.it==='none')return false;const it=takeItem(c.S,c.p,c.p);c.say(`${N(c.d)} received ${itemName(c.d,it)} from ${N(c.m)}!`,col(c.q));giveItem(c.S,c.q,it,c.ev)},
 corrosivegas:c=>{const it=takeItem(c.S,c.q,c.p);if(!it)return false;c.say(`${N(c.m)} corroded ${N(c.d)}'s ${itemName(c.d,it)}!`,'x')},
 roleplay:c=>{const{m,d}=c,b=realAb(d);if(!b||b===realAb(m)||CANT_COPY.has(b)||CANT_SUPPRESS.has(realAb(m)))return false;c.say(`${N(m)} copied ${N(d)}'s ${ABILITY(b)}!`);setAb(c.S,c.p,b,c.ev)},
 doodle:c=>{const{d,S}=c,b=realAb(d);if(!b||CANT_COPY.has(b))return false;let any=false;for(const q of onField(c)){const x=act(S,q);if(realAb(x)===b||CANT_SUPPRESS.has(realAb(x)))continue;c.say(`${N(x)} copied ${N(d)}'s ${ABILITY(b)}!`);setAb(S,q,b,c.ev);any=true}return any},
 skillswap:c=>{const{m,d,S}=c,a=realAb(m),b=realAb(d);if(!a||!b||CANT_SWAP.has(a)||CANT_SWAP.has(b))return false;c.say(`${N(m)} swapped abilities with its target!`);setAb(S,c.p,b,c.ev);if(!d.fainted&&live(S,c.q))setAb(S,c.q,a,c.ev)},
 simplebeam:c=>{if(CANT_SUPPRESS.has(realAb(c.d))||['simple','truant'].includes(realAb(c.d)))return false;c.say(`${N(c.d)} acquired Simple!`,col(c.q));setAb(c.S,c.q,'simple',c.ev)},
 worryseed:c=>{if(CANT_SUPPRESS.has(realAb(c.d))||['insomnia','truant'].includes(realAb(c.d)))return false;c.say(`${N(c.d)} acquired Insomnia!`,col(c.q));setAb(c.S,c.q,'insomnia',c.ev)},
 entrainment:c=>{const a=realAb(c.m),b=realAb(c.d);if(!a||CANT_SUPPRESS.has(b)||b==='truant'||a===b||CANT_COPY.has(a))return false;c.say(`${N(c.d)} acquired ${ABILITY(a)}!`,col(c.q));setAb(c.S,c.q,a,c.ev)},
 gastroacid:c=>{const b=realAb(c.d);if(!b||CANT_SUPPRESS.has(b))return false;c.say(`${N(c.d)}'s Ability was suppressed!`,col(c.q));setAb(c.S,c.q,'',c.ev);c.d.v.gastro=1},
 yawn:c=>{const{S,q,d}=c;if(d.v.yawn||d.status||guarded(S,q,c.m)||!canStatus(S,q,'slp',c.m,{mb:breaker(c.m,c.mv),yawn:true}))return false;d.v.yawn=2;c.say(`${N(d)} grew drowsy!`,col(q))},
 healpulse:c=>giveHP(c,c.m.ability==='megalauncher'?modHP(c.d.maxhp,.75):Math.ceil(c.d.maxhp/2)),floralhealing:c=>giveHP(c,c.S.terrain.k==='grassy'?modHP(c.d.maxhp,.667):Math.ceil(c.d.maxhp/2)),
 purify:c=>{if(!c.d.status)return false;gone(c.S,c.q,c.ev);c.say(`${N(c.d)}'s status was cured!`,col(c.q));heal(c.S,c.p,Math.ceil(c.m.maxhp/2),c.ev,'Purify')},
 psychoshift:c=>{const st=c.m.status;if(!st||!setStatus(c.S,c.q,st,c.ev,c.m))return false;gone(c.S,c.p,c.ev)},
 embargo:c=>{if(c.d.v.emb)return false;c.d.v.emb=5;c.say(`${N(c.d)} can't use items anymore!`,col(c.q))},
 healblock:c=>{if(c.d.v.healb||veiled(c))return false;c.d.v.healb=5;c.say(`${N(c.d)} was prevented from healing!`,col(c.q))},
 powerswap:c=>{swapBoosts(c,['atk','spa']);c.say(`${N(c.m)} switched all changes to its Attack and Sp. Atk with its target!`)},
 guardswap:c=>{swapBoosts(c,['def','spd']);c.say(`${N(c.m)} switched all changes to its Defense and Sp. Def with its target!`)},
 heartswap:c=>{swapBoosts(c,Object.keys(c.m.bo));c.say(`${N(c.m)} switched stat changes with its target!`)},
 powersplit:c=>{avgStats(c,[1,3]);c.say(`${N(c.m)} shared its power with the target!`)},guardsplit:c=>{avgStats(c,[2,4]);c.say(`${N(c.m)} shared its guard with the target!`)},
 speedswap:c=>{const{m,d}=c;m.stBack??=[...m.st];d.stBack??=[...d.st];[m.st[5],d.st[5]]=[d.st[5],m.st[5]];c.say(`${N(m)} switched Speed with its target!`)},
 soak:c=>onlyType(c,2),magicpowder:c=>onlyType(c,10),trickortreat:c=>alsoType(c,13),forestscurse:c=>alsoType(c,4),
 reflecttype:c=>{const l=c.d.ty.filter(t=>t>=0);if(!l.length||['Arceus','Silvally'].some(n=>spName(c.m).startsWith(n)))return false;setTypes(c.m,l);c.say(`${N(c.m)}'s type became the same as ${N(c.d)}'s type!`)},
 topsyturvy:c=>{if(!Object.values(c.d.bo).some(v=>v))return false;for(const k in c.d.bo)c.d.bo[k]=-c.d.bo[k]||0;c.say(`${N(c.d)}'s stat changes were all reversed!`,col(c.q))},
 venomdrench:c=>PSN.includes(c.d.status)?boost(c.S,c.q,{atk:-1,spa:-1,spe:-1},c.ev,true,c.p)?undefined:null:false,
 powder:c=>{c.d.v.powder=1;c.say(`${N(c.d)} is covered in powder!`,col(c.q))},
 electrify:c=>{if(!willMove(c.S,c.q))return false;c.d.v.elec=1;c.say(`${N(c.d)}'s moves have been electrified!`,col(c.q))},
 strengthsap:c=>{const{S,p,q,d,ev}=c;if(d.bo.atk<=-6)return false;const n=Math.floor(d.st[1]*stage(d.bo.atk)),ok=boost(S,q,{atk:-1},ev,true,p);if(d.ability==='liquidooze'){chip(S,p,n,ev);return}return heal(S,p,n,ev,'Strength Sap')||ok?undefined:null},
 spotlight:c=>{if(c.S.n<2)return false;const sd=c.S.sides[sideOf(c.q)];sd.follow=sd.on[slotOf(c.q)];sd.followPowder=false;c.say(`${N(c.d)} became the center of attention!`,col(c.q))},
 afteryou:c=>{const x=willMove(c.S,c.q);if(c.S.n<2||!x)return false;x.pin=1;c.say(`${N(c.d)} took the kind offer!`,col(c.q))},
 quash:c=>{const x=willMove(c.S,c.q);if(c.S.n<2||!x)return false;x.pin=-1;c.say(`${N(c.d)}'s move was postponed!`,col(c.q))},
 instruct:c=>{const{S,q,d}=c,i=d.lastMv,l=i>=0?MV[d.mv[i]]:null;if(!l||d.pp[i]<=0||(l.e.no||'').includes('i')||l.e.two||l.e.rest||forced(d)||d.v.focusing||d.v.beak||d.v.shell)return false;c.say(`${N(d)} followed ${N(c.m)}'s instructions!`,col(q));S.q.unshift({p:q,i:S.sides[sideOf(q)].on[slotOf(q)],a:{k:'move',i,t:d.lastAim},pri:99,v:0,r:0,pin:2})},
 telekinesis:c=>{const{d,S}=c;if(S.grav||d.v.tele||d.v.smack||d.v.ingrain||/^(Diglett|Dugtrio|Sandygast|Palossand|Gengar-Mega)/.test(spName(d)))return false;d.v.tele=3;c.say(`${N(d)} was hurled into the air!`,col(c.q))},
 acupressure:c=>{const l=Object.keys(c.d.bo).filter(k=>c.d.bo[k]<6);return l.length?boost(c.S,c.q,{[l[ri(c.S,l.length)]]:2},c.ev):false},
 dragoncheer:c=>{if(c.d.v.focus||c.d.v.cheer)return false;c.d.v.cheer=c.d.ty.includes(14)?2:1;c.say(`${N(c.d)} is getting pumped!`,col(c.q))},
 helpinghand:c=>{c.d.help=(c.d.help||0)+1;c.say(`${N(c.m)} is ready to help ${N(c.d)}!`)},
 holdhands:c=>{c.say(`${N(c.m)} and ${N(c.d)} held hands!`)},
 defog:c=>{const{S,ev,d,q}=c;let any=d.v.sub?false:boost(S,q,{eva:-1},ev,true,c.p);const t=S.sides[sideOf(q)];if(Object.values(t.scr).some(x=>x)||t.mist||t.safe){t.scr={reflect:0,light:0,veil:0};t.mist=0;t.safe=0;any=true}
  for(const s of[0,1])if(clearHazards(S,s))any=true;if(any)c.say('A sweeping gale blows through the field!','x');return clearTerrain(S,ev)||any?undefined:null},
 partingshot:c=>{const ok=boost(c.S,c.q,{atk:-1,spa:-1},c.ev,true,c.p);if(ok||c.d.ability==='mirrorarmor')askSwitch(c.S,c.p,'out');return ok?undefined:null},
 memento:c=>{boost(c.S,c.q,{atk:-2,spa:-2},c.ev,true,c.p);sacrifice(c.S,c.p,c.ev)},
 tarshot:c=>{const ok=boost(c.S,c.q,{spe:-1},c.ev,true,c.p);if(c.d.v.tar)return ok?undefined:null;c.d.v.tar=1;c.say(`${N(c.d)} became weaker to fire!`,col(c.q))},
 captivate:c=>{const{m,d}=c;if(m.g==='N'||d.g==='N'||m.g===d.g||d.ability==='oblivious'&&!breaker(m,c.mv))return c.none();return boost(c.S,c.q,{spa:-2},c.ev,true,c.p)?undefined:null}
};
function giveHP(c,amt){if(c.d.hp>=c.d.maxhp){c.say(`${N(c.d)}'s HP is already full!`,'x');return null}return heal(c.S,c.q,amt,c.ev,c.mv.n)?undefined:false}

// ---------- conditions a move needs before it can work ----------
// Returning false makes the move fail; a string is shown instead of "But it failed!".
const unmoved=c=>{const x=willMove(c.S,c.tgts[0]);return x?actMove(act(c.S,c.tgts[0]),x.a):null};
const TRY={
 fakeout:c=>!c.m.acts,firstimpression:c=>!c.m.acts,
 suckerpunch:c=>{const l=unmoved(c);return!!l&&(l.c!=='X'||l.key==='mefirst')&&!act(c.S,c.tgts[0]).recharging},
 upperhand:c=>{const l=unmoved(c);return!!l&&l.c!=='X'&&priority(act(c.S,c.tgts[0]),l,c.S)>0},
 poltergeist:c=>act(c.S,c.tgts[0]).it!=='none',
 snore:c=>asleep(c.m),spitup:c=>!!c.m.v.stock?.n,belch:c=>!!c.m.ate,
 lastresort:c=>{const o=c.m.mv.filter(id=>id!==c.mv.id);return o.length>0&&c.m.mv.includes(c.mv.id)&&o.every(id=>(c.m.usedMv||[]).includes(id))},
 fling:c=>!!flingPow(c.S,c.m),naturalgift:c=>!!GIFT[held(c.S,c.m)],
 steelroller:c=>!!c.S.terrain.k,burnup:c=>c.m.ty.includes(1),doubleshock:c=>c.m.ty.includes(3),
 hyperspacefury:c=>spName(c.m)==='Hoopa-Unbound'||`But ${N(c.m)} can't use the move!`,darkvoid:c=>spName(c.m).startsWith('Darkrai')||c.by==='bounce'||`But ${N(c.m)} can't use the move!`,aurawheel:c=>spName(c.m).startsWith('Morpeko')||`But ${N(c.m)} can't use the move!`,
 counter:c=>!!c.m.hitBy?.P,mirrorcoat:c=>!!c.m.hitBy?.S,metalburst:c=>!!c.m.hitBy?.A,comeuppance:c=>!!c.m.hitBy?.A,
 shelltrap:c=>c.m.v.shell===2||`${N(c.m)}'s shell trap didn't work!`,
 futuresight:c=>!S_FUT(c),doomdesire:c=>!S_FUT(c)
};
TRY.thunderclap=TRY.suckerpunch;
// Checks a self-targeting move makes before Snatch (or Protean) can act on it.
const SELF_TRY={auroraveil:c=>wk(c.S)==='snow',clangoroussoul:c=>c.m.hp>c.m.maxhp*33/100&&c.m.maxhp>1,filletaway:c=>c.m.hp>c.m.maxhp/2&&c.m.maxhp>1,magnetrise:c=>!c.m.v.smack&&!c.m.v.ingrain&&!c.S.grav,
 noretreat:c=>!c.m.v.noret,rest:c=>!asleep(c.m)&&c.m.hp<c.m.maxhp,stockpile:c=>(c.m.v.stock?.n||0)<3,stuffcheeks:c=>isBerry(held(c.S,c.m)),swallow:c=>!!c.m.v.stock?.n,
 wideguard:c=>someoneActs(c.S),quickguard:c=>someoneActs(c.S),matblock:c=>!c.m.acts&&someoneActs(c.S)};
// Fire + Water make Water, Fire + Grass make Fire, Grass + Water make Grass.
const pledgeType=(x,y)=>{const l=[x,y].sort().join();return l==='firepledge,waterpledge'?2:l==='firepledge,grasspledge'?1:4};
// Gulp Missile: Cramorant catches prey with Surf or on the way down from Dive.
function gulp(S,p,ev){const m=act(S,p);if(m.ability==='gulpmissile'&&spName(m)==='Cramorant'&&!m.original&&!m.fainted)formChange(S,p,m.hp*2<=m.maxhp?'Cramorant-Gorging':'Cramorant-Gulping',ev)}
const S_FUT=c=>c.S.sides[sideOf(c.tgts[0])].fut?.[slotOf(c.tgts[0])];

// ---------- extra effects of attacks ----------
// SEC: added effects (Shield Dust and Sheer Force stop them). HIT: part of the hit itself. Both run when the attack connects with the Pokémon.
const anyStatus=(c,l)=>setStatus(c.S,c.q,l[ri(c.S,l.length)],c.ev,c.m);
const SEC={
 triattack:[20,c=>anyStatus(c,['brn','par','frz'])],direclaw:[50,c=>anyStatus(c,['psn','par','slp'])],
 spiritshackle:[100,c=>trap(c.S,c.p,c.q,c.ev)],anchorshot:[100,c=>trap(c.S,c.p,c.q,c.ev)],
 throatchop:[100,c=>{if(!c.d.v.throat){c.d.v.throat=2;c.say(`The effects of Throat Chop prevent ${N(c.d)} from using certain moves!`,'x')}}],
 psychicnoise:[100,c=>{if(!c.d.v.healb&&!veiled(c)){c.d.v.healb=2;c.say(`${N(c.d)} was prevented from healing!`,col(c.q))}}],
 saltcure:[100,c=>{if(!c.d.v.salt){c.d.v.salt=1;c.say(`${N(c.d)} is being salt cured!`,col(c.q))}}],
 syrupbomb:[100,c=>{if(!c.d.v.syrup){c.d.v.syrup={...refOf(c.S,c.p),left:3};c.say(`${N(c.d)} got covered in sticky candy syrup!`,col(c.q))}}],
 burningjealousy:[100,c=>{if(c.d.raised)setStatus(c.S,c.q,'brn',c.ev,c.m)}],alluringvoice:[100,c=>{if(c.d.raised)confuse(c.S,c.q,c.ev)}],
 eeriespell:[100,c=>losePP(c.S,c.q,3,c.ev)],
 secretpower:[30,c=>{const T=c.S.terrain.k;if(T==='electric')setStatus(c.S,c.q,'par',c.ev,c.m);else if(T==='grassy')setStatus(c.S,c.q,'slp',c.ev,c.m);else if(T)boost(c.S,c.q,T==='misty'?{spa:-1}:{spe:-1},c.ev,true,c.p)}]
};
const steal=c=>{const{S,p,q,m,d}=c;if(m.it!=='none'||m.hp<=0)return;const it=takeItem(S,q,p);if(!it)return;c.say(`${N(m)} stole ${N(d)}'s ${itemName(d,it)}!`);giveItem(S,p,it,c.ev)};
const munch=c=>{const{S,p,q,m,d}=c;if(m.hp<=0||!isBerry(d.it))return;const it=takeItem(S,q,p);if(!it)return;c.say(`${N(m)} stole and ate its target's ${itemName(d,it)}!`);eatBerry(S,p,c.ev,it,true)};
const ground=c=>{const{S,q,d}=c;if(d.v.smack||S.grav)return;const up=d.semi==='air',fl=d.ty.includes(9)||d.ability==='levitate'||d.ability==='eelevate'||d.v.magnet||d.v.tele;if(!up&&!fl)return;d.v.smack=1;delete d.v.magnet;delete d.v.tele;
 if(up){d.semi=null;endForced(d);S.q=S.q?.filter(x=>x.p!==q);c.ev.push({k:'land',s:q})}c.say(`${N(d)} fell straight down!`,col(q))};
const HIT={
 thief:steal,covet:steal,bugbite:munch,pluck:munch,
 incinerate:c=>{if(isBerry(c.d.it)){const it=takeItem(c.S,c.q,c.p);if(it)c.say(`${N(c.d)}'s ${itemName(c.d,it)} was burned up!`,'x')}},
 knockoff:c=>{if(c.m.hp<=0)return;const it=takeItem(c.S,c.q,c.p);if(it)c.say(`${N(c.m)} knocked off ${N(c.d)}'s ${itemName(c.d,it)}!`,'x')},
 clearsmog:c=>{clearBoosts(c.d);c.say(`${N(c.d)}'s stat changes were removed!`,'x')},
 freezyfrost:c=>{for(const q of actives(c.S))clearBoosts(act(c.S,q));c.say('All stat changes were eliminated!','x')},
 flameburst:c=>{for(const q of allies(c.S,c.q,true))if(chip(c.S,q,act(c.S,q).maxhp/16,c.ev))c.say(`The bursting flame hit ${N(act(c.S,q))}!`,'x')},
 smellingsalts:c=>{if(c.d.status==='par'){gone(c.S,c.q,c.ev);c.say(`${N(c.d)} was cured of paralysis!`,'x')}},wakeupslap:c=>{if(c.d.status==='slp'){gone(c.S,c.q,c.ev);c.say(`${N(c.d)} woke up!`,'x')}},
 sparklingaria:c=>{if(c.d.status==='brn'&&!c.noExtra&&(c.spread||(c.d.ability!=='shielddust'||breaker(c.m,c.mv))&&held(c.S,c.d)!=='cloak')){gone(c.S,c.q,c.ev);c.say(`${N(c.d)}'s burn was healed!`,'x')}},
 smackdown:ground,thousandarrows:ground,thousandwaves:c=>trap(c.S,c.p,c.q,c.ev),
 jawlock:c=>{if(!c.m.v.trap&&!c.d.v.trap&&!c.m.ty.includes(13)&&!c.d.ty.includes(13)&&c.d.hp>0&&c.m.hp>0){c.d.v.trap=refOf(c.S,c.p);c.m.v.trap=refOf(c.S,c.q);c.say('Neither Pokémon can run away!','x')}},
 sappyseed:c=>{if(!c.d.ty.includes(4)&&!c.d.v.seed){c.d.v.seed={p:c.p};c.say(`${N(c.d)} was seeded!`,col(c.q))}},
 coreenforcer:c=>{const b=realAb(c.d);if(!willMove(c.S,c.q)&&!c.d.swapped&&b&&!CANT_SUPPRESS.has(b)){c.say(`${N(c.d)}'s Ability was suppressed!`,'x');setAb(c.S,c.q,'',c.ev);c.d.v.gastro=1}}
};
for(const k of['bind','wrap','firespin','clamp','whirlpool','sandtomb','magmastorm','infestation','snaptrap','thundercage'])HIT[k]=c=>squeeze(c.S,c.p,c.q,c.mv,c.ev);
// AFTER: effects on the user or the field once the attack has hit something (a substitute counts).
const spin=c=>{if(c.noExtra)return;const v=c.m.v;if(v.seed){delete v.seed;c.say(`${N(c.m)} was freed from Leech Seed!`)}if(v.bound){c.say(`${N(c.m)} was freed from ${v.bound.n}!`);delete v.bound}if(clearHazards(c.S,c.s))c.say(`${N(c.m)} blew away the hazards on ${c.sd.name}'s side!`)};
const loseType=(c,t)=>{setTypes(c.m,c.m.ty.length>1?c.m.ty.filter(x=>x!==t):[-1]);c.say(`${N(c.m)} ${t===1?'burned itself out':'used up all its electricity'}!`)};
const AFTER={
 rapidspin:spin,mortalspin:spin,
 stoneaxe:c=>{if(!c.noExtra)addHazard(c.S,1-c.s,'rocks',c.ev)},ceaselessedge:c=>{if(!c.noExtra)addHazard(c.S,1-c.s,'spikes',c.ev)},
 icespinner:c=>clearTerrain(c.S,c.ev),steelroller:c=>clearTerrain(c.S,c.ev),
 burnup:c=>loseType(c,1),doubleshock:c=>loseType(c,3),plasmafists:c=>SELF.iondeluge(c),
 glitzyglow:c=>{if(!c.sd.scr.light){c.sd.scr.light=held(c.S,c.m)==='clay'&&!c.S.cfg.v11?8:5;c.say(`Light Screen rises around ${c.sd.name}'s side!`,'x')}},baddybad:c=>{if(!c.sd.scr.reflect){c.sd.scr.reflect=held(c.S,c.m)==='clay'&&!c.S.cfg.v11?8:5;c.say(`Reflect rises around ${c.sd.name}'s side!`,'x')}},
 sparklyswirl:c=>{teamCure(c,'','A soothing aroma wafted through the area!')},
 relicsong:c=>{const n=spName(c.m);if(n.startsWith('Meloetta')&&!c.m.original)formChange(c.S,c.p,n==='Meloetta'?'Meloetta-Pirouette':'Meloetta',c.ev,`${N(c.m)} transformed!`)},
 glaiverush:c=>{c.m.v.glaive=1},rage:c=>{c.m.v.rage=1},
 uproar:c=>{if(!c.m.v.upr){c.m.v.upr={i:c.a.i,id:c.mv.id,left:3};c.say(`${N(c.m)} caused an uproar!`)}for(const q of actives(c.S))if(act(c.S,q).status==='slp'){gone(c.S,q,c.ev);c.say(`${N(act(c.S,q))} woke up in the uproar!`,'x')}},
 orderup:c=>{if(!c.m.commanded)return;const q=allies(c.S,c.p).find(q=>act(c.S,q).cmd),n=q==null?'':spName(act(c.S,q));boost(c.S,c.p,n.includes('Droopy')?{def:1}:n.includes('Stretchy')?{spe:1}:{atk:1},c.ev)}
};

// ---------- forced moves ----------
// A Pokémon in the middle of a move that takes several turns can't choose another one.
function forced(m){if(m.recharging)return{k:'move',i:-1,why:'recharge'};if(m.charge!==-1)return{k:'move',i:m.charge,id:m.chId,t:m.chAim,why:'charge'};
 const l=m.v.lk||m.v.roll||m.v.upr||m.v.bide;return l?{k:'move',i:l.i,id:l.id,t:l.t,why:'lock'}:null}
function endForced(m){m.charge=-1;m.semi=null;delete m.v.lk;delete m.v.roll;delete m.v.bide}
const actMove=(m,a)=>a.id!=null&&a.id>=0?MV[a.id]:a.i<0?STRUGGLE:MV[m.mv[a.i]];
// Why a move can't be chosen right now, or null if it can.
function moveBlock(S,p,i){const m=act(S,p),mv=MV[m.mv[i]],v=m.v,it=held(S,m);
 if(m.pp[i]<=0)return'No PP left';
 if(m.lock>=0&&m.lock!==i&&(CHOICE.has(it)||m.ability==='gorillatactics'))return'Locked by '+(m.ability==='gorillatactics'?'Gorilla Tactics':itemName(m));
 if(v.enc&&v.enc.i!==i)return'Encore';if(m.dis&&m.dis.i===i)return'Disabled';
 if(v.taunt&&mv.c==='X'&&mv.key!=='mefirst')return'Taunted';if(it==='vest'&&mv.c==='X'&&mv.key!=='mefirst')return'Blocked by Assault Vest';
 if(v.torm&&m.lastMv===i)return'Torment';if(mv.e.once&&m.lastMv===i)return'Can\'t be used twice in a row';
 if(v.throat&&mv.e.sound)return'Throat Chop';if(v.healb&&mv.e.hf)return'Heal Block';if(S.grav&&mv.e.gv)return'Gravity';
 if(foes(S,p,false).some(q=>act(S,q).v.impr&&act(S,q).mv.includes(mv.id)))return'Imprison';
 if(mv.key==='belch'&&!m.ate)return'Needs an eaten Berry';if(mv.key==='stuffcheeks'&&!isBerry(it))return'Needs a held Berry';
 return null}

// ---------- using a move ----------
// Everything that can stop a Pokémon before its move even starts, in the official order.
function canAct(S,p,mv,a,ev){const m=act(S,p),v=m.v,say=(t,c=col(p))=>ev.push({k:'msg',s:t,c});
 if(m.recharging){m.recharging=false;say(N(m)+' must recharge.','x');return null}
 if(m.status==='slp'){m.slp-=m.ability==='earlybird'?2:1;if(m.slp<=0){gone(S,p,ev);say(`${N(m)} woke up!`)}else{say(`${N(m)} is fast asleep.`);if(!['snore','sleeptalk'].includes(mv.key))return false}}
 if(m.status==='frz'){if(mv.e.df&&!(mv.key==='burnup'&&!m.ty.includes(1))||rnd(S)<.2){gone(S,p,ev);say(`${N(m)} thawed out!`)}else{say(`${N(m)} is frozen solid!`);return false}}
 // Truant: acts, then loafs around the next turn.
 if(m.ability==='truant'){if(m.loaf){m.loaf=false;say(`${N(m)} is loafing around!`);return false}m.loaf=true}
 if(m.flinch){m.flinch=false;say(`${N(m)} flinched and couldn't move!`);if(m.ability==='steadfast')boost(S,p,{spe:1},ev);return false}
 const no=t=>{say(t,'x');return false},go=forced(m);
 if(mv.id>=0&&!(go&&go.why==='charge')){
  if(m.dis&&a.i===m.dis.i)return no(`${N(m)}'s ${mv.n} is disabled!`);
  if(v.healb&&mv.e.hf)return no(`${N(m)} can't use ${mv.n} because of Heal Block!`);if(v.throat&&mv.e.sound)return no(`${N(m)} can't use ${mv.n} because of Throat Chop!`);
  if(S.grav&&mv.e.gv)return no(`${N(m)} can't use ${mv.n} because of gravity!`);
  if(v.taunt&&mv.c==='X'&&mv.key!=='mefirst')return no(`${N(m)} can't use ${mv.n} after the taunt!`);
  if(foes(S,p,false).some(q=>act(S,q).v.impr&&act(S,q).mv.includes(mv.id)))return no(`${N(m)} can't use its sealed ${mv.n}!`)}
 // Confusion: 1 in 3 chance to hurt itself with a typeless 40-power hit.
 if(m.conf>0){if(--m.conf===0)say(`${N(m)} snapped out of its confusion!`);else{say(`${N(m)} is confused!`);
  if(rnd(S)<.33){const A=Math.floor(m.st[1]*stage(m.bo.atk)),D=Math.max(1,Math.floor(m.st[S.wonder?4:2]*stage(m.bo.def)));let dm=Math.floor(Math.floor(Math.floor(2*S.cfg.lvl/5+2)*40*A/D)/50)+2;dm=Math.max(1,Math.floor(dm*damageRoll(S)/100));
   say(`It hurt itself in its confusion!`);
   if(!m.busted&&!m.original&&m.ability==='disguise'){m.busted=true;say(`${N(m)}'s disguise took the hit and was busted!`);formChange(S,p,'Mimikyu-Busted',ev);chip(S,p,m.maxhp/8,ev)}
   else land(S,-1,p,dm,ev,{mv:{key:'confusion',n:'confusion'}});faintCheck(S,ev,null);return false}}}
 if(m.att){const src=sourceMon(S,m.att);if(stillOut(S,m.att)){say(`${N(m)} is in love with ${N(src)}!`);if(rnd(S)<.5){say(`${N(m)} is immobilized by love!`);return false}}else m.att=null}
 if(m.status==='par'&&rnd(S)<.25){say(`${N(m)} is paralyzed! It can't move!`);return false}
 return true}
// Extra PP lost to Pressure: one for each opponent with it that the move affects.
function pressurePP(S,p,mv,tgts){const l=mv.tg==='L'?foes(S,p,false):tgts.filter(q=>sideOf(q)!==sideOf(p));return l.filter(q=>act(S,q).ability==='pressure').length}

// Uses a move. a.id names a move the Pokémon may not know (Metronome, Dancer, Magic Bounce); o.by says what called it, and then status, PP and choice items don't matter.
function useMove(S,p,a,ev,o={}){const s=sideOf(p),sd=S.sides[s],m=act(S,p);if(!m||m.fainted||m.cmd||a.k!=='move')return;
 const own=!o.by;if(own&&S.moved)S.moved[p]=true;
 let mv=actMove(m,a);const go=own?forced(m):null,again=!!go&&go.why!=='recharge';
 const say=(t,c=col(p))=>ev.push({k:'msg',s:t,c}),fail=()=>say('But it failed!','x');
 // Charge (and Wind Power / Electromorphosis) is used up by the next Electric move, whatever happens to it. Fusion moves look at the last move used this turn.
 let chargeEnd=false;const done=(ok,msg,hit=ok)=>{if(msg)say(msg,'x');if(own)m.failed=!ok;if(chargeEnd)m.charged=false;S.lastOK=hit?mv.key:null;return ok};
 if(own){m.movedT=S.turn;
  // Grudge, Rage, Glaive Rush and Destiny Bond end as soon as the Pokémon tries to move again, even if it then can't.
  delete m.v.grudge;delete m.v.rage;delete m.v.glaive;if(mv.key!=='destinybond')delete m.v.dbond;
  const can=canAct(S,p,mv,a,ev);
  if(!can){delete m.v.dbond;if(m.charged&&mv.t===3&&mv.key!=='charge')m.charged=false;const last=m.v.lk&&m.v.lk.left<=1&&m.status!=='slp';endForced(m);if(last&&!m.fainted)confuse(S,p,ev);if(can===false)m.failed=true;return}
  if(mv.key==='focuspunch'&&m.v.focusing===2){delete m.v.focusing;say(`${N(m)} lost its focus and couldn't move!`,'x');m.failed=true;return}
  // A move whose PP ran out after it was chosen fails (it doesn't turn into Struggle).
  if(mv.id>=0&&!again&&!o.free){if(!(m.pp[a.i]>0)){say(`${N(m)} tried to use ${mv.n}, but there was no PP left!`,'x');m.failed=true;return}m.pp[a.i]--}
  if(a.i>=0&&!again&&(CHOICE.has(held(S,m))||m.ability==='gorillatactics'))m.lock=a.i;
  m.lastMv=mv.id<0?-1:a.i;m.lastId=mv.id;if(a.i>=0&&!(m.usedMv??=[]).includes(mv.id))m.usedMv.push(mv.id)}
 const prevId=S.lastId;m.lastUse=mv.id;if(mv.id>=0)S.lastId=mv.id;
 // ---- Bide: two turns of waiting, then double the damage taken ----
 if(mv.key==='bide'){const b=m.v.bide;if(!b){m.v.bide={i:a.i,id:mv.id,n:0,dmg:0,by:null};ev.push({k:'move',s:p,name:N(m),mv:mv.n,t:mv.t});say(`${N(m)} is storing energy!`);return done(true)}
  if(++b.n<2){say(`${N(m)} is storing energy!`);return done(true)}
  delete m.v.bide;say(`${N(m)} unleashed its energy!`);const q=b.by!=null&&live(S,b.by)?b.by:foeOf(S,p);if(!b.dmg||q<0){fail();return done(false)}
  if(!avoids(S,p,q,mv,{type:0},ev,{},{})&&effOf(S,m,act(S,q),mv,0)!==0){land(S,p,q,b.dmg*2,ev,{mv,e:1,c:'P'});faintCheck(S,ev,{s:p,m})}return done(true)}
 let mt=moveType(S,m,mv);const charging=own&&m.charge!==-1;
 // A combined pledge takes the type of the pair (Water, Fire or Grass) and always gets the same-type bonus.
 if(a.pledge)mt={...mt,type:pledgeType(a.pledge,mv.key)};
 chargeEnd=m.charged&&mt.type===3&&mv.key!=='charge';
 let tgts=targetsOf(S,p,mv,a.t,!!a.chase);if(a.aimAt!=null)tgts=[a.aimAt];
 // Pressure takes its extra PP from the move used, or from the move that called it (Sleep Talk, Metronome…).
 if(own&&!again&&a.i>=0&&m.pp[a.i]>0){const x=pressurePP(S,p,mv,tgts);if(x)m.pp[a.i]=Math.max(0,m.pp[a.i]-x)}
 else if(!own&&o.ci>=0&&m.pp[o.ci]>0){const x=pressurePP(S,p,mv,tgts);if(x)m.pp[o.ci]=Math.max(0,m.pp[o.ci]-x)}
 m.lastAim=a.t;
 // ---- two-turn moves ----
 if(mv.e.two&&!charging&&o.by!=='dancer'){
  if(['sun','rain'].includes(wkFor(S,m))&&(wkFor(S,m)==='sun'?['solarbeam','solarblade']:['electroshot']).includes(mv.key)){if(mv.key==='electroshot'){ev.push({k:'move',s:p,name:N(m),mv:mv.n,t:mt.type,charge:'charge'});boost(S,p,{spa:1},ev)}}
  else{m.charge=a.i>=0?a.i:-2;m.chId=mv.id;m.chAim=a.t??tgts[0];m.semi=mv.e.two==='charge'?null:mv.e.two;ev.push({k:'move',s:p,name:N(m),mv:mv.n,t:mt.type,charge:mv.e.two});
   if(['meteorbeam','electroshot'].includes(mv.key))boost(S,p,{spa:1},ev);if(mv.key==='skullbash')boost(S,p,{def:1},ev);
   if(mv.key==='dive')gulp(S,p,ev);
   return done(true)}}
 if(charging){m.charge=-1;m.semi=null}
 // Stance Change: Aegislash draws its blade to attack and raises its shield for King's Shield.
 if(m.ability==='stancechange'&&spName(m).startsWith('Aegislash')&&!m.original){if(mv.e.ks)formChange(S,p,'Aegislash',ev,'Changed to Shield Forme!');else if(mv.c!=='X')formChange(S,p,'Aegislash-Blade',ev,'Changed to Blade Forme!')}
 ev.push({k:'move',s:p,name:N(m),mv:mv.n,t:mt.type});
 const c={S,p,m,s,sd,ev,mv,mt,a,say,tgts,lastId:prevId,noExtra:sheer(m,mv),by:o.by};
 // ---- things that stop the move itself ----
 const stop=t=>{say(t,'x');afterLocked(S,p,mv,ev,false);return done(false)};
 if(m.v.powder&&mt.type===1){delete m.v.powder;if(chip(S,p,m.maxhp/4,ev))say('When the flame touched the powder on the Pokémon, it exploded!','x');faintCheck(S,ev,null);return done(false)}
 if(EXPLODE.has(mv.key)&&!breaker(m,mv)&&hasActive(S,['damp']))return stop(`Damp stops ${N(m)} from using ${mv.n}!`);
 // Primal weather: heavy rain stops Fire attacks, extremely harsh sun stops Water attacks.
 if(mv.c!=='X'&&(mt.type===1&&wk(S)==='rain'&&hasActive(S,['primordialsea'])||mt.type===2&&wk(S)==='sun'&&hasActive(S,['desolateland'])))return stop(mt.type===1?'The Fire-type attack fizzled out in the heavy rain!':'The Water-type attack evaporated in the harsh sunlight!');
 // Snatch takes a move that would help its user, once the move has passed its own checks.
 if(mv.e.sn&&o.by!=='snatch'&&SELF_TRY[mv.key]?.(c)!==false){const q=bySpeed(S,actives(S).filter(q=>q!==p&&act(S,q).v.snatch))[0];if(q!=null){delete act(S,q).v.snatch;say(`${N(act(S,q))} snatched ${N(m)}'s move!`,col(q));useMove(S,q,{k:'move',i:-2,id:mv.id},ev,{by:'snatch'});return done(true)}}
 // Protean and Libero: the user becomes the move's type as the move gets going (once per switch-in; not for moves that call others or for Future Sight).
 const protean=()=>{if(['protean','libero'].includes(m.ability)&&!m.shifted&&!['bounce','snatch'].includes(o.by)&&!['metronome','assist','copycat','sleeptalk','mirrormove','naturepower','mefirst','futuresight','doomdesire'].includes(mv.key)&&mt.type>=0&&!(m.ty.length===1&&m.ty[0]===mt.type)){setTypes(m,[mt.type]);m.shifted=true;say(`${N(m)} became the ${TY[mt.type]} type!`)}};
 // ---- status moves for the user, its side or the whole field ----
 const ghostCurse=mv.key==='curse'&&m.ty.includes(13);
 if(mv.c==='X'&&(mv.tg==='S'||mv.tg==='L'||mv.key==='curse'&&!ghostCurse)){
  // Armor Tail, Dazzling and Queenly Majesty also stop a priority Perish Song, Flower Shield or Rototiller.
  if(['perishsong','flowershield','rototiller'].includes(mv.key)&&(o.pri??priority(m,mv,S))>0&&!breaker(m,mv)){const h=foes(S,p,false).find(q=>['dazzling','armortail','queenlymajesty'].includes(act(S,q).ability));if(h!=null)return stop(`${N(act(S,h))} cannot be affected by priority moves!`)}
  if(SELF_TRY[mv.key]?.(c)!==false)protean();
  const r=mv.key==='curse'?boost(S,p,{atk:1,def:1,spe:-1},ev)?undefined:null:mv.e.hz?hazardMove(c,o):(SELF[mv.key]||simpleSelf)(c);
  if(r===false)fail();dancer(S,p,mv,null,ev,o,r!==false&&r!==null);return done(r!==false&&r!==null)}
 // A Ghost-type Curse aimed at a partner goes to a random opponent instead.
 if(ghostCurse&&tgts.length&&sideOf(tgts[0])===s){const f=foes(S,p).filter(q=>live(S,q));tgts=c.tgts=f.length?[f[ri(S,f.length)]]:[]}
 // No target left (it fainted earlier this turn): the move fails. none tells the screen not to animate an attack at the empty spot.
 if(!tgts.length){for(let j=ev.length-1;j>=0;j--)if(ev[j].k==='move'&&ev[j].s===p){ev[j].none=true;break}if(mv.e.explode)sacrifice(S,p,ev);say('But there was no target...','x');afterLocked(S,p,mv,ev,false);return done(false)}
 // Counter, Mirror Coat and Metal Burst answer whoever hit the user.
 if(mv.e.counter){const h=m.hitBy?.[mv.e.counter==='any'?'A':mv.e.counter];if(h&&live(S,h.p))tgts=c.tgts=[h.p]}
 const ready=TRY[mv.key]?.(c);if(ready===false||typeof ready==='string'){if(ready)say(ready,'x');else fail();afterLocked(S,p,mv,ev,false);return done(false)}
 protean();
 // Future Sight and Doom Desire hit at the end of the second turn after this one.
 if(mv.key==='futuresight'||mv.key==='doomdesire'){const t=S.sides[sideOf(tgts[0])];(t.fut??=[])[slotOf(tgts[0])]={id:mv.id,...refOf(S,p),t:S.turn+2,n:N(m)};say(mv.key==='futuresight'?`${N(m)} foresaw an attack!`:`${N(m)} chose Doom Desire as its destiny!`);return done(true)}
 // The pledge moves wait for a partner's pledge and combine into one stronger move.
 if(mv.key.endsWith('pledge')&&!a.pledge){const x=(S.q||[]).find(x=>x.a.k==='move'&&sideOf(x.p)===s&&live(S,x.p)&&actMove(act(S,x.p),x.a)?.key.endsWith('pledge')&&actMove(act(S,x.p),x.a).key!==mv.key);if(x){x.pin=1;x.a.pledge=mv.key;say(`${N(m)} is waiting for ${N(act(S,x.p))}'s move...`,'x');return done(true)}}
 if(mv.key==='round'){const x=(S.q||[]).find(x=>x.a.k==='move'&&actMove(act(S,x.p),x.a)?.key==='round');if(x){x.pin=1;x.a.round=true}}
 if(mv.key==='echoedvoice'&&(!S.echo||S.echo.t!==S.turn))S.echo={n:S.echo&&S.echo.t===S.turn-1?Math.min(5,S.echo.n+1):1,t:S.turn};
 // ---- status moves with a target ----
 if(mv.c==='X'){let any=false;
  for(const q of tgts){if(m.fainted||!live(S,q))continue;const r=statusHit(S,p,q,mv,mt,ev,o,c);if(r)any=true}
  if(any&&mv.e.sb)boost(S,p,mv.e.sb,ev);
  dancer(S,p,mv,tgts[0],ev,o,any);return done(any)}
 // ---- attacks ----
 // Serene Grace and a rainbow each double added-effect chances (a rainbow doesn't help flinching).
 const ctx={dealt:0,hits:[],ok:false,guarded:false,sg:(m.ability==='serenegrace'?2:1)*(sd.rainbow&&mv.key!=='secretpower'?2:1),noExtra:c.noExtra,pp:own&&a.i>=0?m.pp[a.i]:o.ci>=0?m.pp[o.ci]:4,chase:a.chase,round:a.round,pledge:a.pledge,first15:a.first15};
 if(mv.key==='magnitude'){const r=ri(S,100),n=r<5?4:r<15?5:r<35?6:r<65?7:r<85?8:r<95?9:10;ctx.pw=[10,30,50,70,90,110,150][n-4];say(`Magnitude ${n}!`,'x')}
 if(mv.key==='present'){const r=ri(S,10);if(r<2)ctx.gift=true;else ctx.pw=r<6?40:r<9?80:120}
 if(mv.key==='psywave')ctx.wave=50+ri(S,101);
 if(mv.key==='ficklebeam'&&rnd(S)<.3){ctx.lucky=true;say(`${N(m)} is going all out for this attack!`)}
 if(mv.key==='beatup'){ctx.crew=[m,...sd.team.filter(x=>x!==m&&!x.fainted&&!x.status)];ctx.n=ctx.crew.length}
 if(mv.key==='fling'||mv.key==='naturalgift'){ctx.item=m.it;ctx.pw=movePower(S,p,tgts[0],m,act(S,tgts[0]),mv,{});ctx.type=mt.type;say(mv.key==='fling'?`${N(m)} flung its ${itemName(m)}!`:`${N(m)} used the power of its ${itemName(m)}!`,'x')}
 // Dragon Darts hits each of two opponents once.
 if(mv.key==='dragondarts'&&S.n>1){const other=foes(S,p).filter(q=>q!==tgts[0]&&sideOf(q)===sideOf(tgts[0])&&!act(S,q).cmd&&!act(S,q).semi);if(other.length){tgts=[tgts[0],other[0]];ctx.n=1}}
 // Exploding moves take the user down first, whether or not they hit.
 const late=[];if(mv.e.explode){dmgHP(S,p,m.hp,ev);faintCheck(S,late,null)}
 const spread=tgts.length>1&&mv.key!=='dragondarts';
 for(const q of tgts){if(!mv.e.explode&&(m.fainted||m.hp<=0))break;if(!live(S,q))continue;
  // Dragon Darts: if the first target can't be hit, both darts go to the other one.
  if(strike(S,p,q,a,mv,mt,ev,{...o,spread},ctx)===false&&mv.key==='dragondarts'&&q===tgts[0]&&tgts.length===2)ctx.n=2}
 if(mv.key==='spitup')dropStock(c);
 if(mv.key==='surf'&&ctx.ok)gulp(S,p,ev);
 ev.push(...late);const out=m.fainted||m.hp<=0;
 if(ctx.item&&(ctx.hits.length||ctx.guarded||true)){if(m.it===ctx.item){m.it='none';m.unburden=m.ability==='unburden';m.lastItem=ctx.item;if(isBerry(ctx.item))m.lastBerry=ctx.item;(S.used??=[]).push({p,it:ctx.item});giveSymbiosis(S,p,ev)}}
 // ---- effects on the user, once per move ----
 if(!out){
  if(ctx.ok){if(!ctx.sand)(AFTER[mv.key]||(()=>{}))(c);
   if(mv.key==='fellstinger'&&ctx.ko)boost(S,p,{atk:3},ev);
   if(mv.e.sb&&!(mv.e.sc&&ctx.noExtra)&&(!mv.e.sc||rnd(S)*100<mv.e.sc*ctx.sg))boost(S,p,mv.e.sb,ev);
   if(mv.e.rest)m.recharging=true;
   if(a.pledge)pledgeField(c,a.pledge,tgts[0])}
  // Recoil: a share of the damage dealt. Struggle always costs a quarter of the user's HP.
  if(mv.id===-1&&ctx.ok){dmgHP(S,p,Math.max(1,Math.round(m.maxhp/4)),ev);say(`${N(m)} is hit by recoil!`)}
  else if(mv.e.rc&&ctx.dealt&&m.ability!=='rockhead'){if(chip(S,p,Math.max(1,Math.round(ctx.dealt*mv.e.rc)),ev))say(`${N(m)} is hit by recoil!`)}
  if(mv.e.half&&(ctx.ok||mv.key!=='chloroblast')){if(chip(S,p,Math.max(1,Math.round(m.maxhp/2)),ev))say(`${N(m)} is hurt by its own attack!`)}
  // Jump Kick and the other crashing moves hurt the user when they don't connect.
  if(mv.e.crash&&!ctx.ok&&m.hp>0){if(chip(S,p,m.maxhp/2,ev))say(`${N(m)} kept going and crashed!`)}
  if(held(S,m)==='orb'&&ctx.hit&&!ctx.noExtra&&m.hp>0){if(chip(S,p,m.maxhp/10,ev))say(`${N(m)}'s ${itemName(m,'orb')} drains its life force.`)}
  if(held(S,m)==='bell'&&ctx.dealt>0&&!ctx.noExtra&&m.hp>0)heal(S,p,ctx.dealt/8,ev,itemName(m,'bell'));
  if(mv.key==='finalgambit'&&ctx.ok)sacrifice(S,p,ev);
  faintCheck(S,ev,null)}
 if(!m.fainted)afterLocked(S,p,mv,ev,ctx.ok,a);
 // Magician: an empty-handed attacker takes the item of a Pokémon it hit.
 if(!m.fainted&&m.ability==='magician'&&m.it==='none'&&mv.key!=='fling'&&!(mv.e.piv&&benchOK(S,p)))for(const q of ctx.hits){const x=act(S,q),it=x&&x.it!=='none'?takeItem(S,q,p):null;if(it){say(`${N(m)} stole ${N(x)}'s ${itemName(m,it)}!`);giveItem(S,p,it,ev);break}}
 // Emergency Exit and Wimp Out: a Pokémon knocked below half HP leaves at once.
 for(const q of ctx.hits){const x=act(S,q);if(x&&x.exit&&!x.fainted){x.exit=false;if(!x.cmd&&bench(S,sideOf(q)).length&&!S.wait){say(`${N(x)} retreated with ${ABILITY(x.ability)}!`,col(q));S.wait={p:q,kind:'out'}}}}
 if(mv.e.piv&&!m.fainted&&ctx.ok&&askSwitch(S,p,'out'))say(`${N(m)} went back to ${sd.name}!`);
 // Echo Rift: the attack rings out once more at half power.
 if(S.surge?.k==='echo'&&!o.by&&ctx.ok&&!m.fainted&&m.hp>0&&!S.wait&&mv.id>=0&&!mv.e.two&&!mv.e.explode&&!mv.e.ohko&&!mv.e.rest&&!ECHO_NOT.has(mv.key)&&tgts.some(q=>live(S,q)&&!act(S,q).fainted)){
  say(`The rift echoes ${mv.n}!`,'x');useMove(S,p,{k:'move',i:-2,id:mv.id,t:a.t},ev,{by:'echo'})}
 dancer(S,p,mv,tgts[0],ev,o,ctx.ok);return done(ctx.ok||ctx.guarded,undefined,ctx.ok)}
const ECHO_NOT=new Set(['outrage','thrash','petaldance','ragingfury','rollout','iceball','uproar','finalgambit','fling','naturalgift','furycutter','echoedvoice','round','beatup','spitup','futuresight','doomdesire','focuspunch','fakeout','firstimpression','suckerpunch','thunderclap']);
// Outrage, Rollout and Fury Cutter keep count of how the last use went.
function afterLocked(S,p,mv,ev,hit,a){const m=act(S,p),v=m.v;if(m.fainted)return;
 if(['outrage','thrash','petaldance','ragingfury'].includes(mv.key)&&(a?.i>=0||v.lk)){
  if(!v.lk&&hit)v.lk={i:a.i,id:mv.id,left:2+ri(S,2)};
  if(v.lk){v.lk.left--;if(v.lk.left<=0||!hit){const tired=v.lk.left<=0;delete v.lk;if(tired)confuse(S,p,ev)}}}
 if((mv.key==='rollout'||mv.key==='iceball')&&(a?.i>=0||v.roll)){if(!hit)delete v.roll;else if(m.status!=='slp'){v.roll??={i:a.i,id:mv.id,n:0};if(++v.roll.n>=5)delete v.roll}}
 if(mv.key==='furycutter'){if(hit)v.fury={n:v.fury&&v.fury.t===S.turn-1?Math.min(2,v.fury.n+1):0,t:S.turn};else delete v.fury}}
function simpleSelf(c){const{S,p,m,ev,mv,sd}=c,e=mv.e;let r;if(mv.key==='autotomize'&&m.bo.spe===(m.ability==='contrary'?-6:6))return false;
 if(e.sb){const before=JSON.stringify(m.bo);boost(S,p,e.sb,ev);EXTRA[mv.key]?.(m);if(before===JSON.stringify(m.bo)&&!EXTRA[mv.key])r=null}
 if(e.hl)r=healPart(c,Math.round(m.maxhp*e.hl));
 if(e.wx){if(S.weather.k===e.wx)return false;if(!setWeather(S,e.wx,ev,null))return null;rockTurns(S,m)}
 if(e.tr){if(S.terrain.k===e.tr)return false;setTerrain(S,e.tr,ev)}
 if(e.scr)return countdown(c,sd.scr,e.scr,held(S,m)==='clay'?8:5,`${e.scr==='reflect'?'Reflect':'Light Screen'} rises around ${sd.name}'s side!`);
 return r}
function hazardMove(c,o){const{S,p,s,mv,ev}=c;
 const bounce=o.by!=='bounce'?foes(S,p,false).find(q=>(act(S,q).ability==='magicbounce'&&!breaker(c.m,mv)||act(S,q).v.coat)&&!act(S,q).semi):null;
 if(bounce!=null){c.say(`${N(act(S,bounce))} bounced the ${mv.n} back!`,'x');useMove(S,bounce,{k:'move',i:-2,id:mv.id},ev,{by:'bounce'});return null}
 return addHazard(S,1-s,mv.e.hz,ev)}
// Two different pledges together: rainbow (Fire+Water), sea of fire (Fire+Grass) or swamp (Grass+Water).
function pledgeField(c,first,q){const l=[first,c.mv.key].sort().join(),t=c.S.sides[sideOf(q)];
 if(l==='firepledge,waterpledge'){c.sd.rainbow=4;c.say(`A rainbow appeared in the sky on ${c.sd.name}'s side!`,'x')}
 else if(l==='firepledge,grasspledge'){t.fire=4;c.say(`A sea of fire enveloped ${t.name}'s team!`,'x')}
 else{t.swamp=4;c.say(`A swamp enveloped ${t.name}'s team!`,'x')}}
// Dancer copies a dance move straight after another Pokémon uses it.
// Dancer copies a dance that worked; the slowest dancer goes first.
function dancer(S,p,mv,t,ev,o,ok){if(o.by||!mv.e.dance||!ok)return;
 for(const q of actives(S).filter(q=>q!==p&&act(S,q).ability==='dancer').map(q=>({q,v:act(S,q).st[5],r:rnd(S)})).sort((x,y)=>x.v-y.v||x.r-y.r).map(x=>x.q)){const x=act(S,q);if(x.fainted||x.cmd||x.semi)continue;
  ev.push({k:'msg',s:`${N(x)} joined in with Dancer!`,c:col(q)});
  const aim=t!=null&&sideOf(t)!==sideOf(q)&&sideOf(p)===sideOf(q)?t:p;useMove(S,q,{k:'move',i:-2,id:mv.id,t:aim},ev,{by:'dancer'})}}

// ---------- does it connect? ----------
const SHIELD={ks:{atk:-1},silk:{spe:-1},obstruct:{def:-2}};
function accurate(S,p,q,mv,m=act(S,p)){const d=act(S,q),mb=breaker(m,mv),da=mb?'':d.ability;
 if(m.ability==='noguard'||d.ability==='noguard'||d.v.glaive||d.v.tele&&!mv.e.ohko||mv.e.mz&&d.v.mini||m.v.aim&&act(S,q)===sourceMon(S,m.v.aim)||mv.key==='toxic'&&m.ty.includes(7))return true;
 if(mv.e.ohko)return S.cfg.sure||rnd(S)*100<(mv.key==='sheercold'&&!m.ty.includes(5)?20:30);
 let acc=mv.a;if(mv.e.sure&&wkFor(S,m)===mv.e.sure)acc=0;if(['thunder','hurricane'].includes(mv.key)&&wkFor(S,m)==='sun')acc=50;if(!acc)return true;
 if(mv.c==='X'&&da==='wonderskin')acc=50;
 // Official order: accuracy modifiers (chained in 4096ths, rounded once), then the accuracy/evasion stage, then a whole-number roll.
 let A=4096;const mod=x=>{A=(A*x+2048)>>12};
 if(m.ability==='compoundeyes')mod(5325);for(const x of[m,...(p>=0?allies(S,p).map(y=>act(S,y)):[])])if(x.ability==='victorystar')mod(4506);
 if(held(S,m)==='widelens')mod(4505);if(held(S,d)==='bright'&&!mb)mod(3686);
 if(m.ability==='hustle'&&mv.c==='P')mod(3277);if(da==='sandveil'&&wk(S)==='sand'||da==='snowcloak'&&wk(S)==='snow')mod(3277);if(da==='tangledfeet'&&d.conf>0)mod(2048);if(S.grav)mod(6840);
 acc=hr(acc*A/4096);
 const see=mv.e.ig||['keeneye','mindseye','illuminate','unaware'].includes(m.ability);let st=da==='unaware'?0:m.bo.acc;if(!see)st-=d.v.fore||d.v.miracle?Math.min(0,d.bo.eva):d.bo.eva;st=clamp(st,-6,6);
 if(st>0)acc=Math.floor(acc*(3+st)/3);else if(st<0)acc=Math.floor(acc*3/(3-st));
 if(S.cfg.sure)return true;return rnd(S)*100<acc}
// Can this move touch a Pokémon that is in the air, underground or underwater? (Always, when it is not.)
const canReach=(S,m,d,mv)=>!d.semi||m.v.aim&&d===sourceMon(S,m.v.aim)||m.ability==='noguard'||d.ability==='noguard'||mv.key==='toxic'&&m.ty.includes(7)||d.semi==='ground'&&!!mv.e.quake||d.semi==='air'&&!!mv.e.hitsAir||d.semi==='water'&&!!mv.e.hitsWater;
// Everything that can keep a move from affecting one target: hiding, protection, abilities, immunities and plain missing.
function avoids(S,p,q,mv,mt,ev,o,ctx){const m=act(S,p),d=act(S,q),s=sideOf(p),t=S.sides[sideOf(q)],ally=sideOf(q)===s,mb=breaker(m,mv),da=mb?'':d.ability,say=(x,c=col(p))=>ev.push({k:'msg',s:x,c}),ct=contact(m,mv),X=mv.c==='X',e=mv.e;
 const aimed=m.v.aim&&d===sourceMon(S,m.v.aim)||m.ability==='noguard'||d.ability==='noguard'||mv.key==='toxic'&&m.ty.includes(7);
 if(q!==p&&!canReach(S,m,d,mv)){ev.push({k:'miss',s:q,name:N(d),why:d.semi});return true}
 const pri=o.pri??(o.by?mv.pr:priority(m,mv,S)),none=(x=`It doesn't affect ${N(d)}...`)=>{say(x,'x');return true};
 if(q===p)return false;
 if(pri>0&&!ally&&S.terrain.k==='psychic'&&grounded(d,S)&&!['S','L'].includes(mv.tg))return none(`${N(d)} is shielded by the Psychic Terrain!`);
 if(pri>0&&!ally&&[d,...allies(S,q).map(x=>act(S,x))].some(x=>!mb&&['dazzling','armortail','queenlymajesty'].includes(x.ability)))return none(N(d)+' blocked the priority move!');
 // Protect and its relatives. Feint-like moves break them; some moves simply go through.
 const through=e.np||m.ability==='unseenfist'&&ct,drill=m.ability==='piercingdrill'&&ct&&!X;
 if(e.bp&&(d.protect||t.wide||t.quick||t.mat||t.crafty)){d.protect=false;t.wide=t.quick=t.mat=t.crafty=0;say(`${N(m)} broke through the protection!`,'x')}
 else if(!through){const spreadMove=['F','A'].includes(S.cfg.v11?mv.tg:reachOf(S,m,mv));
  const blocked=d.protect&&(!X||['pro','spiky','bunker'].includes(d.protect))||t.wide&&spreadMove||t.quick&&pri>0||t.mat&&!X;
  // Piercing Drill: a contact move goes through, doing a quarter of the damage.
  if(blocked&&drill)ctx.quarter=q;
  else if(blocked){ctx.guarded=true;say(`${N(d)} protected itself!`,col(q));if(sideOf(p)!==sideOf(q))sxAdd(d,'blk');
   if(ct&&!X&&d.protect){const k=d.protect;if(SHIELD[k])boost(S,p,SHIELD[k],ev,true,q);else if(k==='spiky'){if(chip(S,p,m.maxhp/8,ev))say(`${N(m)} was hurt by the spiky shield!`,'x');faintCheck(S,ev,null)}else if(k==='bunker')setStatus(S,p,'psn',ev,d);else if(k==='burn')setStatus(S,p,'brn',ev,d)}
   return true}}
 if(t.crafty&&X&&!e.bp){ctx.guarded=true;return none(`Crafty Shield protected ${N(d)}!`)}
 // Brick Break and friends shatter screens before type immunity or accuracy are checked.
 if(['brickbreak','psychicfangs','ragingbull'].includes(mv.key))breakScreens(S,sideOf(q),ev);
 // Magic Bounce and Magic Coat send status moves back.
 if(X&&e.rf&&o.by!=='bounce'&&(da==='magicbounce'||d.v.coat)){say(`${N(d)} bounced the ${mv.n} back!`,'x');ctx.bounced=true;useMove(S,q,{k:'move',i:-2,id:mv.id,t:p},ev,{by:'bounce'});return true}
 if(ally&&da==='telepathy'&&!X)return none(`${N(d)} avoids attacks by its ally Pokémon!`);
 if(e.sound&&da==='soundproof'||e.bullet&&da==='bulletproof'||X&&da==='goodasgold'||e.powder&&(d.ty.includes(4)||da==='overcoat'||held(S,d)==='goggles')||e.ohko&&da==='sturdy')return none('It has no effect on '+N(d)+'.');
 if(e.wind&&da==='windrider'){say(`${N(d)} rides the wind!`,'x');boost(S,q,{atk:1},ev);return true}
 if(absorbType[da]===mt.type&&mt.type>=0){say(N(d)+' activated '+ABILITY(da)+'!','x');if(!ally){sxAdd(d,'imm');if(d.abSeen)sxAdd(m,'waste')}d.abSeen=true;
  if(da==='wellbakedbody')boost(S,q,{def:2},ev);else if(['waterabsorb','voltabsorb','eartheater','dryskin'].includes(da))heal(S,q,d.maxhp/4,ev,ABILITY(da));
  else if(da==='flashfire')d.flash=true;else boost(S,q,da==='motordrive'?{spe:1}:da==='sapsipper'?{atk:1}:{spa:1},ev);return true}
 // Immunities.
 // A mistake only if the immunity was on show: the types the player saw, or an ability that had already revealed itself.
 const mis=()=>{if(!ally&&!X){const seen=mt.type>=0&&effNow(S,mt.type,d.ill?d.ill.ty:d.ty)===0||d.abSeen;if(seen){S.sides[s].mis.push({t:S.turn,w:3,s:`${m.name} used ${mv.n} into an immune ${d.name}`});sxAdd(m,'waste')}sxAdd(d,'imm');if(mt.type<0||effNow(S,mt.type,d.ty)!==0)d.abSeen=true}return none()};
 if(!X){const ef=effOf(S,m,d,mv,mt.type,da);if(ef===0||da==='wonderguard'&&ef<=1&&mt.type>=0)return mis()}else if(mv.key==='thunderwave'&&effOf(S,m,d,mv,mt.type,da)===0)return none();
 if(X&&m.ability==='prankster'&&!['bounce','dancer'].includes(o.by)&&!ally&&d.ty.includes(15))return none();
 if(mv.key==='sheercold'&&d.ty.includes(5)||mv.key==='dreameater'&&!asleep(d)||mv.key==='synchronoise'&&!d.ty.some(x=>x>=0&&m.ty.includes(x))||mv.key==='endeavor'&&m.hp>=d.hp)return none();
 if(!ctx.chase&&!accurate(S,p,q,mv)){ev.push({k:'miss',s:q,name:N(d)});return true}
 return false}
const subSafe=(m,mv)=>m.ability==='infiltrator'||!!mv.e.sound||!!mv.e.bs;
// A status move meets one target. Returns true if it did something.
function statusHit(S,p,q,mv,mt,ev,o,base){const m=act(S,p),d=act(S,q),e=mv.e,ctx={};
 if(avoids(S,p,q,mv,mt,ev,o,ctx))return!!ctx.bounced||!!ctx.guarded;
 const c={...base,q,d,ally:sideOf(q)===sideOf(p)},fail=()=>{c.say('But it failed!','x');return false};c.none=()=>{c.say(`It doesn't affect ${N(d)}...`,'x');return null};
 if(d.v.sub&&q!==p&&!subSafe(m,mv)&&!['defog','mirrormove','naturepower'].includes(mv.key)){c.say(`${N(d)}'s substitute blocked it!`,'x');return false}
 const h=TGT[mv.key];if(h){const r=h(c);if(r===false)fail();return r!==false&&r!==null}
 const help=c.ally;let any=false;
 if(e.tb)any=!!boost(S,q,e.tb,ev,true,p,{mb:breaker(m,mv)})||any;
 if(e.st){if(S.sides[sideOf(q)].safe&&!help&&m.ability!=='infiltrator'){c.say(`${N(d)} is protected by Safeguard!`,'x')}else if(setStatus(S,q,e.st[0],ev,m,{mb:breaker(m,mv)}))any=true;else if(!e.tb)fail()}
 if(e.cf)any=confuse(S,q,ev,!e.tb,m,2,breaker(m,mv))||any;
 if(e.att)any=attract(S,q,m,ev,true,breaker(m,mv))||any;
 if(e.drag)any=drag(S,q,ev,true,breaker(m,mv))||any;
 return any}

// ---------- damage ----------
// Takes HP from a target, with everything that can save it: Endure, Sturdy, Focus Sash, False Swipe. Returns the damage done.
function land(S,p,q,dm,ev,{mv,e=1,crit=false,c='P',type=-1,mb=false,bonk}={}){const d=act(S,q),m=p>=0?act(S,p):null,full=d.hp===d.maxhp;let hung=null;
 if(dm>=d.hp){if(['falseswipe','holdback'].includes(mv.key))dm=d.hp-1;else if(d.v.endure){dm=d.hp-1;hung='endure'}else if(full&&d.ability==='sturdy'&&!mb){dm=d.hp-1;hung='Sturdy'}
  else if(full&&held(S,d)==='charm'){dm=d.hp-1;hung=itemName(d,'charm');d.it='none';d.unburden=d.ability==='unburden';d.lastItem='charm';(S.used??=[]).push({p:q,it:'charm'});giveSymbiosis(S,q,ev)}}
 const before=d.hp,done=Math.min(d.hp,Math.max(0,dm));d.hp-=done;if(done&&d.hp<=0)downNow(S,d);d.sx.in+=done;d.hurt=d.hurt||done>0;ev.push({k:'hp',s:q,hp:d.hp,max:d.maxhp});
 // Damage to a partner doesn't count as damage dealt (it shows as friendly fire in the rating).
 if(m){if(sideOf(p)!==sideOf(q)){m.sx.out+=done;if(!m.sx.best||done>m.sx.best.d)m.sx.best={d:done,mv:mv.n,pct:Math.round(done*100/d.maxhp),on:d.name}}
  if(done){if(sideOf(p)!==sideOf(q)){sxAdd(m,'pct',done/d.maxhp);if(e>1)sxAdd(m,'se');else if(e<1)sxAdd(m,'nve')}else sxAdd(m,'ff',done/d.maxhp)}
  if(sideOf(p)!==sideOf(q)&&done){const h={dmg:done,p};d.hitBy={...(d.hitBy||{}),[c]:h,A:h}}if(done)(d.hurtBy??=[]).push(p);if(d.v.bide){d.v.bide.dmg+=done;d.v.bide.by=p}}
 if(done&&e>0&&e<1&&m&&sideOf(p)!==sideOf(q))sxAdd(d,'res');
 d.hitN=(d.hitN||0)+1;ev.push({k:'hit',s:q,e,crit,amt:done,pct:Math.round(done*1000/d.maxhp)/10,name:N(d),n:bonk});
 if(hung)ev.push({k:'msg',s:hung==='endure'?`${N(d)} endured the hit!`:`${N(d)} hung on with ${hung}!`,c:'x'});
 if(d.hp>0)d.sx.close=Math.min(d.sx.close,d.hp/d.maxhp);
 // Illusion breaks when it takes damage.
 if(d.ill&&done){d.ill=null;ev.push({k:'form',s:q,sp:d.sp,name:d.name,ty:d.ty,hp:d.hp,max:d.maxhp});ev.push({k:'msg',s:`${d.name}'s illusion wore off!`,c:'x'})}
 return{done,before}}
// How many times a move hits.
function hitCount(S,m,mv,o,ctx){const n=mv.e.multi;if(ctx.n)return ctx.n;if(mv.key==='watershuriken'&&spName(m)==='Greninja-Ash'&&m.ability==='battlebond')return 3;
 // Loaded Dice: 4 or 5 hits instead of 2 to 5, and 4 to 10 for Population Bomb.
 const dice=held(S,m)==='dice';if(dice&&n===10&&m.ability!=='skilllink')return 4+ri(S,7);
 if(Array.isArray(n)){if(m.ability==='skilllink')return n[1];if(dice&&n[1]===5)return 4+ri(S,2);if(n[0]===2&&n[1]===5){const r=ri(S,20);return r<7?2:r<14?3:r<17?4:5}return n[0]+ri(S,n[1]-n[0]+1)}
 return n||1}
const NO_BOND=new Set(['endeavor','finalgambit','fling','selfdestruct','explosion','rollout','iceball','futuresight','doomdesire','dynamaxcannon','dragondarts']);
// One target of an attack: everything from connecting to the last added effect.
function strike(S,p,q,a,mv,mt,ev,o,ctx){const m=act(S,p),d=act(S,q),s=sideOf(p),sd=S.sides[s],mb=breaker(m,mv),da=mb?'':d.ability,ally=sideOf(q)===s;
 const say=(t,c=col(p))=>ev.push({k:'msg',s:t,c});
 if(avoids(S,p,q,mv,mt,ev,o,ctx))return false;
 // Pollen Puff heals a partner (not while the user is under Heal Block), and Present sometimes heals its target.
 if(mv.key==='pollenpuff'&&ally&&m.v.healb){say('But it failed!','x');return}
 if(mv.key==='pollenpuff'&&ally||ctx.gift){if(heal(S,q,d.maxhp/(ctx.gift?4:2),ev,mv.n))ctx.ok=true;else say(`${N(d)}'s HP is already full!`,'x');return}
 // Spectral Thief takes the target's stat boosts before it hits.
 if(mv.key==='spectralthief'){const b={};for(const k in d.bo)if(d.bo[k]>0){b[k]=d.bo[k];d.bo[k]=0}if(Object.keys(b).length){say(`${N(m)} stole the target's boosted stats!`);boost(S,p,b,ev)}}
 let hits=hitCount(S,m,mv,o,ctx);const multi=hits>1,bond=hits===1&&!mv.e.multi&&m.ability==='parentalbond'&&!o.spread&&!mv.e.two&&!mv.e.ohko&&!NO_BOND.has(mv.key)&&!ctx.n;if(bond)hits=2;
 const c={S,p,m,s,sd,ev,mv,mt,a,say,q,d,noExtra:ctx.noExtra,spread:o.spread},start=d.hp,shell=start===d.maxhp;let n=0,total=0,last=null,wasCrit=false;
 for(let h=1;h<=hits;h++){
  if(m.hp<=0&&!mv.e.explode||d.hp<=0||h>1&&m.status==='slp'&&!['snore'].includes(mv.key)&&!o.by)break;
  if(h>1&&mv.e.ma&&m.ability!=='skilllink'&&held(S,m)!=='dice'&&!accurate(S,p,q,mv))break;
  const cc=critChance(S,m,d,q,mv,da),crit=cc>=1||cc>0&&rnd(S)<cc;
  const r=calc(S,p,q,mv,{crit,roll:damageRoll(S),spread:o.spread,echo:o.by==='echo',hit:h,bond:bond&&h===2,pw:ctx.pw,pp:ctx.pp,crew:ctx.crew,chase:ctx.chase,round:ctx.round,pledge:ctx.pledge,lucky:ctx.lucky,first15:ctx.first15,wave:ctx.wave,shell,quarter:ctx.quarter===q});
  if(r.e===0)break;const phys=r.phys??mv.c==='P',cls=phys?'P':'S',ct=contact(m,mv)||mv.key==='shellsidearm'&&phys&&m.ability!=='longreach';last=r;n++;ctx.ok=true;
  // ---- a substitute takes the hit ----
  if(d.v.sub&&!subSafe(m,mv)){const done=Math.min(d.v.sub,r.dmg);d.v.sub-=done;ctx.dealt+=done;ctx.hit=true;total+=done;say(`The substitute took damage for ${N(d)}!`,'x');
   if(d.v.sub<=0)breakSub(S,q,ev);else ev.push({k:'sub',s:q,on:true,hit:true});
   if(mv.e.dr&&done){const x=Math.ceil(done*mv.e.dr);if(d.ability==='liquidooze'){if(chip(S,p,x,ev))say(`${N(m)} sucked up the liquid ooze!`)}else heal(S,p,x,ev,'drain')}
   if(mv.key==='flameburst')HIT.flameburst(c);if(mv.key==='coreenforcer')HIT.coreenforcer(c);continue}
  // Disguise and Ice Face take the first hit (Ice Face: physical only) with no damage, but the hit still counts for its other effects.
  let done=0,before=d.hp;
  if(!mb&&!d.busted&&!d.original&&(d.ability==='disguise'||d.ability==='iceface'&&phys)){d.busted=true;ctx.hit=true;if(!ctx.hits.includes(q))ctx.hits.push(q);say(d.ability==='disguise'?`${N(d)}'s disguise took the hit and was busted!`:`${N(d)}'s ice face took the hit and shattered!`,'x');
   if(d.ability==='disguise'){formChange(S,q,'Mimikyu-Busted',ev);chip(S,q,d.maxhp/8,ev)}else formChange(S,q,'Eiscue-Noice',ev)}
  else{if(r.dmg<=0)break;
  if(mv.e.ohko)say('It\'s a one-hit KO!','x');
  if(r.berry&&isBerry(d.it)){say(`${N(d)} ate its ${itemName(d)}! It weakened the damage.`,'x');eatBerry(S,q,ev,d.it)}
  ({done,before}=land(S,p,q,r.dmg,ev,{mv,e:r.e,crit,c:cls,type:r.type,mb,bonk:hits>1?h:0}));ctx.dealt+=done;ctx.hit=true;total+=done;wasCrit=wasCrit||crit;if(!ctx.hits.includes(q))ctx.hits.push(q)
   // Air Balloon pops when hit; Weakness Policy answers a super-effective hit.
   if(done&&d.it==='balloon'){useUp(S,q,'balloon',ev);say(`${N(d)}'s Air Balloon popped!`,'x')}
   if(done&&r.e>1&&d.hp>0&&held(S,d)==='policy'){useUp(S,q,'policy',ev);say(`${N(d)}'s Weakness Policy activated!`,'x');boost(S,q,{atk:2,spa:2},ev)}}
  // ---- the move's own effects on the target ----
  const sg=ctx.sg,noSec=ctx.noExtra||da==='shielddust'||held(S,d)==='cloak',roll=x=>rnd(S)*100<x*sg;
  if(d.hp>0&&!noSec){
   // In a terrain, Secret Power's terrain effect replaces its usual paralysis chance.
   if(mv.e.st&&!(mv.key==='secretpower'&&S.terrain.k)&&roll(mv.e.st[1]))setStatus(S,q,mv.e.st[0],ev,m,{mb});
   if((mv.e.fl?rnd(S)*100<mv.e.fl*(m.ability==='serenegrace'?2:1):m.ability==='stench'&&rnd(S)<.1)&&da!=='innerfocus'&&!d.v.focusing)d.flinch=true;
   if(mv.e.tb&&roll(mv.e.tc||100))boost(S,q,mv.e.tb,ev,true,p);
   if(mv.e.cf&&roll(mv.e.cf))confuse(S,q,ev,false,m,mv.key==='axekick'?3:2);
   const x=SEC[mv.key];if(x&&roll(x[0]))x[1](c)}
  if((d.hp>0||['knockoff','thief','covet','bugbite','pluck','flameburst','freezyfrost','incinerate'].includes(mv.key))&&HIT[mv.key])HIT[mv.key](c);
  if(mv.key==='fling'&&FLING_ST[ctx.item]&&d.hp>0&&!noSec)setStatus(S,q,FLING_ST[ctx.item],ev,m,{mb});
  if(ctx.item&&mv.key==='fling'&&isBerry(ctx.item)&&d.hp>0)eatBerry(S,q,ev,ctx.item,true);
  if(mv.e.dr&&done){const x=Math.max(1,Math.round(done*mv.e.dr));if(d.ability==='liquidooze'){if(chip(S,p,x,ev))say(`${N(m)} sucked up the liquid ooze!`)}else heal(S,p,x,ev,'drain')}
  // ---- the target reacts ----
  // Focus Punch needs an undisturbed turn; Beak Blast burns whoever touches it; Shell Trap springs on a physical hit; Rage grows.
  if(d.v.focusing)d.v.focusing=2;if(d.v.beak&&ct&&m.hp>0)setStatus(S,p,'brn',ev,d);
  if(d.v.shell===1&&phys&&!ally){d.v.shell=2;const w=willMove(S,q);if(w)w.pin=1}
  if(d.v.rage&&d.hp>0)boost(S,q,{atk:1},ev);
  reactions(S,p,q,ev,{m,d,s,sd,ct,phys,r,crit,done,before,a,mv,say});
  if(d.hp>0&&(d.status==='frz')&&(r.type===1||mv.e.th)){gone(S,q,ev);say(`The heat thawed ${N(d)}!`,'x')}
  // Berserk and Anger Shell check the half-HP line before a healing berry is eaten.
  if(d.hp>0&&!['berserk','angershell'].includes(d.ability))berryCheck(S,q,ev);
  if(d.hp<=0)ctx.ko=true;
  if(d.hp<=0||m.hp<=0)knockOut(S,p,q,ev,{m,d,ct,done:total,ally})}
 if(!n)return;
 if(multi||bond&&n>1)say('Hit '+n+(n===1?' time!':' times!'),'x');
 // mistake check: had a clearly better move
 if(!ally&&last&&!mv.e.fixed&&mv.p){const best=Math.max(...m.mv.map((x,i)=>m.pp[i]>0&&MV[x].c!=='X'?effNow(S,MV[x].t,d.ty.filter(t=>t>=0))*(m.ty.includes(MV[x].t)?1.5:1)*MV[x].p:0));
  const used=last.e*(m.ty.includes(last.type)?1.5:1)*mv.p;if(best>=used*2&&last.e<1){sd.mis.push({t:S.turn,w:2,s:`${m.name} used resisted ${mv.n} on ${d.name} with a far stronger option available`});sxAdd(m,'err')}}
 // ---- once, after the last hit ----
 // Who is leaving after this hit: the attacker (U-turn) or the target (Dragon Tail). Emergency Exit and Pickpocket give way to them.
 const piv=mv.e.piv&&m.hp>0&&benchOK(S,p),dragging=mv.e.drag&&!d.fainted&&d.hp>0&&m.hp>0&&!d.v.sub&&ctx.hits.includes(q)&&canDrag(S,q,mb);
 if(!d.fainted&&d.hp>0&&!ctx.noExtra&&ctx.hits.includes(q)){const crossed=d.hp*2<=d.maxhp&&start*2>d.maxhp,dAb=d.ability;
  if(dAb==='colorchange'&&last.type>=0&&!d.ty.includes(last.type)){setTypes(d,[last.type]);say(`${N(d)} changed to the ${TY[last.type]} type!`,'x')}
  if(dAb==='berserk'&&crossed)boost(S,q,{spa:1},ev);
  if(dAb==='angershell'&&crossed)boost(S,q,{atk:1,spa:1,spe:1,def:-1,spd:-1},ev);
  if(['emergencyexit','wimpout'].includes(dAb)&&crossed&&!dragging)d.exit=true;
  // Pickpocket: steals the item of a Pokémon that touches it, if its own hands are empty.
  if(contact(m,mv)&&dAb==='pickpocket'&&d.it==='none'&&m.hp>0&&!m.fainted&&!piv&&!dragging){const it=takeItem(S,p,q);if(it){say(`${N(d)} stole ${N(m)}'s ${itemName(d,it)}!`,'x');giveItem(S,q,it,ev)}}
  }
 if(!d.fainted&&d.hp>0)berryCheck(S,q,ev);
 if(dragging)drag(S,q,ev,false,mb)}
// The target's contact and on-hit abilities, once per hit.
function reactions(S,p,q,ev,x){const{m,d,s,sd,ct,phys,r,crit,done,a,mv,say}=x,dAb=d.ability,up=m.hp>0&&!m.fainted;
 if(ct&&up&&held(S,d)==='shell'){if(chip(S,p,m.maxhp/6,ev))say(`${N(m)} is cut by ${N(d)}'s ${itemName(d,'shell')}!`,'x')}
 if(ct&&up&&['roughskin','ironbarbs'].includes(dAb)&&m.hp>0){if(chip(S,p,m.maxhp/8,ev))say(`${N(m)} was hurt by ${N(d)}'s ${ABILITY(dAb)}!`,'x')}
 if(m.hp>0&&up){
  if(ct&&['poisonpoint','flamebody','static'].includes(dAb)&&rnd(S)<.3)setStatus(S,p,{poisonpoint:'psn',flamebody:'brn',static:'par'}[dAb],ev,d);
  if(ct&&dAb==='effectspore'&&!m.ty.includes(4)&&m.ability!=='overcoat'&&held(S,m)!=='goggles'){const n=ri(S,100);if(n<30)setStatus(S,p,n<11?'slp':n<21?'par':'psn',ev,d)}
  if(ct&&['gooey','tanglinghair'].includes(dAb))boost(S,p,{spe:-1},ev,true,q);
  if(dAb==='spicyspray')setStatus(S,p,'brn',ev,d);
  if(ct&&['mummy','lingeringaroma'].includes(dAb)&&m.ability!==dAb&&!CANT_SUPPRESS.has(m.ability)){say(`${N(m)}'s ability became ${ABILITY(dAb)}!`,'x');setAb(S,p,dAb,ev)}
  if(ct&&d.hp>0&&dAb==='wanderingspirit'&&!CANT_SWAP.has(m.ability)){const b=m.ability;say(`${N(m)} and ${N(d)} swapped abilities!`,'x');setAb(S,p,'wanderingspirit',ev);setAb(S,q,b,ev)}
  if(ct&&dAb==='cutecharm'&&rnd(S)<.3)attract(S,p,d,ev,false);
  if(ct&&dAb==='perishbody'&&!m.perish){say(`${N(d)}'s Perish Body activated! Both will faint in three turns!`,'x');m.perish=4;if(!d.perish)d.perish=4}
  if(dAb==='cursedbody'&&!m.dis&&a.i>=0&&rnd(S)<.3)disable(S,p,a.i,ev,true);
  // Gulp Missile: a Cramorant carrying prey spits it at whoever hits it.
  if((spName(d)==='Cramorant-Gulping'||spName(d)==='Cramorant-Gorging')&&dAb==='gulpmissile'&&!d.semi){const gulp=spName(d)==='Cramorant-Gulping';formChange(S,q,'Cramorant',ev,`${N(d)} spat out its catch!`);chip(S,p,m.maxhp/4,ev);if(gulp)boost(S,p,{def:-1},ev,true,q);else setStatus(S,p,'par',ev,d)}}
 if(dAb==='cottondown')for(const x of positions(S).filter(x=>x!==q&&live(S,x)))boost(S,x,{spe:-1},ev,true,q);
 if(dAb==='toxicdebris'&&phys)addHazard(S,s===sideOf(q)?1-s:s,'tspikes',ev);
 if(dAb==='sandspit'&&S.weather.k!=='sand'&&setWeather(S,'sand',ev,null)&&!S.cfg.v11)rockTurns(S,d);if(dAb==='seedsower'&&S.terrain.k!=='grassy')setTerrain(S,'grassy',ev);
 if(d.hp<=0)return;
 if(dAb!=='shielddust'&&held(S,d)!=='cloak'){if(ct&&m.ability==='poisontouch'&&rnd(S)<.3)setStatus(S,q,'psn',ev,m);if(m.ability==='toxicchain'&&rnd(S)<.3)setStatus(S,q,'tox',ev,m)}
 if(dAb==='justified'&&r.type===15)boost(S,q,{atk:1},ev);
 if(dAb==='weakarmor'&&phys)boost(S,q,{def:-1,spe:2},ev);if(dAb==='stamina')boost(S,q,{def:1},ev);if(dAb==='watercompaction'&&r.type===2)boost(S,q,{def:2},ev);
 if(dAb==='rattled'&&[11,13,15].includes(r.type))boost(S,q,{spe:1},ev);if(dAb==='steamengine'&&[1,2].includes(r.type))boost(S,q,{spe:6},ev);if(dAb==='thermalexchange'&&r.type===1)boost(S,q,{atk:1},ev);
 if(dAb==='angerpoint'&&crit)boost(S,q,{atk:12},ev);
 if(dAb==='electromorphosis'||dAb==='windpower'&&mv.e.wind){d.charged=true;say(`Being hit charged ${N(d)} with power!`,'x')}}
// What happens when an attack knocks a Pokémon out: Destiny Bond, Grudge, Aftermath, Moxie and the like.
function knockOut(S,p,q,ev,{m,d,ct,done,ally}){const say=(t,c=col(p))=>ev.push({k:'msg',s:t,c}),down=d.hp<=0&&!d.fainted,{dbond,grudge}=d.v,ab=d.ability;
 if(!down){faintCheck(S,ev,null);return}
 faintCheck(S,ev,{s:p,m});if(m.fainted||m.hp<=0)return;
 if(ct&&ab==='aftermath'&&!hasActive(S,['damp'])){if(chip(S,p,m.maxhp/4,ev))say(`${N(m)} is caught in the aftermath!`,'x')}
 if(ab==='innardsout'){if(chip(S,p,done,ev))say(`${N(d)}'s Innards Out hurt ${N(m)}!`,'x')}
 if(grudge&&m.lastMv>=0&&m.pp[m.lastMv]>0){m.pp[m.lastMv]=0;say(`${N(m)}'s ${MV[m.mv[m.lastMv]].n} lost all of its PP due to the grudge!`,'x')}
 if(dbond&&!ally&&m.hp>0){say(`${N(d)} took its attacker down with it!`,'x');dmgHP(S,p,m.hp,ev)}
 faintCheck(S,ev,null);if(m.fainted)return;
 if(['moxie','chillingneigh','asoneglastrier'].includes(m.ability))boost(S,p,{atk:1},ev);
 if(['grimneigh','asonespectrier'].includes(m.ability))boost(S,p,{spa:1},ev);
 if(m.ability==='battlebond'&&!m.bonded&&!m.original&&alive(S,1-sideOf(p))){m.bonded=true;boost(S,p,{atk:1,spa:1,spe:1},ev)}
 if(['beastboost','eelevate'].includes(m.ability))boost(S,p,{[SN[topStat(m)].toLowerCase()]:1},ev)}
// A Future Sight or Doom Desire set up two turns ago lands on whoever stands there now.
function landFuture(S,q,f,ev){const d=act(S,q),src=sourceMon(S,f),mv=MV[f.id],say=t=>ev.push({k:'msg',s:t,c:'x'});if(!d||d.fainted||d===src)return;
 const at=S.sides[f.s].on.indexOf(f.i),out=at>=0&&!src.fainted,p=out?posOf(f.s,at):-1;
 // Once its user has left the field, the attack uses only that Pokémon's plain stats.
 const a=out?src:{...src,it:'none',ability:'',ab:'',bo:{atk:0,def:0,spa:0,spd:0,spe:0,acc:0,eva:0},v:{},status:null,help:0,charged:false,flash:false};
 ev.push({k:'move',s:q,name:N(d),mv:mv.n,t:mv.t,lands:true});
 const mt=moveType(S,a,mv),da=breaker(a,mv)?'':d.ability,ef=effOf(S,a,d,mv,mt.type,da);
 if(ef===0||da==='wonderguard'&&ef<=1){say(`It doesn't affect ${N(d)}...`);return}
 if(d.semi&&a.ability!=='noguard'&&d.ability!=='noguard'||!accurate(S,p,q,mv,a)){ev.push({k:'miss',s:q,name:N(d)});return}
 const cc=critChance(S,a,d,q,mv,da),crit=cc>=1||cc>0&&rnd(S)<cc,r=calc(S,posOf(f.s,Math.max(0,at)),q,mv,{crit,roll:damageRoll(S),a});
 if(d.v.sub&&a.ability!=='infiltrator'){d.v.sub-=Math.min(d.v.sub,r.dmg);say(`The substitute took damage for ${N(d)}!`);if(d.v.sub<=0)breakSub(S,q,ev);return}
 if(!d.busted&&!d.original&&d.ability==='disguise'){d.busted=true;say(`${N(d)}'s disguise took the hit and was busted!`);formChange(S,q,'Mimikyu-Busted',ev);chip(S,q,d.maxhp/8,ev);return}
 const{done}=land(S,p,q,r.dmg,ev,{mv,e:r.e,crit,c:'S',type:r.type,mb:da!==d.ability});if(!out&&sideOf(q)!==f.s){src.sx.out+=done;if(done)sxAdd(src,'pct',done/d.maxhp)}
 if(out&&held(S,src)==='orb'&&done)chip(S,p,src.maxhp/10,ev);berryCheck(S,q,ev);faintCheck(S,ev,{s:posOf(f.s,0),m:src})}
