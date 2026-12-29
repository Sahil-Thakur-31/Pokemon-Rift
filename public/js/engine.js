// Pokémon Rift: helpers, battle rules engine, rival AI and narration. No DOM access at load time.
// Loaded as a classic script; the files share one global scope, in the order index.html lists them.
// ===================== HELPERS =====================
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ls={get(k,d){try{const v=localStorage.getItem('ca6_'+k);return v?JSON.parse(v)??d:d}catch{return d}},set(k,v){try{localStorage.setItem('ca6_'+k,JSON.stringify(v));return true}catch{return false}}};
function rnd(S){let t=(S.r=(S.r+0x6D2B79F5)|0);t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}
const ri=(S,n)=>Math.floor(rnd(S)*n);
const stage=s=>s>=0?(2+s)/2:2/(2-s),astage=s=>s>=0?(3+s)/3:3/(3-s);
function calcStats(b,L){const st=[];for(let i=0;i<6;i++){const base=b.bs[i],iv=b.iv[i],ev=b.ev[i];if(i===0){st.push(SP[b.sp]?.dex===292?1:Math.floor((2*base+iv+Math.floor(ev/4))*L/100)+L+10);continue}
 let v=Math.floor((2*base+iv+Math.floor(ev/4))*L/100)+5;const nm=b.nat[0]===b.nat[1]?1:b.nat[0]===i?1.1:b.nat[1]===i?.9:1;st.push(Math.floor(v*nm))}return st}
function sanitizeBuild(b){
 const id=b.pid!=null?dexIndex.get(+b.pid):clamp(+b.sp|0,0,SP.length-1);
 if(id==null)return build(dexIndex.get(25));
 const o=build(id);
 if(b.pid!=null&&Array.isArray(b.moveNums))b={...b,mv:b.moveNums.map(n=>moveIndex.get(n))};o.nick=String(b.nick||o.nick).slice(0,40);
 if(Array.isArray(b.ty)&&b.ty.length)o.ty=b.ty.slice(0,2).map(t=>clamp(+t|0,0,17)).filter((t,i,a)=>a.indexOf(t)===i);
 if(Array.isArray(b.bs)&&b.bs.length===6)o.bs=b.bs.map(v=>clamp(+v|0,1,255));
 if(Object.hasOwn(AB,b.ab)&&SP[o.sp].abs.includes(b.ab))o.ab=b.ab;if(Object.hasOwn(IT,b.it))o.it=b.it;if(Array.isArray(b.nat))o.nat=[clamp(+b.nat[0]|0,1,5),clamp(+b.nat[1]|0,1,5)];
 if(Array.isArray(b.ev)&&b.ev.length===6){o.ev=b.ev.map(v=>clamp(+v|0,0,252));let s=0;o.ev=o.ev.map(v=>{const k=Math.min(v,510-s);s+=k;return k})}
 if(Array.isArray(b.iv)&&b.iv.length===6)o.iv=b.iv.map(v=>clamp(+v|0,0,31));
 if(b.g==='M'||b.g==='F')o.g=b.g;o.g=genderOf(o);if(b.shiny===true&&DEX_EXTRA_OK()&&DEX_EXTRA.shiny[SP[o.sp].pid])o.shiny=true;
 if(Array.isArray(b.mv)&&b.mv.length){
   const sp=SP[o.sp], ids=b.mv.slice(0,4).map(Number).filter(id=>Number.isInteger(id)&&sp.learn.includes(id));
   if(ids.length)o.mv=[...new Set(ids)];
 }return o}

const DEX_EXTRA_OK=()=>typeof DEX_EXTRA!=='undefined';
// ===================== ENGINE =====================
// Positions: every Pokémon on the field has a position p. Its trainer is p&1 and its slot is p>>1,
// so a single battle uses positions 0 (first trainer) and 1 (second trainer), a double battle 0–3, a triple 0–5.
// What the moves do is in moves.js. This file keeps the state, switching, abilities, items, the order of a turn and the rival.
// The state must stay plain JSON. Lasting effects on a Pokémon live in m.v and end when it leaves the field.
const sideOf=p=>p&1,slotOf=p=>p>>1,posOf=(s,k)=>k*2+s;
const genderOf=b=>{const gr=SP[b.sp]?.gr??4;return gr<0?'N':gr>=8?'F':gr===0?'M':(b.g==='F'||b.g==='M'?b.g:'M')};
const NO_BOOSTS=()=>({atk:0,def:0,spa:0,spd:0,spe:0,acc:0,eva:0});
function mkMon(b,L){const st=calcStats(b,L),ability=b.ab.replace(/^pk_/,'');
 return{...JSON.parse(JSON.stringify(b)),ab:b.ab.startsWith('pk_')?(equivalent[ability]||b.ab):b.ab,ability:b.ab.startsWith('pk_')?ability:'',g:genderOf(b),baseSp:b.sp,
  name:b.nick,st,maxhp:st[0],hp:st[0],status:null,slp:0,tox:0,bo:NO_BOOSTS(),pp:b.mv.map(m=>maxPP(m)),charge:-1,semi:null,lock:-1,proN:0,protect:false,flinch:false,berry:false,fainted:false,
  conf:0,att:null,dis:null,perish:0,v:{},acts:0,sx:{out:0,in:0,ko:0,best:null,close:1,turns:0,pct:0}}}
// Battle stats for the results screen. They only count; nothing in a battle reads them back.
const sxAdd=(m,k,n=1)=>{if(m&&m.sx&&n)m.sx[k]=(m.sx[k]||0)+n};
// What a move did besides damage: status, stat changes, healing, hazards, screens, weather. Compared before and after, credited to the user.
function sxSnap(S){return{sides:S.sides.map(sd=>({hz:sd.hz.rocks+sd.hz.spikes+sd.hz.tspikes+sd.hz.web,scr:(sd.scr.reflect>0)+(sd.scr.light>0)+(sd.scr.veil>0)+(sd.tw>0),
  mons:sd.team.map(m=>[m.status,m.conf>0,Object.values(m.bo).reduce((a,v)=>a+v,0),m.hp])})),wx:S.weather.k,tr:S.terrain.k}}
function sxCredit(S,p,b){const m=act(S,p);if(!m||!b)return;const us=sideOf(p),fs=1-us,a=sxSnap(S);
 a.sides.forEach((sd,s)=>sd.mons.forEach((x,i)=>{const y=b.sides[s].mons[i],mon=S.sides[s].team[i];if(mon.fainted)return;
  if(s!==us){if(!y[0]&&x[0])sxAdd(m,'st');if(!y[1]&&x[1])sxAdd(m,'cf');if(x[2]<y[2])sxAdd(m,'drop',y[2]-x[2])}
  else{if(x[2]>y[2])sxAdd(m,'up',x[2]-y[2]);if(x[3]>y[3])sxAdd(m,'heal',(x[3]-y[3])/mon.maxhp);if(y[0]&&!x[0])sxAdd(m,'cure')}}));
 if(a.sides[fs].hz>b.sides[fs].hz)sxAdd(m,'hz',a.sides[fs].hz-b.sides[fs].hz);if(a.sides[us].hz<b.sides[us].hz)sxAdd(m,'hz',b.sides[us].hz-a.sides[us].hz);
 if(a.sides[us].scr>b.sides[us].scr)sxAdd(m,'scr',a.sides[us].scr-b.sides[us].scr);
 if(a.wx&&a.wx!==b.wx||a.tr&&a.tr!==b.tr)sxAdd(m,'wx')}
const BAG_KIT={hyperpotion:1,superpotion:2,fullheal:1,revive:1,sitrusberry:1};
// A trainer's bag: up to cfg.bag items, from the BAG table. Anything else is dropped.
function cleanBag(kit,cap){const out={};let n=0;for(const [k,v] of Object.entries(kit||{})){if(!BAG[k])continue;const c=clamp(+v|0,0,Math.min(3,cap-n));if(c){out[k]=c;n+=c}}return out}
function newBattle(cfg,teams,names,seed,bags){
 // Pokémon the rules switch off (Legendary, Mega…) sit out and the bench fills in. A side with nobody allowed keeps its team: the screens stop that before a battle starts.
 if(cfg.ban?.length)teams=teams.map(t=>{const ok=t.filter(b=>SP[b.sp]&&spAllowed(SP[b.sp],cfg.ban));return ok.length?ok:t});
 // Official stats: base stats and types changed in the team builder don't count.
 if(cfg.std)teams=teams.map(t=>t.map(b=>SP[b.sp]?{...b,bs:[...SP[b.sp].bs],ty:[...SP[b.sp].ty]}:b));
 const size=Math.min(...teams.map(t=>Math.min(cfg.size,t.length))),n=clamp(cfg.fmt|0||1,1,Math.min(3,size));
 const S={cfg,n,r:seed|0,turn:1,d:0,phase:'lead',rift:null,surge:null,need:[true,true],weather:{k:null,left:0},terrain:{k:null,left:0},room:0,grav:0,magic:0,wonder:0,mud:0,wsp:0,flock:0,field:cfg.start,bag:[],fieldKOs:{},winner:null,
  sides:teams.map((t,i)=>({name:names[i],team:t.slice(0,cfg.size).map(b=>mkMon(b,cfg.lvl)),on:Array(n).fill(-1),hz:{rocks:0,spikes:0,tspikes:0,web:0},scr:{reflect:0,light:0,veil:0},tw:0,mist:0,safe:0,lucky:0,fire:0,rainbow:0,swamp:0,
   fallen:0,downT:-9,fut:[],wish:[],hw:[],lastSw:-99,mis:[],kit:cfg.bag?cleanBag(bags?.[i]??BAG_KIT,cfg.bag):{},follow:-1}))};
 if(cfg.surge)S.rift={next:3+ri(S,2),last:null,n:0};
 applyField(S,[],true);return S}
// The shape a team starts in when it comes from an earlier battle (Rift Tower): HP, status and PP for each Pokémon of a side.
// Part of a battle's record, so a replay or a resumed battle starts from the same place.
function applyCarry(S,carry,s=0){if(!Array.isArray(carry))return S;S.sides[s].team.forEach((m,i)=>{const c=carry[i];if(!c)return;
  m.hp=clamp(c.hp|0,1,m.maxhp);m.status=['brn','par','psn','tox','slp','frz'].includes(c.status)?c.status:null;m.slp=m.status==='slp'?Math.max(1,c.slp|0):0;m.tox=m.status==='tox'?Math.max(1,c.tox|0):0;
  if(Array.isArray(c.pp))m.pp=m.pp.map((p,j)=>c.pp[j]==null?p:clamp(c.pp[j]|0,0,p))});return S}
const act=(S,p)=>{const sd=S.sides[p&1],i=sd?.on[p>>1];return i>=0?sd.team[i]:undefined};
const alive=(S,s)=>S.sides[s].team.filter(m=>!m.fainted).length;
const positions=S=>Array.from({length:S.n*2},(_,i)=>i);
const live=(S,p)=>{const m=act(S,p);return!!m&&!m.fainted};
const actives=S=>positions(S).filter(p=>live(S,p));
// In a triple battle a Pokémon on the far left cannot reach the far right of the other side.
const adj=(S,p,q)=>p!==q&&(S.n<3||(sideOf(p)===sideOf(q)?Math.abs(slotOf(p)-slotOf(q))===1:Math.abs(slotOf(p)+slotOf(q)-2)<=1));
const foes=(S,p,near=true)=>positions(S).filter(q=>sideOf(q)!==sideOf(p)&&live(S,q)&&(!near||adj(S,p,q)));
const allies=(S,p,near=false)=>positions(S).filter(q=>q!==p&&sideOf(q)===sideOf(p)&&live(S,q)&&(!near||adj(S,p,q)));
// The opponent a single-target effect falls on by default: the one straight across, else the nearest one standing.
const foeOf=(S,p)=>live(S,p^1)?p^1:foes(S,p)[0]??foes(S,p,false)[0]??-1;
const posOfMon=(S,m)=>positions(S).find(p=>act(S,p)===m)??-1;
// Illusion: the name and picture everyone sees.
const N=m=>m.ill?m.ill.name:m.name;
const col=p=>sideOf(p)?'r':'b';
// The held item as it works right now: Klutz, Embargo and Magic Room switch it off (but it can still be taken or swapped).
const held=(S,m)=>m.ability==='klutz'||m.v.emb||S.magic?'none':m.it;
const CHOICE=new Set(['scarf','band','visor']),BERRIES=new Set(['berry','sitrus','oran','chesto','figy','liechi','petaya','salac','chilan','occa','passho','wacan','rindo','yache','chople','kebia','shuca','coba','payapa','tanga','charti','kasib','haban','colbur','babiri','roseli']),isBerry=k=>BERRIES.has(k);
// Held items: the type each booster powers up, and the type each resist berry softens (Chilan: any Normal hit).
const TYPE_ITEM={silkscarf:0,charcoal:1,mysticwater:2,magnet:3,miracleseed:4,nevermeltice:5,blackbelt:6,poisonbarb:7,softsand:8,sharpbeak:9,twistedspoon:10,silverpowder:11,hardstone:12,spelltag:13,dragonfang:14,blackglasses:15,metalcoat:16,fairyfeather:17};
const RESIST_BERRY={chilan:0,occa:1,passho:2,wacan:3,rindo:4,yache:5,chople:6,kebia:7,shuca:8,coba:9,payapa:10,tanga:11,charti:12,kasib:13,haban:14,colbur:15,babiri:16,roseli:17};
const ROCKS={damprock:'rain',heatrock:'sun',smoothrock:'sand',icyrock:'snow'};
// Eviolite: a Pokémon that can still evolve. Regional forms count like the species they belong to, a few species only evolve in
// one form (Galarian Corsola, but not Corsola), and dressed-up, Gigantamax and Mega forms never do.
// v9: a battle saved by an older version, which looked only at ordinary forms and played differently in a few details.
const EVO_FORM={83:'Galar',122:'Galar',211:'Hisui',222:'Galar',264:'Galar',550:'White'};
const canEvolve=(m,v9)=>{const s=SP[m.sp];if(!s||typeof DEX_EXTRA==='undefined'||!DEX_EXTRA.next?.[s.dex])return false;if(v9)return!s.alt;
 const f=EVO_FORM[s.dex];if(f)return s.n.includes('-'+f);return!s.alt||s.dex!==25&&/-(Alola|Galar|Hisui|Paldea|Small|Large|Super|Dusk|Roaming)$/.test(s.n)};
// A weather rock makes weather its holder starts last 8 turns instead of 5.
function rockTurns(S,m){if(m&&S.weather.left===5&&S.weather.strong==null&&ROCKS[held(S,m)]===S.weather.k)S.weather.left=8}
// Items that are used up: the holder loses it, and Unburden, Recycle, Pickup and Symbiosis see it go.
function useUp(S,p,k,ev){const m=act(S,p);m.it='none';m.unburden=m.ability==='unburden';m.lastItem=k;(S.used??=[]).push({p,it:k});giveSymbiosis(S,p,ev)}
const weightOf=(m,mb)=>{const w=Math.max(1,(SP[m.sp].w||1)-(m.v?.light||0)),a=mb?'':m.ability;return Math.max(1,a==='heavymetal'?w*2:a==='lightmetal'?Math.floor(w/2):w)};
const contact=(m,mv)=>!!mv.ct&&m.ability!=='longreach';
// Off the ground: Flying types, Levitate, Magnet Rise and Telekinesis, unless Gravity, Ingrain or Smack Down holds it down.
// flying: whether the Flying type counts, too (an Inverse Rift asks about everything else that keeps a Pokémon in the air).
const airborne=(m,S,ability=m.ability,flying=true)=>{const v=m.v||{};if(S?.grav||v.ingrain||v.smack)return false;return flying&&m.ty.includes(9)||ability==='levitate'||ability==='eelevate'||!!v.magnet||!!v.tele||(S?held(S,m):m.it)==='balloon'};
const grounded=(m,S,ability)=>!m.semi&&!airborne(m,S,ability);
function transformInto(m,d,ev,S,p){const fail=()=>{if(!S)ev.push({k:'msg',s:'But it failed!',c:'x'});return false};
 if(!d||d.fainted||m.original||d.original||d.ill||d.v.sub||d.semi)return fail();
 m.original={sp:m.sp,ty:m.tyBackup||m.v.roost||m.ty,st:m.stBack||m.st,mv:m.mv,pp:m.pp,...(({ab,ability})=>({ab,ability}))(m.ng||m.abBackup||m)};delete m.tyBackup;delete m.stBack;delete m.abBackup;delete m.ng;
 const from=d.ng||d;Object.assign(m,{sp:d.sp,ty:[...(d.v.roost||d.ty)],st:[m.st[0],...d.st.slice(1)],mv:[...d.mv],pp:d.mv.map(x=>Math.min(5,MV[x].pp)),ab:from.ab,ability:from.ability,bo:{...d.bo}});
 for(const k of['focus','cheer','laser']){delete m.v[k];if(d.v[k])m.v[k]=d.v[k]}
 ev.push({k:'msg',s:N(m)+' transformed into '+N(d)+'!',c:'x'});
 if(S){ev.push({k:'form',s:p,sp:m.sp,name:N(m),ty:m.ty,hp:m.hp,max:m.maxhp});if(gasOn(S,m))suppress(S,p,ev)}return true}
// ---------- special-rule helpers ----------
const activeMons=S=>actives(S).map(p=>act(S,p));
const hasActive=(S,abs)=>activeMons(S).some(m=>abs.includes(m.ability));
// Weather as it affects battle: Cloud Nine and Air Lock switch weather effects off while either user is out.
function wk(S){return hasActive(S,['cloudnine','airlock'])?null:S.weather.k}
// The weather as this Pokémon's own moves see it: Mega Sol makes them work as if the sunlight were harsh.
// v11: battles saved by older versions, where it only changed the damage of Fire and Water moves.
const wkFor=(S,m)=>m.ability==='megasol'&&!S.cfg.v11?'sun':wk(S);
// Mold Breaker, Turboblaze and Teravolt ignore the target's ability.
const ign=m=>['moldbreaker','turboblaze','teravolt'].includes(m.ability);
// Sheer Force: moves with an added effect hit 1.3× harder and lose the effect (and Life Orb recoil).
const sheer=(m,mv)=>m.ability==='sheerforce'&&mv.c!=='X'&&!!(mv.e.st||mv.e.fl||mv.e.tb&&mv.key!=='tarshot'||mv.e.cf||SEC[mv.key]||['rapidspin','mortalspin','stoneaxe','ceaselessedge','sparklingaria'].includes(mv.key)||(mv.e.sb&&mv.e.sc&&Object.values(mv.e.sb).every(v=>v>0)));
const EXPLODE=new Set(['explosion','selfdestruct','mindblown','mistyexplosion']);
// Abilities that can't be copied by Role Play, Receiver or Entrainment (official flags). Trace also skips them, except Wonder Guard.
const NO_COPY=new Set(['asoneglastrier','asonespectrier','battlebond','comatose','commander','disguise','embodyaspectcornerstone','embodyaspecthearthflame','embodyaspectteal','embodyaspectwellspring','flowergift','forecast','hungerswitch','iceface','illusion','imposter','multitype','neutralizinggas','poisonpuppeteer','powerconstruct','powerofalchemy','protosynthesis','quarkdrive','receiver','rkssystem','schooling','shieldsdown','stancechange','teraformzero','terashell','terashift','trace','wonderguard','zenmode','zerotohero']);
const UNTRACEABLE=new Set([...NO_COPY].filter(a=>a!=='wonderguard'));
// Abilities Neutralizing Gas cannot switch off.
const UNSUPPRESSED=new Set(['multitype','stancechange','schooling','comatose','shieldsdown','disguise','rkssystem','battlebond','powerconstruct','iceface','gulpmissile','zenmode','commander','zerotohero','terashift','asoneglastrier','asonespectrier','neutralizinggas']);
const NERVE=['unnerve','asoneglastrier','asonespectrier'];
const STRONG={desolateland:'sun',primordialsea:'rain',deltastream:'wind'};
// Highest of Atk(1)…Spe(5), used by Protosynthesis, Quark Drive, Beast Boost.
function topStat(m){let i=1;for(let k=2;k<=5;k++)if(m.st[k]>m.st[i])i=k;return i}
const STK=['','atk','def','spa','spd','spe'];
function bestStat(m){let i=1,b=-1;for(let k=1;k<=5;k++){const v=Math.floor(m.st[k]*stage(m.bo[STK[k]]));if(v>b){b=v;i=k}}return i}
const PARADOX=['protosynthesis','quarkdrive'];
const paradoxOn=(S,m)=>!m.original&&(m.ability==='protosynthesis'&&wk(S)==='sun'||m.ability==='quarkdrive'&&S.terrain.k==='electric'||!!m.v?.booster&&PARADOX.includes(m.ability));
// The boosted stat is chosen when the ability switches on (stat stages count) and stays until it switches off.
function paradox(S,m){return paradoxOn(S,m)?(m.v.para||bestStat(m)):0}
// Booster Energy switches it on without the sun or the terrain, once, until its holder leaves (only when ev is given: after the
// entry effects, and when the weather or terrain changes).
function paradoxCheck(S,ev){for(const p of actives(S)){const m=act(S,p);
 if(ev&&held(S,m)==='booster'&&PARADOX.includes(m.ability)&&!m.original&&!paradoxOn(S,m)){useUp(S,p,'booster',ev);m.v.booster=1;ev.push({k:'msg',s:`${N(m)} used its Booster Energy to activate ${ABILITY(m.ability)}!`,c:col(p)})}
 if(paradoxOn(S,m))m.v.para??=bestStat(m);else delete m.v.para}}
const spName=m=>SP[m.sp].n;
function priority(m,mv,S){let p=mv.pr;if(m.ability==='triage'&&(mv.e.hf||mv.e.dr))p+=3;else if(m.ability==='prankster'&&mv.c==='X')p+=1;
 if(m.ability==='galewings'&&mv.t===9&&m.hp===m.maxhp)p+=1;if(S&&mv.key==='grassyglide'&&S.terrain.k==='grassy'&&grounded(m,S))p+=1;return p}
function speed(S,p){const m=act(S,p),W=wk(S),a=m.ability,sd=S.sides[sideOf(p)];let x=1;
 if(a==='unburden'&&m.unburden&&m.it==='none')x*=2;if(a==='quickfeet'&&m.status)x*=1.5;if(held(S,m)==='scarf')x*=1.5;if(sd.tw)x*=2;if(sd.swamp)x*=.25;
 if(a==='chlorophyll'&&W==='sun'||a==='swiftswim'&&W==='rain'||a==='sandrush'&&W==='sand'||a==='slushrush'&&W==='snow'||a==='surgesurfer'&&S.terrain.k==='electric')x*=2;
 if(a==='slowstart'&&m.slow>0)x*=.5;if(paradox(S,m)===5)x*=1.5;
 const v=hr(Math.floor(m.st[5]*stage(m.bo.spe))*x);return m.status==='par'&&a!=='quickfeet'?Math.floor(v/2):v}
// Positions fastest first (slowest first under Trick Room); ties are random.
// Trick Room, or a Slow Rift: slower Pokémon move first. Both at once cancel out.
const twisted=S=>!!S.room!==(S.surge?.k==='slow');
function bySpeed(S,list){const k=list.map(p=>({p,v:(twisted(S)?-1:1)*speed(S,p),r:rnd(S)}));k.sort((a,b)=>b.v-a.v||a.r-b.r);return k.map(x=>x.p)}
function applyField(S,ev,initial){const f=FIELDS[S.field];
 // Primal weather and strong winds stay while their Pokémon is on the field.
 const strong=S.weather.strong!=null&&actives(S).some(p=>STRONG[act(S,p).ability]===S.weather.k);
 if(!strong)S.weather={k:f.w,left:0};S.terrain={k:f.t,left:0};if(!initial){ev.push({k:'field',f:S.field});fieldForms(S,ev,null,S.cfg.v11?undefined:'field')}}
// With arenas following the clock, the season's arenas (and night's) come up more often: they go in the bag twice.
const SEASON_AR={winter:[4,11],spring:[5,8],summer:[1,10],autumn:[9,12]},NIGHT_AR=[7,8];
function nextField(S){const pool=S.cfg.pool.filter(i=>i!==S.field);if(!pool.length)return S.field;let bag=S.bag.filter(i=>pool.includes(i));if(!bag.length){bag=[...pool];if(S.cfg.clock)for(const i of[...(SEASON_AR[S.cfg.season]||[]),...(S.cfg.tod==='night'?NIGHT_AR:[])])if(pool.includes(i))bag.push(i)}
 const i=ri(S,bag.length);const f=bag[i];bag.splice(i,1);S.bag=bag;return f}
// Weather set by a move or ability. Primal weather and strong winds can only be replaced by each other.
function setWeather(S,k,ev,holder){const old=S.weather;
 if(old.strong!=null&&!(holder&&STRONG[holder.ability])&&actives(S).some(p=>STRONG[act(S,p).ability]===old.k)){ev.push({k:'msg',s:{sun:'The extremely harsh sunlight was not lessened at all!',rain:'There is no relief from this heavy rain!',wind:'The mysterious strong winds blow on regardless!'}[old.k],c:'x'});return false}
 S.weather={k,left:holder&&STRONG[holder.ability]?0:5};if(holder&&STRONG[holder.ability])S.weather.strong=1;ev.push({k:'wx',w:k});fieldForms(S,ev,null,'wx');return true}
function setTerrain(S,k,ev){S.terrain={k,left:5};ev.push({k:'tr',t:k});fieldForms(S,ev,null,'tr')}
// A Pokémon left: end primal weather or strong winds if nobody else keeps them going.
function strongEnds(S,m,ev){if(!STRONG[m.ability]||S.weather.k!==STRONG[m.ability]||S.weather.strong==null)return;
 if(activeMons(S).some(x=>x!==m&&STRONG[x.ability]===S.weather.k))return;S.weather={k:null,left:0};ev.push({k:'msg',s:{sun:'The harsh sunlight faded.',rain:'The heavy rain has lifted!',wind:'The mysterious strong winds have dissipated!'}[STRONG[m.ability]],c:'x'});ev.push({k:'wx',w:null});fieldForms(S,ev,null,'wx')}
function dmgHP(S,p,amt,ev){const m=act(S,p);amt=Math.max(0,Math.min(m.hp,amt));m.hp-=amt;if(amt&&m.hp<=0)downNow(S,m);m.sx.in+=amt;if(amt)m.hurt=true;ev.push({k:'hp',s:p,hp:m.hp,max:m.maxhp});if(amt&&m.hp>0)berryCheck(S,p,ev);return amt}
// Indirect damage: weather, status, recoil, hazards, items and contact abilities. At least 1 HP. Magic Guard blocks all of it.
function chip(S,p,amt,ev){const m=act(S,p);if(!m||m.fainted||m.hp<=0||m.ability==='magicguard'||!(amt>0))return 0;return dmgHP(S,p,Math.max(1,Math.floor(amt)),ev)}
function heal(S,p,amt,ev,why){const m=act(S,p);if(!m||m.fainted||m.hp<=0||m.hp>=m.maxhp||m.v.healb)return 0;amt=Math.min(m.maxhp-m.hp,Math.max(1,Math.floor(amt)));m.hp+=amt;ev.push({k:'heal',s:p,hp:m.hp,max:m.maxhp,why});return amt}
// ---------- forms ----------
// Battle forms change species (and so stats, types and picture) but keep HP, moves and ability.
const SPN=new Map();for(const s of SP)if(!SPN.has(s.n))SPN.set(s.n,s.id);
const KEEP_FORM=new Set(['Palafin-Hero','Zygarde-Complete','Mimikyu-Busted','Eiscue-Noice','Terapagos-Terastal']);
function formChange(S,p,name,ev,msg){const m=act(S,p),id=typeof name==='number'?name:SPN.get(name);if(id==null||!m||m.sp===id||m.original)return false;
 const s=SP[id],old=m.maxhp;m.sp=id;m.ty=[...s.ty];m.bs=[...s.bs];const st=calcStats({...m,sp:id},S.cfg.lvl);m.st=[m.st[0],...st.slice(1)];
 if(st[0]!==old&&SP[m.baseSp].dex===s.dex&&name==='Zygarde-Complete'){m.maxhp=st[0];m.st[0]=st[0];m.hp=Math.min(m.maxhp,m.hp+st[0]-old)}
 delete m.tyBackup;delete m.stBack;delete m.v.roost;ev.push({k:'form',s:p,sp:id,name:N(m),ty:m.ty,hp:m.hp,max:m.maxhp});if(msg)ev.push({k:'msg',s:msg,c:col(p)});return true}
// Minior colours: shell (Meteor) form ↔ core form.
function miniorCore(id){const n=SP[id].n;if(n==='Minior')return SPN.get('Minior Red');const m=n.match(/^Minior (\w+) Meteor$/);return m?SPN.get('Minior-'+m[1]):null}
function miniorShell(id){const n=SP[id].n;if(n==='Minior Red')return SPN.get('Minior');const m=n.match(/^Minior-(\w+)$/);return m?SPN.get('Minior '+m[1]+' Meteor'):null}
const isMeteor=m=>/^Minior( \w+ Meteor)?$/.test(spName(m));
// Forms that follow the weather or terrain.
function fieldForms(S,ev,only,kind){const W=wk(S);
 for(const p of actives(S)){const m=act(S,p),n=spName(m);if(only!=null&&p!==only)continue;
  if(m.ability==='forecast'&&n.startsWith('Castform'))formChange(S,p,{sun:'Castform-Sunny',rain:'Castform-Rainy',snow:'Castform-Snowy'}[W]||'Castform',ev,`${N(m)} transformed!`);
  if(m.ability==='iceface'&&kind!=='tr'&&n==='Eiscue-Noice'&&W==='snow'){m.busted=false;formChange(S,p,'Eiscue',ev,`${N(m)}'s Ice Face was restored!`)}
  if(m.ability==='mimicry'&&kind!=='wx'){const t={electric:3,grassy:4,misty:17,psychic:10}[S.terrain.k];const want=t!=null?[t]:[...SP[m.sp].ty];
   if(want.join()!==m.ty.join()){m.ty=want;ev.push({k:'msg',s:t!=null?`${N(m)} became the ${TY[t]} type!`:`${N(m)} returned to its original type!`,c:col(p)})}}}
 paradoxCheck(S,kind&&!S.entry?ev:null)}
// Battle-only forms that change at the end of each turn or on entry.
function hpForms(S,p,ev,entry){const m=act(S,p);if(!m||m.fainted||m.original)return;const n=spName(m),half=m.hp*2<=m.maxhp;
 if(m.ability==='zenmode'&&!entry&&n.startsWith('Darmanitan')){const galar=n.includes('Galar');
  if(half&&!n.endsWith('Zen'))formChange(S,p,galar?'Darmanitan-Galar-Zen':'Darmanitan-Zen',ev,`${N(m)} entered Zen Mode!`);
  else if(!half&&n.endsWith('Zen'))formChange(S,p,galar?'Darmanitan-Galar':'Darmanitan',ev,`${N(m)} left Zen Mode!`)}
 if(m.ability==='schooling'&&n.startsWith('Wishiwashi')&&S.cfg.lvl>=20){if(m.hp*4>m.maxhp)formChange(S,p,'Wishiwashi-School',ev,`${N(m)} formed a school!`);else formChange(S,p,'Wishiwashi',ev,`${N(m)} stopped schooling!`)}
 if(m.ability==='shieldsdown'&&n.startsWith('Minior')){if(!half&&!isMeteor(m)){const id=miniorShell(m.sp);if(id!=null)formChange(S,p,id,ev,`${N(m)}'s shell rebuilt itself!`)}
  else if(half&&isMeteor(m)){const id=miniorCore(m.sp);if(id!=null)formChange(S,p,id,ev,`${N(m)}'s shields went down!`)}}
 if(m.ability==='powerconstruct'&&!entry&&n.startsWith('Zygarde')&&n!=='Zygarde-Complete'&&half)formChange(S,p,'Zygarde-Complete',ev,`You sense the presence of many! ${N(m)} transformed into its Complete Forme!`)}
// ---------- held berries ----------
const nerved=(S,p)=>foes(S,p,false).some(q=>NERVE.includes(act(S,q).ability));
// Eats the held berry: Ripen doubles it, Cheek Pouch adds healing, Cud Chew remembers it, Harvest can regrow it.
// again: the berry isn't the one being held (Bug Bite, Fling, Cud Chew), so the held item stays.
function eatBerry(S,p,ev,k=act(S,p).it,again=false){const m=act(S,p),ripe=m.ability==='ripen'?2:1,name=itemName(m,k);let done=true;
 if(!again){m.it='none';m.unburden=m.ability==='unburden';m.lastBerry=k;m.lastItem=k;(S.used??=[]).push({p,it:k});giveSymbiosis(S,p,ev)}
 if(m.ability==='ripen')ev.push({k:'msg',s:`${N(m)}'s Ripen made the ${name} stronger!`,c:col(p)});
 if(k==='berry'){if(m.status||m.conf){m.status=null;m.tox=0;m.conf=0;delete m.v.night;ev.push({k:'msg',s:`${N(m)}'s ${name} cured it!`,c:'x'});ev.push({k:'status',s:p,st:null,name:N(m)})}}
 else if(k==='chesto'){if(m.status==='slp'){m.status=null;delete m.v.night;ev.push({k:'msg',s:`${N(m)}'s ${name} woke it up!`,c:'x'});ev.push({k:'status',s:p,st:null,name:N(m)})}else done=false}
 else if(k==='sitrus')heal(S,p,Math.floor(m.maxhp/4)*ripe,ev,name);
 else if(k==='oran')heal(S,p,10*ripe,ev,name);
 else if(k==='figy'){heal(S,p,Math.floor(m.maxhp/3)*ripe,ev,name);if(m.nat&&m.nat[1]===1&&m.nat[0]!==1)confuse(S,p,ev)}
 else{const st={liechi:'atk',petaya:'spa',salac:'spe'}[k];if(st)boost(S,p,{[st]:ripe},ev)}
 if(done&&m.ability==='cheekpouch')heal(S,p,m.maxhp/3,ev,'Cheek Pouch');
 if(done&&m.ability==='cudchew'&&!again)m.cud={it:k,n:S.inResidual?1:2};
 m.berry=true;m.ate=true}
// Berries that trigger on low HP. Gluttony eats the 1/4-HP ones at 1/2 HP instead.
function berryCheck(S,p,ev){const m=act(S,p);if(!m||m.fainted||m.hp<=0||nerved(S,p))return;const k=held(S,m),low=m.hp*(m.ability==='gluttony'?2:4)<=m.maxhp,half=m.hp*2<=m.maxhp;
 if(m.v.healb&&['sitrus','oran','figy'].includes(k))return;
 if((k==='sitrus'||k==='oran')&&half||['figy','liechi','petaya','salac'].includes(k)&&low)eatBerry(S,p,ev)}
// Symbiosis: when a partner uses up its held item, the Symbiosis Pokémon passes its own item over.
function giveSymbiosis(S,p,ev){for(const q of allies(S,p)){const x=act(S,q);if(x.ability==='symbiosis'&&x.it!=='none'){const it=x.it;x.it='none';x.unburden=x.ability==='unburden';act(S,p).it=it;act(S,p).unburden=false;ev.push({k:'msg',s:`${N(x)} shared its ${itemName(x,it)} with ${N(act(S,p))}!`,c:col(q)});return}}}
// Order in which HP reached 0: Pokémon faint in that order, so the last one down decides a double knockout.
function downNow(S,m){m.down=S.downN=(S.downN||0)+1}
function faintCheck(S,ev,killer){const ko=positions(S).filter(p=>{const m=act(S,p);return m&&!m.fainted&&m.hp<=0}).sort((a,b)=>(act(S,a).down||0)-(act(S,b).down||0));for(const p of ko){const m=act(S,p);if(m&&!m.fainted&&m.hp<=0){const s=sideOf(p),sd=S.sides[s];
 m.fainted=true;m.charge=-1;m.semi=null;m.ill=null;m.conf=0;m.att=null;m.perish=0;m.recharging=false;m.exit=false;if(m.v.roost&&!m.tyBackup)m.ty=m.v.roost;m.v={};
 // The last Pokémon to go down decides a battle in which both teams run out: that side wins.
 sd.fallen++;sd.downT=S.phase==='replace'&&!S.q?S.turn-1:S.turn;S.lastFaint=s;ev.push({k:'faint',s:p,name:N(m)});
 S.fieldKOs[S.field]=(S.fieldKOs[S.field]||0)+1;if(killer&&sideOf(killer.s)!==s)killer.m.sx.ko++;
 leaving(S,p,m,ev);
 for(const q of actives(S))if(act(S,q).ability==='soulheart')boost(S,q,{spa:1},ev);
 // Receiver and Power of Alchemy take over a fallen partner's ability.
 for(const q of allies(S,p)){const x=act(S,q);if(['receiver','powerofalchemy'].includes(x.ability)&&m.ability&&!NO_COPY.has(m.ability)){ev.push({k:'msg',s:`${N(x)} received ${ABILITY(m.ability)}!`,c:col(q)});setAb(S,q,m.ability,ev)}}}}}
// Safeguard keeps status problems and confusion caused by others away.
const guarded=(S,p,by)=>!!S.sides[sideOf(p)].safe&&by!==act(S,p)&&by?.ability!=='infiltrator';
// by: the Pokémon causing the status, if any. o.mb: the target's ability is ignored (Mold Breaker).
function canStatus(S,p,st,by,o={}){const m=typeof p==='number'?act(S,p):p;if(!m||m.fainted||m.status||m.ability==='comatose')return false;const mb=o.mb??(!!by&&by!==m&&ign(by));
 const pp=typeof p==='number'?p:posOfMon(S,m),team=pp>=0?[m,...allies(S,pp).map(q=>act(S,q))]:[m],ab=mb?'':m.ability,tox=st==='psn'||st==='tox';
 if(ab==='purifyingsalt'||ab==='leafguard'&&wk(S)==='sun'||m.ability==='shieldsdown'&&isMeteor(m))return false;
 if(!mb&&(st==='slp'&&team.some(x=>x.ability==='sweetveil')||tox&&team.some(x=>x.ability==='pastelveil')||m.ty.includes(4)&&by!==m&&team.some(x=>x.ability==='flowerveil')))return false;
 if(({par:['limber'],brn:['waterveil','waterbubble','thermalexchange'],frz:['magmaarmor'],psn:['immunity'],tox:['immunity'],slp:['insomnia','vitalspirit']}[st]||[]).includes(ab))return false;
 // Yawn only needs the target to be able to fall asleep later: Misty Terrain and an uproar stop the sleep itself, not the drowsiness.
 if(!o.yawn&&S.terrain.k==='misty'&&grounded(m,S)||st==='slp'&&(S.terrain.k==='electric'&&grounded(m,S)||!o.yawn&&activeMons(S).some(x=>x.v.upr)))return false;
 if(st==='brn'&&m.ty.includes(1)||st==='par'&&m.ty.includes(3)||st==='frz'&&(m.ty.includes(5)||wk(S)==='sun'))return false;
 return!(tox&&(m.ty.includes(7)||m.ty.includes(16))&&by?.ability!=='corrosion')}
const SNAME={brn:'burned',par:'paralyzed',frz:'frozen solid',psn:'poisoned',tox:'badly poisoned',slp:'asleep'};
function setStatus(S,p,st,ev,by,o={}){const m=act(S,p);if(!m||m.hp<=0||guarded(S,p,by)||!canStatus(S,p,st,by,o))return false;m.status=st;if(st==='slp')m.slp=2+ri(S,3);if(st==='tox')m.tox=1;ev.push({k:'status',s:p,st,name:N(m)});
 // Limber, Insomnia and the like cure a status that got past them because the attacker ignored abilities.
 if(o.mb)abilityCures(S,p,ev);
 const it=held(S,m);if((it==='berry'||it==='chesto'&&st==='slp')&&!nerved(S,p))eatBerry(S,p,ev);
 const bp=by?posOfMon(S,by):-1;
 // Synchronize passes burn, poison and paralysis back to the Pokémon that caused it.
 if(by&&by!==m&&m.ability==='synchronize'&&['brn','par','psn','tox'].includes(st)&&bp>=0&&!by.fainted){ev.push({k:'msg',s:`${N(m)}'s Synchronize activated!`,c:'x'});setStatus(S,bp,st,ev,null)}
 // Poison Puppeteer: Pecharunt's poison also confuses.
 if(by&&by!==m&&by.ability==='poisonpuppeteer'&&spName(by).startsWith('Pecharunt')&&['psn','tox'].includes(st))confuse(S,p,ev,false,by);
 return true}
function confuse(S,p,ev,loud,by,min=2,mb=false){const m=act(S,p);if(!m||m.fainted||m.hp<=0)return false;
 if(by&&guarded(S,p,by)){if(loud)ev.push({k:'msg',s:`${N(m)} is protected by Safeguard!`,c:'x'});return false}
 if(m.conf>0||m.ability==='owntempo'&&!(mb||by&&by!==m&&ign(by))||S.terrain.k==='misty'&&grounded(m,S)){if(loud)ev.push({k:'msg',s:m.conf>0?`${N(m)} is already confused!`:`${N(m)} doesn't become confused!`,c:'x'});return false}
 m.conf=min+ri(S,6-min);ev.push({k:'msg',s:`${N(m)} became confused!`,c:col(p)});if(held(S,m)==='berry'&&!nerved(S,p))eatBerry(S,p,ev);return true}
// Infatuation needs one male and one female. Oblivious and Aroma Veil (on the target's side) stop it.
function attract(S,p,by,ev,loud,mb=false){const m=act(S,p),bp=posOfMon(S,by);const team=m?[m,...allies(S,p).map(q=>act(S,q))]:[];
 if(!m||m.fainted||bp<0||m.att||m.g==='N'||by.g==='N'||m.g===by.g||!(mb||ign(by))&&(m.ability==='oblivious'||team.some(x=>x.ability==='aromaveil'))){if(loud)ev.push({k:'msg',s:`It doesn't affect ${N(m)}...`,c:'x'});return false}
 m.att=refOf(S,bp);ev.push({k:'msg',s:`${N(m)} fell in love with ${N(by)}!`,c:col(p)});return true}
// The last move can't be used for four turns. now: the target is moving at this very moment (Cursed Body).
function disable(S,p,i,ev,now,mb=false){const m=act(S,p),team=m?[m,...allies(S,p).map(q=>act(S,q))]:[];
 if(!m||m.fainted||i==null||i<0||m.dis||!(m.pp[i]>0)||!mb&&team.some(x=>x.ability==='aromaveil'))return false;
 m.dis={i,left:now||willMove(S,p)?4:5};ev.push({k:'msg',s:`${N(m)}'s ${MV[m.mv[i]].n} was disabled!`,c:col(p)});return true}
// Changes stat stages. hostile: caused by somebody else, so it can be blocked; src: that Pokémon's position (Mirror Armor reflects it there).
// o.raw ignores Contrary and Simple, o.quiet leaves out the messages, o.mb ignores the target's ability. Returns true if anything changed.
function boost(S,p,b,ev,hostile=false,src=null,o={}){const m=act(S,p);if(!m||m.fainted||m.hp<=0)return false;let dropped=0,any=false,mist=false,fell=false;const gained={};
 const x=src!=null&&src>=0?act(S,src):null,mb=o.mb??(!!x&&x!==m&&ign(x)),team=[m,...allies(S,p).map(q=>act(S,q))],sd=S.sides[sideOf(p)],ab=mb?'':m.ability;
 for(const k in b){let n=b[k];if(!n)continue;if(!o.raw){if(ab==='contrary')n=-n;else if(ab==='simple')n*=2}
  if(hostile&&n<0&&src!==p){
   if(sd.mist&&x?.ability!=='infiltrator'){if(!mist)ev.push({k:'msg',s:`${N(m)} is protected by the mist!`,c:'x'});mist=true;continue}
   if(held(S,m)==='amulet'){ev.push({k:'msg',s:`${N(m)}'s Clear Amulet prevented the stat drop!`,c:'x'});continue}
   if(['clearbody','whitesmoke'].includes(ab)||m.ability==='fullmetalbody'||({atk:'hypercutter',def:'bigpecks',acc:'keeneye'})[k]===ab&&ab||k==='acc'&&['illuminate','mindseye'].includes(ab)||!mb&&m.ty.includes(4)&&team.some(y=>y.ability==='flowerveil')){ev.push({k:'msg',s:N(m)+' prevented the stat drop!',c:'x'});continue}
   if(ab==='mirrorarmor'&&x&&!o.bounced){if(m.bo[k]>-6&&live(S,src)){ev.push({k:'msg',s:`${N(m)}'s Mirror Armor reflected the stat drop!`,c:'x'});boost(S,src,{[k]:n},ev,true,p,{bounced:true})}continue}}
  const old=m.bo[k];m.bo[k]=clamp(old+n,-6,6);const d=m.bo[k]-old;if(d){any=true}if(d<0){m.dropped=true;fell=true;if(hostile)dropped++}if(d>0){m.raised=true;gained[k]=d}
  if(!o.quiet)ev.push({k:'msg',s:d===0?`${N(m)}'s ${k.toUpperCase()} won't go any ${n>0?'higher':'lower'}!`:`${N(m)}'s ${k.toUpperCase()} ${d>0?'rose':'fell'}${Math.abs(d)>2?' drastically':Math.abs(d)>1?' sharply':''}!`,c:col(p),...(d?{bp:p,bk:k,bv:m.bo[k]}:{})})}
 // Defiant and Competitive answer each lowered stat.
 if(dropped&&!(x&&sideOf(src)===sideOf(p))&&['defiant','competitive'].includes(m.ability))for(let j=0;j<dropped;j++)boost(S,p,m.ability==='defiant'?{atk:2}:{spa:2},ev);
 // Opportunist copies a foe's stat boosts straight away.
 if(Object.keys(gained).length&&!S.opp){S.opp=true;try{for(const q of foes(S,p,false)){const y=act(S,q);if(y.ability==='opportunist'){ev.push({k:'msg',s:`${N(y)} copied the boosts with Opportunist!`,c:col(q)});boost(S,q,gained,ev)}}}finally{S.opp=false}}
 // White Herb puts lowered stats back to normal, once.
 if(fell&&held(S,m)==='whiteherb'&&m.hp>0&&Object.values(m.bo).some(v=>v<0)){for(const k in m.bo)if(m.bo[k]<0)m.bo[k]=0;useUp(S,p,'whiteherb',ev);ev.push({k:'msg',s:`${N(m)} returned its stats to normal using its White Herb!`,c:col(p)})}
 return any}
// Who can't switch out by choice: moves that trap, and trapping abilities. Ghost types always escape.
function trapped(S,p){const m=act(S,p);if(!m||m.fainted||m.ty.includes(13))return false;const v=m.v;
 if(v.ingrain||v.noret||S.flock||v.octo||v.trap&&stillOut(S,v.trap)||v.bound&&stillOut(S,v.bound))return true;
 return foes(S,p).some(q=>{const f=act(S,q);return (f.ability==='shadowtag'&&m.ability!=='shadowtag')||(f.ability==='arenatrap'&&grounded(m,S))||(f.ability==='magnetpull'&&m.ty.includes(16))})}
// Neutralizing Gas: other Pokémon's abilities stop working while it is out.
const gasOn=(S,except)=>activeMons(S).some(x=>x!==except&&x.ability==='neutralizinggas'&&!x.original);
function suppress(S,p,ev){const m=act(S,p);if(!m||m.ng||!m.ability||UNSUPPRESSED.has(m.ability)&&!(m.ability==='commander'&&!m.cmd))return;m.unburden=false;
 if(m.ability==='slowstart')m.slow=0;if(m.ill){m.ill=null;ev.push({k:'form',s:p,sp:m.sp,name:m.name,ty:m.ty,hp:m.hp,max:m.maxhp})}
 m.ng={ab:m.ab,ability:m.ability};m.ab='';m.ability='';strongEnds(S,{ability:m.ng.ability},ev)}
function unsuppress(S,ev){for(const p of bySpeed(S,actives(S))){const m=act(S,p);if(m.ng){m.ab=m.ng.ab;m.ability=m.ng.ability;delete m.ng;startAbility(S,p,ev,true)}}}
// ---------- switching ----------
// What Baton Pass hands over: stat stages and most lasting effects. Shed Tail passes only the substitute.
const PASSED=['sub','seed','curse','aqua','ingrain','magnet','tele','healb','emb','gastro','focus','cheer','laser','aim','ptrick','taunt','tar','octo','noret','throat','bound'];
const passOn=m=>({bo:{...m.bo},conf:m.conf,perish:m.perish,charged:m.charged,v:Object.fromEntries(PASSED.filter(k=>m.v[k]).map(k=>[k,m.v[k]]))});
function switchIn(S,p,i,ev,lead,noStart,pass){const s=sideOf(p),sd=S.sides[s];sd.on[slotOf(p)]=i;const m=act(S,p);m.lock=-1;m.proN=0;m.proT=0;
 // S.q is only there while a turn is being played, so this is a Pokémon that came in during the turn.
 m.swapped=!!S.q;m.acts=0;m.shifted=false;m.loaf=false;m.charged=!!pass?.charged;m.flinch=false;m.slow=m.ability==='slowstart'?5:0;
 m.conf=0;m.att=null;m.dis=null;m.perish=0;m.help=0;m.exit=false;m.ill=null;m.v={};m.bo=NO_BOOSTS();m.lastMv=m.lastId=m.lastUse=null;m.usedMv=[];m.failed=m.failPrev=m.hurt=m.dropped=m.raised=false;m.hitBy=null;m.hurtBy=[];
 if(pass){delete m.v.para;m.bo=pass.bo||m.bo;m.conf=pass.conf||0;m.perish=pass.perish||0;m.v={...pass.v};delete m.v.booster}
 // Illusion: it looks like the last healthy Pokémon in the party.
 if(m.ability==='illusion'&&!gasOn(S,m)){for(let j=sd.team.length-1;j>=0;j--){const x=sd.team[j];if(x===m)break;if(!x.fainted&&!sd.on.includes(j)){m.ill={name:x.name,sp:x.sp,ty:[...x.ty]};break}}}
 ev.push({k:'switch',s:p,i,name:N(m),sp:m.ill?m.ill.sp:m.sp,ty:m.ill?m.ill.ty:m.ty,hp:m.hp,max:m.maxhp,lead,ill:m.ill?1:0});
 if(m.v.sub)ev.push({k:'sub',s:p,on:true});
 if(m.v.ptrick){m.stBack??=[...m.st];[m.st[1],m.st[2]]=[m.st[2],m.st[1]]}
 if(m.v.gastro){if(m.ability&&!CANT_SUPPRESS.has(m.ability)){m.abBackup??={ab:m.ab,ability:m.ability};m.ab=m.ability=''}else delete m.v.gastro}
 // Healing Wish and Lunar Dance wait for the first Pokémon that needs them.
 const gift=sd.hw?.[slotOf(p)];if(gift&&(m.hp<m.maxhp||m.status||gift==='lunar'&&m.pp.some((x,j)=>x<maxPP(m.mv[j])))){sd.hw[slotOf(p)]=null;ev.push({k:'msg',s:gift==='lunar'?`${N(m)} became cloaked in mystical moonlight!`:`The healing wish came true for ${N(m)}!`,c:col(p)});
  if(m.status){m.status=null;m.tox=0;ev.push({k:'status',s:p,st:null,name:N(m)})}heal(S,p,m.maxhp,ev,gift==='lunar'?'Lunar Dance':'Healing Wish');if(gift==='lunar')m.pp=m.mv.map(x=>maxPP(x))}
 if(held(S,m)==='balloon')ev.push({k:'msg',s:`${N(m)} floats in the air with its Air Balloon!`,c:col(p)});
 // Heavy-Duty Boots keep every entry hazard off. A grounded Poison type still clears Toxic Spikes away in them.
 const boots=held(S,m)==='boots';
 if(boots&&!S.cfg.v9&&sd.hz.tspikes&&m.ty.includes(7)&&grounded(m,S)&&m.hp>0){sd.hz.tspikes=0;ev.push({k:'msg',s:`${N(m)} absorbed the Toxic Spikes!`,c:'x'})}
 if(!boots&&sd.hz.rocks&&chip(S,p,m.maxhp*(S.cfg.v11?eff(12,m.ty):effNow(S,12,m.ty))/8,ev))ev.push({k:'msg',s:`Jagged shards dig into ${N(m)}!`,c:'x'});
 if(!boots&&grounded(m,S)&&m.hp>0){if(sd.hz.spikes&&chip(S,p,m.maxhp*[0,1/8,1/6,1/4][sd.hz.spikes],ev))ev.push({k:'msg',s:`${N(m)} is hurt by the spikes!`,c:'x'});
  if(sd.hz.tspikes&&m.hp>0){if(m.ty.includes(7)){sd.hz.tspikes=0;ev.push({k:'msg',s:`${N(m)} absorbed the Toxic Spikes!`,c:'x'})}else setStatus(S,p,sd.hz.tspikes>1?'tox':'psn',ev)}
  if(sd.hz.web&&m.hp>0){ev.push({k:'msg',s:`${N(m)} is caught in a Sticky Web!`,c:'x'});const src=posOf(1-s,0);boost(S,p,{spe:-1},ev,true,live(S,src)?src:null)}}
 faintCheck(S,ev,null);
 if(m.fainted||noStart)return;
 if(gasOn(S,m)&&m.ability!=='neutralizinggas')suppress(S,p,ev);
 entering(S);startAbility(S,p,ev,false);entered(S,ev)}
// What an ability does when its Pokémon enters, or when it gets the ability later (restart).
function startAbility(S,p,ev,restart){const m=act(S,p);if(!m||m.fainted)return;const say=t=>ev.push({k:'msg',s:t,c:col(p)});const fs=foes(S,p),all=foes(S,p,false);
 if(m.ability==='neutralizinggas'&&!m.original){say('Neutralizing gas filled the area!');for(const q of actives(S))if(q!==p)suppress(S,q,ev);return}
 if(['cloudnine','airlock'].includes(m.ability)&&S.weather.k)fieldForms(S,ev,null,'wx');
 // Tera Shift changes Terapagos for good, and its new form has Tera Shell.
 if(m.ability==='terashift'&&spName(m)==='Terapagos'&&formChange(S,p,'Terapagos-Terastal',ev,`${N(m)} transformed with Tera Shift!`)){m.ability='terashell';m.ab=equivalent.terashell||'pk_terashell'}
 if(m.ability==='zerotohero'&&spName(m)==='Palafin-Hero'&&!m.hero){m.hero=true;say(`${N(m)} underwent a heroic transformation!`)}
 if(m.ability==='teraformzero'&&!m.zeroed&&(S.weather.k||S.terrain.k)){m.zeroed=true;S.weather={k:null,left:0};S.terrain={k:null,left:0};say(`${N(m)}'s Teraform Zero cleared the weather and terrain!`);ev.push({k:'wx',w:null});ev.push({k:'tr',t:null});if(!S.cfg.v11)fieldForms(S,ev,null,'field')}
 hpForms(S,p,ev,true);
 // Imposter copies the foe opposite, and then the copied ability starts as if it were its own.
 if(m.ability==='imposter'&&!restart){const q=posOf(1-sideOf(p),S.n-1-slotOf(p));if(transformInto(m,act(S,q),ev,S,p)&&m.ability&&m.ability!=='imposter'){startAbility(S,p,ev,true);return}}
 // Trace copies a foe's ability first, so the copied ability's entry effect (e.g. Intimidate) also runs.
 if(m.ability==='trace')traceNow(S,p,ev);
 const weather=entryWeather[m.ability]||(m.ability==='deltastream'?'wind':null),terrain=entryTerrain[m.ability];
 if(weather&&!(S.weather.k===weather&&(S.weather.strong!=null||!STRONG[m.ability]))&&setWeather(S,weather,ev,m))rockTurns(S,m);
 if(terrain&&S.terrain.k!==terrain)setTerrain(S,terrain,ev);
 fieldForms(S,ev,p);
 if(m.ability==='windrider'&&S.sides[sideOf(p)].tw)boost(S,p,{atk:1},ev);
 // Supreme Overlord counts the fallen when it comes in.
 if(m.ability==='supremeoverlord'){m.lord=Math.min(5,S.sides[sideOf(p)].fallen||0);if(m.lord)say(`${N(m)} gained strength from the fallen!`)}
 // Truant picked up after acting this turn (or with nothing left to do) means loafing next turn.
 if(m.ability==='truant'&&restart&&!m.swapped&&(m.movedT===S.turn||!willMove(S,p)))m.loaf=true;
 if(m.ability==='gorillatactics')m.lock=-1;
 if(!m.usedEntry&&['dauntlessshield','intrepidsword'].includes(m.ability)){boost(S,p,m.ability==='intrepidsword'?{atk:1}:{def:1},ev);m.usedEntry=true}
 pastelVeil(S,p,ev);
 if(m.ability==='slowstart'){if(restart)m.slow=5;if(m.slow>0)say(`${N(m)} can't get it going!`)}
 if(NERVE.includes(m.ability)&&all.length)say(`${S.sides[1-sideOf(p)].name}'s team is too nervous to eat Berries!`);
 if(m.ability==='screencleaner'&&S.sides.some(x=>Object.values(x.scr).some(v=>v))){for(const x of S.sides)x.scr={reflect:0,light:0,veil:0};say(`${N(m)}'s Screen Cleaner removed every screen!`)}
 // Partner abilities (double and triple battles).
 const pals=allies(S,p,true);
 if(m.ability==='costar'&&pals.length){const x=act(S,pals[0]);m.bo={...x.bo};for(const k of['focus','cheer','laser']){delete m.v[k];if(x.v[k])m.v[k]=x.v[k]}say(`${N(m)} copied ${N(x)}'s stat changes!`)}
 if(m.ability==='curiousmedicine')for(const q of pals){const x=act(S,q);if(Object.values(x.bo).some(v=>v)){x.bo=NO_BOOSTS();say(`${N(x)}'s stat changes were removed!`)}}
 if(m.ability==='hospitality')for(const q of pals)heal(S,q,act(S,q).maxhp/4,ev,'Hospitality');
 commander(S,ev);
 if(!all.length)return;
 if(m.ability==='intimidate'){ev.push({k:'msg',s:`${N(m)}'s Intimidate glares down the opposing side!`,c:'x'});
  for(const q of fs){const fo=act(S,q);
  if(fo.v.sub||fo.cmd)ev.push({k:'msg',s:`${N(fo)} is not intimidated!`,c:'x'});
  else if(fo.ability==='innerfocus')ev.push({k:'msg',s:`${N(fo)} is unshaken thanks to Inner Focus!`,c:'x'});
  else if(fo.ability==='guarddog')boost(S,q,{atk:1},ev);
  else if(['owntempo','oblivious','scrappy'].includes(fo.ability))ev.push({k:'msg',s:`${N(fo)} is not intimidated!`,c:'x'});
  // Rattled answers only an Attack drop that really happened.
  else if(boost(S,q,{atk:-1},ev,true,p)&&fo.ability==='rattled')boost(S,q,{spe:1},ev)}}
 if(m.ability==='download'){let def=0,spd=0;for(const q of all){const fo=act(S,q);def+=Math.floor(fo.st[2]*stage(fo.bo.def));spd+=Math.floor(fo.st[4]*stage(fo.bo.spd))}boost(S,p,def&&def>=spd?{spa:1}:{atk:1},ev)}
 if(m.ability==='specialorder')boost(S,p,{spa:1},ev);
 if(m.ability==='supersweetsyrup'&&!m.usedSyrup){m.usedSyrup=true;say(`A sweet scent wafts from ${N(m)}!`);for(const q of fs)if(!act(S,q).v.sub)boost(S,q,{eva:-1},ev,true,p)}
 if(m.ability==='anticipation'&&all.some(q=>act(S,q).mv.some(x=>MV[x].c!=='X'&&MV[x].t>=0&&(S.cfg.v11?eff(MV[x].t,m.ty):effNow(S,MV[x].t,m.ty))>=2||MV[x].e.ohko)))say(`${N(m)} shuddered!`);
 if(m.ability==='forewarn'){const top=all.flatMap(q=>act(S,q).mv.map(x=>({f:act(S,q),mv:MV[x]}))).sort((a,b)=>b.mv.p-a.mv.p)[0];if(top)say(`${N(m)} was alerted to ${N(top.f)}'s ${top.mv.n}!`)}
 if(m.ability==='frisk')for(const q of all){const fo=act(S,q);if(fo.it!=='none')say(`${N(m)} frisked ${N(fo)} and found its ${itemName(fo)}!`)}}
// Trace keeps looking: one that found nothing to copy tries again whenever a Pokémon comes in.
function traceNow(S,p,ev){const m=act(S,p),opts=foes(S,p).map(q=>act(S,q)).filter(f=>f.ability&&!UNTRACEABLE.has(f.ability));if(!opts.length)return false;
 const fo=opts[ri(S,opts.length)];m.abBackup??={ab:m.ab,ability:m.ability};m.ability=fo.ability;m.ab=fo.ab;ev.push({k:'msg',s:`${N(m)} traced ${N(fo)}'s ${ABILITY(fo.ability)}!`,c:col(p)});return true}
function pastelVeil(S,p,ev){const m=act(S,p);if(m?.ability!=='pastelveil')return;for(const x of [m,...allies(S,p).map(q=>act(S,q))])if(['psn','tox'].includes(x.status)){x.status=null;x.tox=0;ev.push({k:'msg',s:`${N(m)}'s Pastel Veil cured ${N(x)}'s poison!`,c:col(p)});ev.push({k:'status',s:posOfMon(S,x),st:null,name:N(x)})}}
// Checks that run whenever someone has come in: Trace looking again, Pastel Veil, and berries that were held back.
// Booster Energy waits until every entry ability has had its turn (S.entry), so it isn't used up just before Drought brings the sun.
// v10: battles saved by older versions used it straight away.
function entering(S){if(!S.cfg.v10)S.entry=1}
function entered(S,ev){for(const p of bySpeed(S,actives(S))){const m=act(S,p);if(!m||m.fainted)continue;if(m.ability==='trace'&&traceNow(S,p,ev))startAbility(S,p,ev,true);pastelVeil(S,p,ev);itemReady(S,p,ev)}delete S.entry;paradoxCheck(S,ev)}
// Commander: Tatsugiri hides inside a partner Dondozo, which gets +2 to every stat (double battles only).
function commander(S,ev){if(S.n!==2)return;for(const p of actives(S)){const m=act(S,p);if(m.ability!=='commander'||!spName(m).startsWith('Tatsugiri')||m.cmd)continue;
 const q=allies(S,p).find(q=>spName(act(S,q)).startsWith('Dondozo')&&!act(S,q).commanded);if(q==null)continue;const d=act(S,q);
 m.cmd=true;d.commanded=true;ev.push({k:'msg',s:`${N(m)} jumped into ${N(d)}'s mouth to command it!`,c:col(p)});ev.push({k:'form',s:p,hide:true,sp:m.sp,name:N(m),ty:m.ty,hp:m.hp,max:m.maxhp});boost(S,q,{atk:2,def:2,spa:2,spd:2,spe:2},ev)}}
// Shared clean-up when a Pokémon leaves the field by switching or fainting.
function leaving(S,p,m,ev){if(S.q)S.q=S.q.filter(x=>x.p!==p);
 if(m.ability==='neutralizinggas'&&!m.original&&!gasOn(S,m)){ev.push({k:'msg',s:'The effects of the neutralizing gas wore off!',c:'x'});m.ability='';const keep=m.ab;m.ab='';unsuppress(S,ev);m.ability='neutralizinggas';m.ab=keep}
 strongEnds(S,m,ev);
 if(['cloudnine','airlock'].includes(m.ability)&&S.weather.k){const a=m.ability;m.ability='';fieldForms(S,ev,null,'wx');m.ability=a}
 if(m.commanded)for(const q of allies(S,p)){const x=act(S,q);if(x.cmd){x.cmd=false;ev.push({k:'form',s:q,sp:x.sp,name:N(x),ty:x.ty,hp:x.hp,max:x.maxhp})}}
 m.commanded=false;m.cmd=false;
 // Whoever it trapped, bound, took aim at or charmed is free again.
 const s=sideOf(p),i=S.sides[s].on[slotOf(p)],mine=r=>r&&r.s===s&&r.i===i;
 for(const q of actives(S)){const x=act(S,q);if(x===m)continue;if(mine(x.att))x.att=null;for(const k of['trap','octo','bound','syrup','aim'])if(mine(x.v[k]))delete x.v[k]}}
// Puts back everything a battle can change on a Pokémon for a while: its form, types, moves, stats and ability.
function restoreMon(S,m){if(m.original){Object.assign(m,m.original);delete m.original;delete m.stBack;delete m.abBackup;delete m.tyBackup;delete m.ng}
 if(m.mvBack){const now=m.mv;m.pp=m.mvBack.mv.map((x,i)=>x===now[i]?m.pp[i]:m.mimPP);m.mv=m.mvBack.mv;delete m.mvBack}
 if(m.ng){m.ab=m.ng.ab;m.ability=m.ng.ability;delete m.ng}
 if(m.abBackup){m.ab=m.abBackup.ab;m.ability=m.abBackup.ability;delete m.abBackup}
 if(m.stBack){m.st=m.stBack;delete m.stBack}
 if(m.tyBackup){m.ty=m.tyBackup;delete m.tyBackup}else if(m.v.roost)m.ty=m.v.roost;
 // Battle-only forms change back.
 if(m.sp!==m.baseSp&&!KEEP_FORM.has(spName(m)))toForm(S,m,m.baseSp);
 if(m.ability==='mimicry')m.ty=[...SP[m.sp].ty];m.v={}}
function toForm(S,m,id){const s=SP[id];m.sp=id;m.ty=[...s.ty];m.bs=[...s.bs];const st=calcStats(m,S.cfg.lvl);m.st=[m.st[0],...st.slice(1)]}
function switchOut(S,p,ev){const m=act(S,p);if(!m||m.fainted)return;const ab=m.ability;leaving(S,p,m,ev);restoreMon(S,m);
 // Palafin becomes Hero Palafin the first time it leaves.
 if(m.ability==='zerotohero'&&spName(m)==='Palafin')toForm(S,m,SPN.get('Palafin-Hero'));
 m.recharging=false;m.flash=false;m.unburden=false;m.charged=false;m.loaf=false;m.conf=0;m.att=null;m.dis=null;m.perish=0;m.help=0;m.ill=null;m.exit=false;m.protect=false;
 if(ab==='naturalcure'){m.status=null;m.tox=0}
 if(ab==='regenerator')heal(S,p,m.maxhp/3,ev,'Regenerator');
 m.bo=NO_BOOSTS();m.lock=-1;m.charge=-1;m.semi=null;if(m.status==='tox')m.tox=1;ev.push({k:'recall',s:p,name:N(m)})}
// Pursuit catches an opponent that is switching out, at double power, before it can leave.
function chase(S,p,ev){for(const q of bySpeed(S,foes(S,p).filter(q=>{const x=willMove(S,q);return x&&actMove(act(S,q),x.a)?.key==='pursuit'}))){const m=act(S,p);if(!m||m.fainted)return;
 const x=willMove(S,q);if(!x||!live(S,q))continue;S.q=S.q.filter(y=>y!==x);delete m.v.dbond;const sb=sxSnap(S);useMove(S,q,{...x.a,t:p,chase:true},ev);sxCredit(S,q,sb)}}
function bench(S,s){const sd=S.sides[s];return sd.team.map((_,i)=>i).filter(i=>!sd.team[i].fainted&&!sd.on.includes(i))}
// Roar, Whirlwind, Dragon Tail, Circle Throw: a random benched Pokémon is dragged in.
// Can this Pokémon be forced out right now? mb: the attacker ignores its ability.
const canDrag=(S,p,mb)=>{const m=act(S,p);return !!m&&!m.fainted&&bench(S,sideOf(p)).length>0&&!m.cmd&&!m.commanded&&!m.v.ingrain&&!(!mb&&['suctioncups','guarddog'].includes(m.ability))};
function drag(S,p,ev,loud,mb){const m=act(S,p),sd=S.sides[sideOf(p)],b=bench(S,sideOf(p));
 if(!m||m.fainted||!b.length||m.cmd||m.commanded){if(loud)ev.push({k:'msg',s:'But it failed!',c:'x'});return false}
 if(m.v.ingrain){ev.push({k:'msg',s:`${N(m)} anchored itself with its roots!`,c:'x'});return false}
 if(!mb&&['suctioncups','guarddog'].includes(m.ability)){ev.push({k:'msg',s:`${N(m)} anchors itself with ${ABILITY(m.ability)}!`,c:'x'});return false}
 const to=b[ri(S,b.length)];switchOut(S,p,ev);switchIn(S,p,to,ev,false);sd.lastSw=S.turn;if(act(S,p))act(S,p).inT=S.turn;if(live(S,p))ev.push({k:'msg',s:`${N(act(S,p))} was dragged out!`,c:col(p)});return true}
// ---------- the bag ----------
// Brings back a fainted team member. One that is still lying in its slot (double and triple battles) stands up there.
function revive(S,s,i,part){const m=S.sides[s].team[i];restoreMon(S,m);m.fainted=false;m.hp=Math.max(1,Math.floor(m.maxhp*part));m.status=null;m.tox=0;m.hitN=0;m.bo=NO_BOOSTS()}
// Checks that a bag item can be used on team member i of trainer s right now.
function itemOK(S,s,id,i){const it=BAG[id],sd=S.sides[s],m=sd.team[i];if(!S.cfg.bag||!it||!(sd.kit[id]>0)||!m)return false;const [,,kind,val]=it;
 if(kind==='revive')return m.fainted;if(m.fainted||m.v.emb)return false;
 if(kind==='x')return sd.on.includes(i)&&m.bo[val]<6;
 if(kind==='hp'||kind==='frac')return m.hp<m.maxhp&&!m.v.healb;
 if(kind==='restore')return m.hp<m.maxhp&&!m.v.healb||!!m.status||m.conf>0;
 if(kind==='cure')return val==='all'?!!m.status||m.conf>0:val.split(',').includes(m.status);
 if(kind==='conf')return m.conf>0;return false}
function useItem(S,p,a,ev){const s=sideOf(p),sd=S.sides[s],user=act(S,p);if(!user||user.fainted)return;
 if(!itemOK(S,s,a.id,a.on)){ev.push({k:'msg',s:'But it failed!',c:'x'});return}
 const [name,,kind,val]=BAG[a.id],m=sd.team[a.on];sd.kit[a.id]--;
 if(kind==='x')ev.push({k:'msg',s:`${sd.name} used ${/^[AEIOU]/.test(name)?'an':'a'} ${name} on ${N(m)}!`,c:col(p)});
 const before=m.hp;
 if(kind==='revive')revive(S,s,a.on,val);
 else if(kind==='hp')m.hp=Math.min(m.maxhp,m.hp+val);
 else if(kind==='frac')m.hp=Math.min(m.maxhp,m.hp+Math.floor(m.maxhp*val));
 else if(kind==='restore'){if(!m.v.healb)m.hp=m.maxhp;m.status=null;m.tox=0;m.conf=0}
 else if(kind==='cure'){m.status=null;m.tox=0;if(val==='all')m.conf=0}
 else if(kind==='conf')m.conf=0;
 else if(kind==='x'){boost(S,posOf(s,sd.on.indexOf(a.on)),{[val]:2},ev);return}
 ev.push({k:'bag',s:p,side:s,i:a.on,hp:m.hp,max:m.maxhp,st:m.status,gain:m.hp-before,name:N(m),item:name});
 const k=sd.on.indexOf(a.on);if(kind==='revive'&&k>=0)switchIn(S,posOf(s,k),a.on,ev,false)}

// ---------- turn order ----------
// Switches go first, then items, then moves by priority and speed. pin: told to move next (After You) or last (Quash).
function rank(S,x){const m=act(S,x.p);x.pri=-99;if(!m)return;if(x.a.k==='switch')x.pri=99;else if(x.a.k==='item')x.pri=98;else if(x.a.k==='move')x.pri=priority(m,actMove(m,x.a),S)+(x.frac||0);x.v=(twisted(S)?-1:1)*speed(S,x.p)}
function sortQueue(S,q=S.q){for(const x of q)rank(S,x);q.sort((x,y)=>(y.pin||0)-(x.pin||0)||y.pri-x.pri||y.v-x.v||x.r-y.r);return q}
function order(S,list){return sortQueue(S,list.map(({p,a})=>{const m=act(S,p),x={p,i:S.sides[sideOf(p)].on[slotOf(p)],a,r:rnd(S)};
 if(a.k==='move'){const mv=actMove(m,a);
  // Stall and Mycelium Might (status moves) go last in their bracket; Quick Draw sometimes goes first.
  if(m.ability==='stall'||m.ability==='myceliummight'&&mv.c==='X')x.frac=-.1;
  if(m.ability==='quickdraw'&&mv.c!=='X'&&rnd(S)<.3){x.frac=.1;a.qd=true}
  else if(held(S,m)==='claw'&&!x.frac&&rnd(S)<.2){x.frac=.1;a.qc=true}}
 return x}))}
// Every slot's action for one trainer: one action in a single battle, {k:'multi',a:[…]} in a double or triple battle.
function slotActs(S,A){if(A&&A.k==='multi')return Array.from({length:S.n},(_,k)=>A.a?.[k]||{k:'pass'});return [A||{k:'pass'},...Array.from({length:S.n-1},()=>({k:'pass'}))]}
// Turns whatever a trainer sent into legal actions (also guards online input).
function cleanSide(S,s,A){const sd=S.sides[s],raw=slotActs(S,A),out=[],taken=new Set();
 const pickFree=()=>choices(S,s).filter(i=>!taken.has(i))[0];
 for(let k=0;k<S.n;k++){const a=raw[k]||{k:'pass'},p=posOf(s,k);
  if(S.phase==='lead'){let to=+a.to|0;if(a.k!=='switch'||!sd.team[to]||sd.team[to].fainted||taken.has(to))to=sd.team.findIndex((m,i)=>!m.fainted&&!taken.has(i));if(to<0){out.push({k:'pass'});continue}taken.add(to);out.push({k:'switch',to});continue}
  if(S.phase==='replace'){if(!openSlots(S,s).includes(k)){out.push({k:'pass'});continue}let to=+a.to|0;if(a.k!=='switch'||!choices(S,s).includes(to)||taken.has(to))to=pickFree();if(to==null){out.push({k:'pass'});continue}taken.add(to);out.push({k:'switch',to});continue}
  const m=act(S,p);if(!m||m.fainted||m.cmd){out.push({k:'pass'});continue}
  const lm=legalMoves(S,p);if(lm[0].forced){out.push({...lm[0]});continue}
  if(!a||a.k==='pass'){out.push({k:'pass'});continue}
  if(a.k==='switch'){const to=+a.to|0;if(legalSwitches(S,p).includes(to)&&!taken.has(to)&&!swLocked(S,s,p)){taken.add(to);out.push({k:'switch',to});continue}}
  if(a.k==='item'&&itemOK(S,s,a.id,+a.on|0)){out.push({k:'item',id:a.id,on:+a.on|0});continue}
  const i=a.k==='move'?+a.i|0:lm[0].i,ok=lm.find(x=>x.i===i)||lm[0];const o={k:'move',i:ok.i};
  if(a.t!=null&&positions(S).includes(+a.t))o.t=+a.t;out.push(o)}
 return out}
function step(S,acts){const ev=[];S.d++;const A=[0,1].map(s=>cleanSide(S,s,acts[s]));
 if(S.phase==='lead'){ev.push({k:'turn',n:S.turn});const ps=[];
  for(const s of[0,1])A[s].forEach((a,k)=>{if(a.k==='switch'){S.sides[s].on[k]=a.to;ps.push(posOf(s,k))}});
  const o=bySpeed(S,ps);for(const p of ps)S.sides[sideOf(p)].on[slotOf(p)]=-1;
  for(const p of o)switchIn(S,p,A[sideOf(p)][slotOf(p)].to,ev,true,true);
  for(const p of bySpeed(S,actives(S))){if(gasOn(S,act(S,p))&&act(S,p).ability!=='neutralizinggas')suppress(S,p,ev)}
  entering(S);for(const p of bySpeed(S,actives(S)))startAbility(S,p,ev,false);
  entered(S,ev);return post(S,ev)}
 if(S.phase==='replace'&&S.wait)return resume(S,A,ev);
 if(S.phase==='replace'){const ps=[];for(const s of[0,1])A[s].forEach((a,k)=>{if(a.k==='switch')ps.push(posOf(s,k))});
  const go=ps.filter(p=>{const m=act(S,p);return !m||m.fainted||m.exit}),to=new Map(go.map(p=>[p,A[sideOf(p)][slotOf(p)].to]));
  for(const p of go){const m=act(S,p);if(m&&!m.fainted)switchOut(S,p,ev)}
  for(const p of go)S.sides[sideOf(p)].on[slotOf(p)]=to.get(p);const o=bySpeed(S,go);for(const p of go)S.sides[sideOf(p)].on[slotOf(p)]=-1;
  for(const p of o)switchIn(S,p,to.get(p),ev,false,true);
  for(const p of o)if(live(S,p)&&gasOn(S,act(S,p))&&act(S,p).ability!=='neutralizinggas')suppress(S,p,ev);
  entering(S);for(const p of o)if(live(S,p))startAbility(S,p,ev,false);
  entered(S,ev);
  for(const p of actives(S))act(S,p).exit=false;return post(S,ev)}
 // full turn
 ev.push({k:'turn',n:S.turn});S.used=[];S.ready=false;S.lastOK=null;S.q=[];const list=[];
 for(const p of actives(S)){const m=act(S,p);m.hitBy=null;m.hurtBy=[];m.hurt=m.dropped=m.raised=false;m.failPrev=!!m.failed;m.failed=false}
 for(const s of[0,1]){S.sides[s].follow=-1;A[s].forEach((a,k)=>{const p=posOf(s,k),m=act(S,p);if(!m||m.fainted)return;m.sx.turns++;if(a.k!=='pass')list.push({p,a})})}
 S.q=order(S,list);return runTurn(S,ev)}
// Plays the waiting actions one by one. Speed changes count straight away, so the rest of the queue is sorted again before every action.
// It stops in the middle when a trainer has to choose a replacement (U-turn, Baton Pass…); resume() carries on from there.
function runTurn(S,ev){
 while(S.q.length&&!over(S)&&!S.wait){if(S.q.length>1)sortQueue(S);const{p,i,a}=S.q[0],sd=S.sides[sideOf(p)],m=act(S,p);
  if(!m||m.fainted||sd.on[slotOf(p)]!==i){S.q.shift();continue}
  if(a.k==='move'&&!S.ready){S.ready=true;getReady(S,ev)}
  S.q.shift();
  if(a.qd)ev.push({k:'msg',s:`${N(m)}'s Quick Draw let it move first!`,c:col(p)});
  if(a.qc)ev.push({k:'msg',s:`${N(m)}'s Quick Claw let it move first!`,c:col(p)});
  if(a.k==='switch'){if(sd.on.includes(a.to)||sd.team[a.to].fainted)continue;chase(S,p,ev);if(m.fainted)continue;switchOut(S,p,ev);switchIn(S,p,a.to,ev,false);sd.lastSw=S.turn;act(S,p).inT=S.turn;
   // Only a move the player could have seen coming counts: announced by the rival, used before, or of the attacker's own type.
   if(live(S,p))for(const q of foes(S,p,false)){const f=act(S,q),x=willMove(S,q),mv=x&&actMove(f,x.a),known=mv&&(S.ai&&S.cfg.reveal||(f.usedMv||[]).includes(mv.id)||(f.ill?f.ill.ty:f.ty).includes(mv.t));if(known&&mv.c!=='X'&&mv.t>=0&&effNow(S,mv.t,act(S,p).ty)>=2)sd.mis.push({t:S.turn,w:2,s:`Switched ${act(S,p).name} straight into a super-effective ${mv.n}`})}}
  else if(a.k==='item')useItem(S,p,a,ev);
  else if(a.k==='move'){const sb=sxSnap(S);useMove(S,p,a,ev);sxCredit(S,p,sb);m.acts++;for(const k of['focusing','beak','shell'])delete m.v[k]}
  if(S.wait&&S.wait.kind!=='revive'&&!live(S,S.wait.p))S.wait=null}
 if(S.wait&&!over(S))return post(S,ev);
 S.wait=null;return endTurn(S,ev)}
// Focus Punch, Beak Blast and Shell Trap start before anybody moves.
function getReady(S,ev){for(const p of bySpeed(S,actives(S).filter(p=>willMove(S,p)))){const m=act(S,p),mv=actMove(m,willMove(S,p).a),say=t=>ev.push({k:'msg',s:t,c:col(p)});
 if(mv.key==='focuspunch'){m.v.focusing=1;say(`${N(m)} is tightening its focus!`)}
 if(mv.key==='beakblast'){m.v.beak=1;say(`${N(m)} started heating up its beak!`)}
 if(mv.key==='shelltrap'){m.v.shell=1;say(`${N(m)} set a shell trap!`)}}}
// A trainer answered a question asked in the middle of the turn.
function resume(S,A,ev){const{p,kind}=S.wait,s=sideOf(p),sd=S.sides[s],a=A[s][slotOf(p)];S.wait=null;S.phase='choose';
 if(a.k==='switch'){const m=act(S,p);
  if(kind==='revive'){const x=sd.team[a.to];revive(S,s,a.to,.5);ev.push({k:'bag',s:p,side:s,i:a.to,hp:x.hp,max:x.maxhp,st:null,gain:x.hp,name:N(x),item:'Revival Blessing',move:true});const k=sd.on.indexOf(a.to);if(k>=0)switchIn(S,posOf(s,k),a.to,ev,false)}
  else if(m&&!m.fainted){if(kind!=='pass')chase(S,p,ev);
   if(!m.fainted){const keep=kind==='pass'?passOn(m):kind==='shed'?{v:{sub:m.v.shed}}:null;switchOut(S,p,ev);switchIn(S,p,a.to,ev,false,false,keep);sd.lastSw=S.turn;act(S,p).inT=S.turn}}}
 return runTurn(S,ev)}
// ---------- the end of a turn ----------
// Each effect runs for every Pokémon, fastest first, before the next effect starts.
function endTurn(S,ev){S.q=[];ev.late=ev.length; // events from here on are the end of the turn, nobody's move (for the coach)
 if(!over(S)){S.inResidual=true;const say=(t,c='x')=>ev.push({k:'msg',s:t,c}),ord=bySpeed(S,actives(S)),start=ord.map(p=>[p,act(S,p),act(S,p).hp]);
  const each=fn=>{for(const p of ord){if(over(S))return;const m=act(S,p);if(!m||m.fainted||m.hp<=0)continue;fn(p,m,m.v);faintCheck(S,ev,null)}};
  const hurt=(p,part,t)=>{const n=chip(S,p,act(S,p).maxhp*part,ev);if(n&&t)say(t);return n};
  // A lasting effect with a turn counter; text is shown when it runs out.
  const fade=(v,k,t,then)=>{if(v[k]&&--v[k]<=0){delete v[k];if(t)say(t);then?.()}};
  // Weather
  if(S.weather.left&&--S.weather.left===0){say(`The ${WN[S.weather.k].toLowerCase()} faded.`);S.weather={k:null,left:0};ev.push({k:'wx',w:null});fieldForms(S,ev,null,'wx')}
  const W=wk(S);if(W)each((p,m)=>{const a=m.ability;
   if(W==='sand'&&!m.ty.some(t=>t===8||t===12||t===16)&&!['overcoat','sandveil','sandrush','sandforce'].includes(a)&&held(S,m)!=='goggles'&&m.semi!=='ground'&&m.semi!=='water')hurt(p,1/16,`${N(m)} is buffeted by the sandstorm!`);
   if(a==='solarpower'&&W==='sun')hurt(p,1/8);
   if(a==='dryskin'){if(W==='rain')heal(S,p,m.maxhp/8,ev,'Dry Skin');else if(W==='sun')hurt(p,1/8,`${N(m)}'s skin dries out in the sun!`)}
   if(a==='raindish'&&W==='rain'||a==='icebody'&&W==='snow')heal(S,p,m.maxhp/16,ev,ABILITY(a))});
  // Future Sight and Doom Desire arrive, wishes come true
  for(const s of[0,1])for(let k=0;k<S.n;k++){const f=S.sides[s].fut?.[k];if(f&&S.turn>=f.t&&!over(S)){S.sides[s].fut[k]=null;if(live(S,posOf(s,k)))landFuture(S,posOf(s,k),f,ev)}}
  for(const s of[0,1])for(let k=0;k<S.n;k++){const w=S.sides[s].wish?.[k];if(w&&S.turn>=w.t){S.sides[s].wish[k]=null;const p=posOf(s,k);if(live(S,p)&&heal(S,p,w.hp,ev,'Wish'))say(`${w.n}'s wish came true!`)}}
  each((p,m)=>{if(S.sides[sideOf(p)].fire&&!m.ty.includes(1))hurt(p,1/8,`${N(m)} is hurt by the sea of fire!`);if(m.hp<=0)return;
   if(S.terrain.k==='grassy'&&grounded(m,S))heal(S,p,m.maxhp/16,ev,'Grassy Terrain');
   if(m.ability==='hydration'&&W==='rain'&&m.status){gone(S,p,ev);say(`${N(m)}'s Hydration cured its status!`)}
   if(m.ability==='shedskin'&&m.status&&rnd(S)<.33){gone(S,p,ev);say(`${N(m)} shed its skin and cured its status!`)}
   // Healer: 30% chance each turn to cure a neighbouring partner.
   if(m.ability==='healer')for(const q of allies(S,p,true)){const x=act(S,q);if(x.status&&rnd(S)<.3){gone(S,q,ev);say(`${N(m)}'s Healer cured ${N(x)}!`)}}
   if(held(S,m)==='satchel')heal(S,p,m.maxhp/16,ev,itemName(m,'satchel'));
   if(held(S,m)==='sludge'){if(m.ty.includes(7))heal(S,p,m.maxhp/16,ev,itemName(m,'sludge'));else hurt(p,1/8,`${N(m)} is hurt by its Black Sludge!`)}});
  each((p,m,v)=>{if(v.aqua)heal(S,p,m.maxhp/16,ev,'Aqua Ring')});
  each((p,m,v)=>{if(v.ingrain)heal(S,p,m.maxhp/16,ev,'Ingrain')});
  each((p,m,v)=>{if(!v.seed||!live(S,v.seed.p))return;const n=hurt(p,1/8,`${N(m)}'s health is sapped by Leech Seed!`);if(n){if(m.ability==='liquidooze')chip(S,v.seed.p,n,ev);else heal(S,v.seed.p,n,ev,'Leech Seed')}});
  each((p,m)=>{if(!['psn','tox'].includes(m.status))return;if(m.ability==='poisonheal')heal(S,p,m.maxhp/8,ev,'Poison Heal');
   else if(m.status==='psn')hurt(p,1/8,`${N(m)} is hurt by poison!`);else if(chip(S,p,Math.max(1,Math.floor(m.maxhp/16))*m.tox,ev))say(`${N(m)} is hurt badly by poison!`);
   if(m.status==='tox')m.tox=Math.min(15,m.tox+1)});
  each((p,m)=>{if(m.status==='brn')hurt(p,m.ability==='heatproof'?1/32:1/16,`${N(m)} is hurt by its burn!`)});
  each((p,m,v)=>{if(v.night){if(asleep(m))hurt(p,1/4,`${N(m)} is locked in a nightmare!`);else delete v.night}});
  each((p,m,v)=>{if(v.curse)hurt(p,1/4,`${N(m)} is afflicted by the curse!`)});
  each((p,m,v)=>{const b=v.bound;if(b){if(--b.left<=0){delete v.bound;say(`${N(m)} was freed from ${b.n}!`)}else if(!stillOut(S,b))delete v.bound;else hurt(p,1/8,`${N(m)} is hurt by ${b.n}!`)}
   if(v.salt&&m.hp>0)hurt(p,m.ty.includes(2)||m.ty.includes(16)?1/4:1/8,`${N(m)} is being salt cured!`)});
  each((p,m,v)=>{if(v.octo)boost(S,p,{def:-1,spd:-1},ev,true,posOf(v.octo.s,S.sides[v.octo.s].on.indexOf(v.octo.i)));
   if(v.syrup){boost(S,p,{spe:-1},ev,true,posOf(v.syrup.s,S.sides[v.syrup.s].on.indexOf(v.syrup.i)));if(--v.syrup.left<=0)delete v.syrup}});
  each((p,m,v)=>fade(v,'taunt',`${N(m)} shook off the taunt!`));
  each((p,m,v)=>{if(v.enc&&(--v.enc.left<=0||!(m.pp[v.enc.i]>0))){delete v.enc;say(`${N(m)}'s encore ended!`)}});
  each((p,m)=>{if(m.dis&&--m.dis.left<=0){say(`${N(m)}'s ${MV[m.mv[m.dis.i]].n} is no longer disabled!`);m.dis=null}});
  each((p,m,v)=>fade(v,'magnet',`${N(m)}'s electromagnetism wore off!`));
  each((p,m,v)=>fade(v,'tele',`${N(m)} was freed from the telekinesis!`));
  each((p,m,v)=>fade(v,'healb',`${N(m)}'s Heal Block wore off!`));
  each((p,m,v)=>fade(v,'emb',`${N(m)} can use items again!`,()=>itemReady(S,p,ev)));
  each((p,m,v)=>fade(v,'throat'));
  each((p,m,v)=>fade(v,'yawn',null,()=>setStatus(S,p,'slp',ev,m)));
  // Perish Song and Perish Body count down to a knockout.
  each((p,m)=>{if(m.perish>0){m.perish--;say(m.perish?`${N(m)}'s perish count fell to ${m.perish}.`:`${N(m)}'s perish count reached 0!`);if(!m.perish)dmgHP(S,p,m.hp,ev)}});
  for(const m of activeMons(S))if(m.v.roost){m.ty=m.v.roost;delete m.v.roost}
  endSides(S,say);endField(S,say,ev);
  each((p,m,v)=>{const a=m.ability;
   if(v.upr&&--v.upr.left<=0){delete v.upr;say(`${N(m)} calmed down.`)}
   if(a==='speedboost'&&!m.swapped)boost(S,p,{spe:1},ev);
   if(a==='moody'){const ks=['atk','def','spa','spd','spe'],up=ks.filter(k=>m.bo[k]<6),u=up.length?up[ri(S,up.length)]:null,dn=ks.filter(k=>k!==u&&m.bo[k]>-6),dk=dn.length?dn[ri(S,dn.length)]:null;boost(S,p,{...(u?{[u]:2}:{}),...(dk?{[dk]:-1}:{})},ev)}
   if(a==='baddreams')for(const q of foes(S,p,false)){const f=act(S,q);if(asleep(f)&&chip(S,q,f.maxhp/8,ev))say(`${N(f)} is tormented by bad dreams!`)}
   if(m.slow>0&&!m.swapped&&--m.slow===0)say(`${N(m)} finally got its act together!`);
   // Toxic Orb and Flame Orb give their holder the status at the end of the turn.
   const orb=held(S,m),st=orb==='toxicorb'?'tox':orb==='flameorb'?'brn':null;if(st&&!m.status&&canStatus(S,p,st,null,{})){say(`${N(m)} was ${st==='tox'?'badly poisoned':'burned'} by its ${itemName(m,orb)}!`);setStatus(S,p,st,ev,null)}
   // Harvest regrows an eaten berry (always in sunshine), Cud Chew eats it again a turn later, Pickup grabs an item someone used up.
   if(a==='harvest'&&m.it==='none'&&m.lastBerry&&(W==='sun'||rnd(S)<.5)){m.it=m.lastBerry;m.lastBerry=null;say(`${N(m)} harvested one ${itemName(m)}!`);itemReady(S,p,ev)}
   if(m.cud&&a==='cudchew'&&--m.cud.n<=0){const k=m.cud.it;m.cud=null;say(`${N(m)} chewed its ${itemName(m,k)} again!`);eatBerry(S,p,ev,k,true)}
   if(a==='pickup'&&m.it==='none'){const got=(S.used||[]).filter(u=>u.p!==p&&adj(S,p,u.p));if(got.length){const u=got[ri(S,got.length)];m.it=u.it;S.used=S.used.filter(x=>x!==u);const was=act(S,u.p);if(was?.lastItem===u.it){was.lastItem=null;was.lastBerry=null}say(`${N(m)} picked up a ${itemName(m)}!`);itemReady(S,p,ev)}}});
  each((p,m)=>{if(m.ability==='hungerswitch'&&spName(m).startsWith('Morpeko')&&!m.original)formChange(S,p,spName(m)==='Morpeko'?'Morpeko-Hangry':'Morpeko',ev);hpForms(S,p,ev)});
  // Emergency Exit and Wimp Out also answer damage taken at the end of the turn.
  if(!over(S))for(const[p,m,hp]of start)if(act(S,p)===m&&!m.fainted&&['emergencyexit','wimpout'].includes(m.ability)&&m.hp*2<=m.maxhp&&hp*2>m.maxhp&&!m.cmd&&bench(S,sideOf(p)).length){m.exit=true;say(`${N(m)} retreated with ${ABILITY(m.ability)}!`,col(p))}
  S.inResidual=false}
 for(const sd of S.sides){sd.follow=-1;sd.wide=sd.quick=sd.mat=sd.crafty=0;
  for(const i of sd.on){const m=sd.team[i];if(!m)continue;m.flinch=false;m.protect=false;m.swapped=false;m.help=0;const v=m.v;
   for(const k of['endure','coat','snatch','powder','elec','focusing','beak','shell','shed'])delete v[k];if(v.laser&&--v.laser<=0)delete v.laser;if(v.aim&&--v.aim.left<=0)delete v.aim}}
 S.ion=0;
 // battlefield rotation
 if(S.cfg.rotate&&S.cfg.pool.some(i=>i!==S.field)&&S.turn%S.cfg.every===0&&!over(S)){S.field=nextField(S);
  if(S.cfg.clearHz)for(const x of S.sides)x.hz={rocks:0,spikes:0,tspikes:0,web:0};
  if(!S.cfg.keepScreens){for(const x of S.sides){x.scr={reflect:0,light:0,veil:0};x.tw=0}S.room=0}
  applyField(S,ev,false)}
 if(S.rift&&!over(S))riftTick(S,ev);
 S.turn++;S.q=null;S.used=null;return post(S,ev)}
// ---------- Rift Surges ----------
// With the rule on, a rift opens every few turns for two turns: the type chart flips, slower Pokémon move first,
// every attack echoes at half power, or a Pokémon on each side trade abilities. Decided by the battle's own dice.
const RIFTS={inverse:['Inverse Rift','The type chart is flipped!'],slow:['Slow Rift','Slower Pokémon move first!'],echo:['Echo Rift','Every attack echoes at half power!'],swap:['Swap Rift','Abilities trade places!']};
function riftTick(S,ev){const R=S.rift;
 if(S.surge){if(--S.surge.left>0)return;riftClose(S,ev);R.next=S.turn+3+ri(S,2);return}
 if(S.turn+1<R.next)return;const ks=Object.keys(RIFTS).filter(k=>k!==R.last),k=ks[ri(S,ks.length)];
 S.surge={k,left:2};R.last=k;R.n=(R.n||0)+1;ev.push({k:'surge',on:true,r:k});ev.push({k:'msg',s:`A rift tears open! ${RIFTS[k][0]}: ${RIFTS[k][1]}`,c:'x'});
 if(k==='swap'){const pick=s=>{const l=actives(S).filter(p=>sideOf(p)===s&&!act(S,p).fainted&&!CANT_SWAP.has(act(S,p).ability));return l.length?l[ri(S,l.length)]:null},p=pick(0),q=pick(1);
  if(p==null||q==null){ev.push({k:'msg',s:'But no abilities could be swapped.',c:'x'});return}
  const a=act(S,p),b=act(S,q),x=a.ability,y=b.ability;S.surge.sw=[[sideOf(p),S.sides[sideOf(p)].on[slotOf(p)],y],[sideOf(q),S.sides[sideOf(q)].on[slotOf(q)],x]];
  ev.push({k:'msg',s:`${N(a)} and ${N(b)} swapped abilities through the rift!`,c:'x'});setAb(S,p,y,ev);setAb(S,q,x,ev)}}
function riftClose(S,ev){const x=S.surge;S.surge=null;ev.push({k:'surge',on:false,r:x.k});ev.push({k:'msg',s:`The ${RIFTS[x.k][0]} closed.`,c:'x'});
 // Swapped abilities go back to their owners if both are still out with them.
 if(x.sw){const back=x.sw.map(([s,i,ab])=>{const k=S.sides[s].on.indexOf(i),m=S.sides[s].team[i];return k>=0&&!m.fainted&&m.ability===ab?posOf(s,k):null});
  if(back.every(p=>p!=null)){const[p,q]=back,a=act(S,p).ability,b=act(S,q).ability;setAb(S,p,b,ev);setAb(S,q,a,ev);ev.push({k:'msg',s:'The abilities returned to their owners.',c:'x'})}}}
// Screens, Tailwind, Safeguard and the like run out.
function endSides(S,say){for(const sd of S.sides){for(const k in sd.scr)if(sd.scr[k]&&--sd.scr[k]===0)say(`${sd.name}'s ${{reflect:'Reflect',light:'Light Screen',veil:'Aurora Veil'}[k]} faded.`);
 for(const[k,t]of[['safe','Safeguard faded.'],['mist','Mist faded.'],['tw','tailwind died down.'],['lucky','Lucky Chant wore off.'],['fire','side is free of the sea of fire.'],['rainbow','rainbow disappeared.'],['swamp','side is free of the swamp.']])if(sd[k]&&--sd[k]===0)say(`${sd.name}'s ${t}`)}}
// Rooms, Gravity, sports and terrain run out.
function endField(S,say,ev){for(const[k,t]of[['room','The twisted dimensions returned to normal!'],['grav','Gravity returned to normal!'],['wsp','The effects of Water Sport faded.'],['mud','The effects of Mud Sport faded.'],['wonder','Wonder Room wore off, and Defense and Sp. Def returned to normal!'],['magic','Magic Room wore off, and held items work again!'],['flock',null]])
  if(S[k]&&--S[k]===0){if(t)say(t);if(k==='magic')for(const p of actives(S))itemReady(S,p,ev)}
 if(S.terrain.left&&--S.terrain.left===0){say(`The ${TN[S.terrain.k]} faded.`);S.terrain={k:null,left:0};ev.push({k:'tr',t:null});fieldForms(S,ev,null,'tr')}}
function over(S){return alive(S,0)===0||alive(S,1)===0}
// Slots to fill now: the one a move or ability empties in the middle of a turn, else every empty or fainted slot the bench can refill.
function openSlots(S,s){if(S.wait)return sideOf(S.wait.p)===s?[slotOf(S.wait.p)]:[];const sd=S.sides[s],n=bench(S,s).length,dead=k=>sd.on[k]<0||sd.team[sd.on[k]].fainted;
 const ks=sd.on.map((_,k)=>k);return[...ks.filter(dead),...ks.filter(k=>!dead(k)&&sd.team[sd.on[k]].exit)].slice(0,n).sort((a,b)=>a-b)}
// Team members that can be picked for such a slot. Revival Blessing picks a fainted one.
const choices=(S,s)=>S.wait&&sideOf(S.wait.p)===s&&S.wait.kind==='revive'?S.sides[s].team.map((_,i)=>i).filter(i=>S.sides[s].team[i].fainted):bench(S,s);
function post(S,ev){const a0=alive(S,0),a1=alive(S,1);
 if(!a0||!a1){S.phase='over';S.wait=null;S.q=null;S.winner=!a0&&!a1?S.lastFaint??-1:a0?0:1;S.need=[false,false];ev.push({k:'end',w:S.winner});return ev}
 if(S.wait){S.phase='replace';S.need=[0,1].map(s=>sideOf(S.wait.p)===s);return ev}
 // Triple battles: when each side is down to one Pokémon and they can't reach each other, both move to the centre.
 if(S.n===3&&a0===1&&a1===1){const ps=actives(S);if(ps.length===2&&!adj(S,ps[0],ps[1])){for(const p of ps){const sd=S.sides[sideOf(p)],i=sd.on[slotOf(p)];sd.on[slotOf(p)]=-1;sd.on[1]=i;ev.push({k:'recall',s:p,name:N(act(S,posOf(sideOf(p),1)))});ev.push({k:'switch',s:posOf(sideOf(p),1),i,name:N(sd.team[i]),sp:sd.team[i].ill?sd.team[i].ill.sp:sd.team[i].sp,ty:sd.team[i].ty,hp:sd.team[i].hp,max:sd.team[i].maxhp})}ev.push({k:'msg',s:'The last two Pokémon moved to the centre!',c:'x'})}}
 S.need=[0,1].map(s=>openSlots(S,s).length>0);if(S.need[0]||S.need[1]){S.phase='replace'}else{S.phase='choose';S.need=[true,true]}return ev}
// legal options
function legalMoves(S,p){const m=act(S,p),f=forced(m);if(f)return[{k:'move',i:f.i,forced:true,...(f.id!=null?{id:f.id}:{}),...(f.t!=null?{t:f.t}:{})}];
 const out=[];m.mv.forEach((x,i)=>{if(!moveBlock(S,p,i))out.push({k:'move',i})});if(!out.length)out.push({k:'move',i:-1});return out}
// A Pokémon that came in by a switch stays for swCD turns. Leads and replacements after a knockout are free to switch.
function swLocked(S,s,p){const r=S.cfg.swRule;const applies=r==='both'||(r==='rival'&&s===1&&S.ai);if(!applies)return false;
 const t=p!=null&&act(S,p)?act(S,p).inT??-99:S.sides[s].lastSw;return S.turn-t<=S.cfg.swCD}
// Bench Pokémon this position could switch to. In the lead and replace phases p may be a trainer (0 or 1).
function legalSwitches(S,p){if(S.phase==='replace')return choices(S,sideOf(p));const m=act(S,p);if(S.phase==='choose'&&m&&(forced(m)||trapped(S,p)||m.cmd||m.commanded))return [];return bench(S,sideOf(p))}
// Who a single-target move can be aimed at from position p (double and triple battles).
function aimable(S,p,mv){const tg=mv.tg||'n';if(tg==='P')return[p,...allies(S,p,true)];if(['S','L','F','A','R','Y'].includes(tg)||mv.key==='curse'&&!act(S,p).ty.includes(13)||mv.e.counter)return [];
 return positions(S).filter(q=>q!==p&&live(S,q)&&!act(S,q).cmd&&(tg==='N'||adj(S,p,q)))}

// ===================== AI =====================
function estDmg(S,as,ds,mvid,spread){const mv=MV[mvid];if(mv.c==='X')return 0;const a=act(S,as),d=act(S,ds),r=calc(S,as,ds,mv,{roll:92,spread,hit:mv.e.ma&&mv.e.multi===3?2:1});let acc=mv.a?mv.a/100:1;if(mv.e.sure&&wkFor(S,a)===mv.e.sure)acc=1;
 const n=mv.e.multi;const hits=Array.isArray(n)?(a.ability==='skilllink'?n[1]:held(S,a)==='dice'?4.5:(n[0]+n[1])/2):n||1;return r.dmg*hits*acc/d.maxhp}
function withActive(S,p,i,fn){const sd=S.sides[sideOf(p)],k=slotOf(p),old=sd.on[k];sd.on[k]=i;try{return fn()}finally{sd.on[k]=old}}
function threat(S,fp,tp){const f=act(S,fp);if(!f||f.fainted||f.recharging)return 0;return Math.max(0,...f.mv.map(x=>SLOW_HITS.has(MV[x].key)?0:estDmg(S,fp,tp,x)))}
const maxThreat=(S,tp)=>Math.max(0,...foes(S,tp,false).map(f=>threat(S,f,tp)));
function matchup(S,p,i){return withActive(S,p,i,()=>{const me=act(S,p),fs=foes(S,p,false);if(!fs.length)return me.hp/me.maxhp;const out=Math.max(0,...fs.flatMap(f=>me.mv.map(x=>estDmg(S,p,f,x))));const inc=maxThreat(S,p);const fast=fs.every(f=>speed(S,p)>speed(S,f)!==twisted(S))?.15:0;return out-inc*.9+fast+me.hp/me.maxhp*.2})}
function bestBench(S,p,taken){let b=-1,bv=-1e9;for(const i of bench(S,sideOf(p)).filter(i=>!taken.has(i))){const v=matchup(S,p,i);if(v>bv){bv=v;b=i}}return b}
function aiChoose(S,s){const sd=S.sides[s],diff=S.cfg.diff,taken=new Set(),wrap=list=>S.n===1?list[0]:{k:'multi',a:list};
 if(S.phase==='lead'){const c=sd.team.map((_,i)=>i);if(diff==='easy')for(let i=c.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[c[i],c[j]]=[c[j],c[i]]}
  // A trainer with a plan keeps its order. Others look at the other team and start with whoever suits it: always on Hard, roughly on Normal.
  else if(!sd.style){const v=c.map(i=>leadValue(S,s,i)+Math.random()*(diff==='hard'?.15:1.2));c.sort((a,b)=>v[b]-v[a])}
  return wrap(c.slice(0,S.n).map(to=>({k:'switch',to})))}
 if(S.phase==='replace'){const open=openSlots(S,s);return wrap(Array.from({length:S.n},(_,k)=>{if(!open.includes(k))return{k:'pass'};const p=posOf(s,k),c=choices(S,s).filter(i=>!taken.has(i));if(!c.length)return{k:'pass'};
  let to;if(S.wait?.kind==='revive')to=c.sort((a,b)=>sd.team[b].sx.ko-sd.team[a].sx.ko||sd.team[b].sx.out-sd.team[a].sx.out)[0];else if(diff==='easy')to=c[Math.floor(Math.random()*c.length)];else to=bestBench(S,p,taken);taken.add(to);return{k:'switch',to}}))}
 // plan: the damage partners already mean to do to each foe, so two Pokémon don't both finish the same one.
 const plan={};return wrap(Array.from({length:S.n},(_,k)=>{const p=posOf(s,k);if(!live(S,p))return{k:'pass'};const a=aiSlot(S,p,taken,plan);if(a.k==='switch')taken.add(a.to);if(a.k==='item')taken.add('item'+a.id);return a}))}
// How well a Pokémon starts a battle: what its attacks do to the other team against what theirs do to it, by type and speed.
function leadValue(S,s,i){const m=S.sides[s].team[i],F=S.sides[1-s].team;let v=0;const hit=(a,d)=>Math.max(0,...a.mv.map(x=>MV[x]).filter(y=>y.c!=='X').map(y=>eff(y.t,d.ty)*(a.ty.includes(y.t)?1.5:1)*Math.min(120,y.p||60)/100*(y.c==='P'?a.st[1]/d.st[2]:a.st[3]/d.st[4])));
 for(const f of F)v+=Math.min(2.5,hit(m,f))-Math.min(2.5,hit(f,m))+(m.st[5]>f.st[5]?.3:0);return v/F.length+(m.mv.some(x=>MV[x].e.hz)?.4:0)}
// Would this move do nothing to that target, whatever the dice say? (Type immunity of attacks is part of the damage estimate.)
function aiBlocked(S,p,q,mv){if(q==null||q===p||!live(S,q))return false;const m=act(S,p),d=act(S,q),mb=breaker(m,mv),da=mb?'':d.ability,X=mv.c==='X',e=mv.e,ally=sideOf(q)===sideOf(p),pri=priority(m,mv,S);
 if(pri>0&&!ally&&(S.terrain.k==='psychic'&&grounded(d,S)||!mb&&[d,...allies(S,q).map(x=>act(S,x))].some(x=>['dazzling','armortail','queenlymajesty'].includes(x.ability))))return true;
 // In the air, underground or underwater: out of reach for whoever moves before it comes back out.
 if(!canReach(S,m,d,mv)&&(pri>0||speed(S,p)>speed(S,q)!==twisted(S)))return true;
 if(e.sound&&da==='soundproof'||e.bullet&&da==='bulletproof'||e.wind&&da==='windrider'||e.powder&&(d.ty.includes(4)||da==='overcoat'||held(S,d)==='goggles'))return true;
 const t=moveType(S,m,mv).type;if(t>=0&&absorbType[da]===t&&(!X||e.st||e.tb))return true;
 if(!X)return false;
 return da==='goodasgold'||e.rf&&(da==='magicbounce'||!!d.v.coat)||d.v.sub&&!subSafe(m,mv)||m.ability==='prankster'&&!ally&&d.ty.includes(15)||mv.key==='thunderwave'&&effOf(S,m,d,mv,t,da)===0||!!(e.st||e.cf||mv.key==='yawn')&&guarded(S,q,m)}
// Something a partner is already doing this turn, so doing it again would fail or undo it (two Trick Rooms cancel out): a name for it, or null.
function aiOnce(S,p,mv,t){if(mv.c!=='X')return null;const e=mv.e,k=mv.key;if(e.wx)return'weather';if(e.tr)return'terrain';if(e.scr)return'scr'+e.scr;if(e.hz)return e.hz==='spikes'||e.hz==='tspikes'?null:'hz'+e.hz;
 if(['trickroom','magicroom','wonderroom','gravity','tailwind','safeguard','mist','luckychant','haze','healbell','aromatherapy','defog','courtchange','perishsong','fairylock','wideguard','quickguard','matblock','craftyshield','followme','ragepowder','chillyreception'].includes(k))return k==='ragepowder'?'followme':k==='aromatherapy'?'healbell':k==='chillyreception'?'weather':k;
 if(t==null||sideOf(t)===sideOf(p))return null;if(e.st||k==='yawn')return'status'+t;
 return e.cf||e.att||['leechseed','taunt','encore','torment','disable','curse','nightmare','meanlook','block','spiderweb','octolock','tarshot','healblock','embargo','gastroacid','worryseed','simplebeam','soak','roar','whirlwind'].includes(k)?k+t:null}
// What a status condition is worth against this Pokémon right now.
function stWorth(S,st,p,q){const f=act(S,q),phys=f.mv.filter(x=>MV[x].c==='P').length,spec=f.mv.filter(x=>MV[x].c==='S').length,hp=f.hp/f.maxhp;
 if(f.ability==='magicguard'&&st!=='par'&&st!=='slp'&&st!=='frz'||['guts','quickfeet','marvelscale'].includes(f.ability)&&st!=='slp'||f.ability==='poisonheal'&&PSN.includes(st)||f.mv.some(x=>MV[x].key==='rest')&&st!=='slp')return .08;
 return st==='slp'||st==='frz'?.85:st==='par'?(speed(S,q)>speed(S,p)?.62:.5):st==='brn'?(phys>spec?.65:hp>.6?.5:.3):st==='tox'?(hp>.5?.6:.35):hp>.5?.5:.3}
// What raising its own stats brings: only the stats its moves use, less each time, and little for evasion.
function sbWorth(me,sb,fast){const has=c=>me.mv.some(i=>MV[i].c===c);let v=0;for(const k in sb){const n=sb[k];if(n<=0||me.bo[k]>=4)continue;const w=k==='atk'?(has('P')?.34:0):k==='spa'?(has('S')?.34:0):k==='spe'?(fast?.1:.3):k==='def'||k==='spd'?.17:.08;v+=w*Math.min(3,n)*Math.max(.25,1-me.bo[k]*.25)}return Math.min(.85,v)}
// Attacks that don't hurt this turn, or only under a condition the rival can't count on.
const SLOW_HITS=new Set(['futuresight','doomdesire','bide','counter','mirrorcoat','metalburst','comeuppance','shelltrap','finalgambit']);
// How much of an attack's value is left once its conditions are considered (0 = it would fail).
function aiCatch(S,p,t,mv,x){const{me,hpF,inc,fast}=x,foe=act(S,t),k=mv.key;
 switch(k){case'fakeout':case'firstimpression':return me.acts?0:1;case'dreameater':return asleep(foe)?1:0;case'snore':return asleep(me)?1:0;
  case'lastresort':return me.mv.length>1&&me.mv.every(i=>MV[i].key==='lastresort'||(me.usedMv||[]).includes(i))?1:0;case'spitup':return me.v.stock?1:0;
  case'fling':return flingPow(S,me)?.8:0;case'naturalgift':return GIFT[held(S,me)]?.8:0;case'poltergeist':return foe.it==='none'?0:1;case'steelroller':return S.terrain.k?1:0;
  case'focuspunch':return inc>.05&&!me.v.sub?.25:.8;case'suckerpunch':case'thunderclap':return .8;case'upperhand':return .15;case'futuresight':case'doomdesire':return S.sides[sideOf(t)].fut?.[slotOf(t)]?0:.7;
  case'bide':return .1;case'counter':case'mirrorcoat':case'metalburst':case'comeuppance':return 0;case'shelltrap':return .3;case'synchronoise':return foe.ty.some(y=>me.ty.includes(y))?1:0;case'burnup':return me.ty.includes(1)?1:0;case'doubleshock':return me.ty.includes(3)?1:0;
  case'hyperspacefury':return spName(me)==='Hoopa-Unbound'?1:0;case'aurawheel':return spName(me).startsWith('Morpeko')?1:0;case'finalgambit':return hpF<.5||me.hp>=foe.hp?.6:0;case'endeavor':return me.hp<foe.hp?.8:0;
  case'explosion':case'selfdestruct':case'mistyexplosion':return alive(S,sideOf(p))<2?.2:hpF<.35||inc>=hpF&&!fast?.9:.35}
 if(mv.e.ohko)return .5;if(mv.e.half)return hpF<.5?.3:.75;if(mv.e.rest)return .75;if(mv.e.crash)return .9;if(mv.e.two&&!(wkFor(S,me)==='sun'&&k.startsWith('solar')||wkFor(S,me)==='rain'&&k==='electroshot'))return foe.protect?.5:.7;return 1}
// Rough worth of the status moves whose flags don't say it all: 0 = useless now, about .8 = very good.
const AI_ST={
 rest:x=>x.me.hp<x.me.maxhp&&(x.hpF<.4||x.me.status&&x.hpF<.7)&&x.inc<.5&&x.me.mv.some(i=>['sleeptalk','snore'].includes(MV[i].key))?.8:x.hpF<.35&&x.inc<.35?.6:0,
 sleeptalk:x=>asleep(x.me)?.9:0,substitute:x=>x.me.v.sub||x.hpF<=.3?0:x.inc<.25?.5:.12,leechseed:x=>x.foe.v.seed||x.foe.ty.includes(4)?0:.55,
 taunt:x=>!x.foe.v.taunt&&x.foe.mv.filter(i=>MV[i].c==='X').length>1?.4:.03,encore:x=>!x.foe.v.enc&&x.foe.lastMv>=0&&MV[x.foe.mv[x.foe.lastMv]]?.c==='X'?.55:.04,torment:x=>x.foe.v.torm?0:.12,disable:x=>x.foe.dis||!(x.foe.lastMv>=0)?0:.3,
 yawn:x=>!x.foe.v.yawn&&canStatus(x.S,x.t,'slp',x.me)?.5:0,curse:x=>x.me.ty.includes(13)?(!x.foe.v.curse&&x.hpF>.6?.35:0):x.safe&&x.hpF>.6&&x.me.bo.atk<4?.65:.02,
 wish:x=>x.sd.wish?.[slotOf(x.p)]?0:x.hpF<.7?.5:.1,healbell:x=>x.sick?.45:0,aromatherapy:x=>x.sick?.45:0,junglehealing:x=>x.hpF<.7||x.me.status?.5:0,lunarblessing:x=>x.hpF<.7||x.me.status?.5:0,lifedew:x=>x.hpF<.7?.4:0,
 aquaring:x=>x.me.v.aqua?0:.25,ingrain:x=>x.me.v.ingrain?0:.2,destinybond:x=>x.inc>=x.hpF&&x.fast?.75:.03,painsplit:x=>x.foe.hp>x.me.hp*1.6?.55:0,
 haze:x=>x.foeUp>=2?.6:.02,topsyturvy:x=>x.foeUp>=2?.6:0,psychup:x=>x.foeUp>=3?.4:0,heartswap:x=>x.foeUp>=2?.5:0,bellydrum:x=>x.hpF>.8&&x.inc<.35&&x.me.bo.atk<3?.8:0,filletaway:x=>x.hpF>.7&&x.inc<.35&&x.me.bo.spe<2?.7:0,clangoroussoul:x=>x.hpF>.6&&x.inc<.4&&x.me.bo.spa<2?.7:0,
 growth:x=>x.safe&&x.hpF>.6&&x.me.bo.spa<3?.6:.02,noretreat:x=>x.me.v.noret?0:x.safe?.7:.1,focusenergy:x=>x.me.v.focus?0:.2,tailwind:x=>x.sd.tw?0:x.fast?.1:.5,trickroom:x=>x.S.room?0:x.fast?0:.45,
 auroraveil:x=>wk(x.S)==='snow'&&!x.sd.scr.veil?.65:0,safeguard:x=>x.sd.safe?0:.12,mist:x=>x.sd.mist?0:.05,batonpass:x=>ups(x.me)>1&&x.bench&&!x.locked?.5:0,teleport:x=>x.bench&&!x.locked&&x.inc>.4?.15:0,
 partingshot:x=>x.bench&&!x.locked?.45:.15,chillyreception:x=>x.bench&&!x.locked?.2:0,shedtail:x=>x.bench&&!x.locked&&x.hpF>.6&&!x.me.v.sub?.4:0,healingwish:x=>x.bench&&x.hpF<.3&&x.weak?.5:0,lunardance:x=>x.bench&&x.hpF<.3&&x.weak?.5:0,memento:x=>x.bench&&x.hpF<.25?.4:0,
 revivalblessing:x=>x.sd.team.some(m=>m.fainted)?.9:0,strengthsap:x=>x.foe.bo.atk>-6?(x.hpF<.7?.7:.3):0,
 defog:x=>(Object.values(x.sd.hz).some(v=>v)?.6:0)+(Object.values(x.S.sides[1-sideOf(x.p)].scr).some(v=>v)?.3:0),tidyup:x=>Object.values(x.sd.hz).some(v=>v)?.6:x.safe?.5:.1,courtchange:x=>Object.values(x.sd.hz).some(v=>v)?.5:0,
 perishsong:x=>x.me.perish||alive(x.S,sideOf(x.p))<2?0:.1,helpinghand:x=>x.pal?.3:0,followme:x=>x.pal?.25:0,ragepowder:x=>x.pal?.25:0,wideguard:x=>x.pal?.1:0,quickguard:x=>x.pal?.05:0,coaching:x=>x.pal?.3:0,healpulse:x=>x.pal&&x.pal.hp*2<x.pal.maxhp?.5:0,floralhealing:x=>x.pal&&x.pal.hp*2<x.pal.maxhp?.5:0,
 meanlook:x=>x.foe.v.trap?0:.08,block:x=>x.foe.v.trap?0:.08,spiderweb:x=>x.foe.v.trap?0:.08,octolock:x=>x.foe.v.octo?0:.3,trick:x=>CHOICE.has(x.me.it)&&x.foe.it!==x.me.it?.35:.03,switcheroo:x=>CHOICE.has(x.me.it)&&x.foe.it!==x.me.it?.35:.03,
 stockpile:x=>(x.me.v.stock?.n||0)<3&&x.safe?.4:0,swallow:x=>x.me.v.stock&&x.hpF<.6?.5:0,shoreup:x=>x.hpF<.5&&x.inc<.5?.9:0,moonlight:x=>x.hpF<.5&&x.inc<.5?.9:0,synthesis:x=>x.hpF<.5&&x.inc<.5?.9:0,morningsun:x=>x.hpF<.5&&x.inc<.5?.9:0,roost:x=>x.hpF<.5&&x.inc<.5?.9:0,swallowed:()=>0,
 refresh:x=>['brn','par','psn','tox'].includes(x.me.status)?.4:0,takeheart:x=>x.me.status?.6:x.safe&&x.me.bo.spa<3?.6:.05,copycat:()=>.12,metronome:()=>.2,mirrormove:()=>.1,naturepower:()=>.3,assist:()=>.12,splash:()=>0,celebrate:()=>0,holdhands:()=>0,happyhour:()=>0,
 nightmare:x=>asleep(x.foe)&&!x.foe.v.night?.5:0,transform:x=>x.me.original?0:.6,mimic:()=>.05,soak:()=>.04,imprison:()=>.03,recycle:x=>x.me.it==='none'&&x.me.lastItem?.3:0,speedswap:x=>x.fast?0:.25,tarshot:x=>x.foe.v.tar?0:.1,captivate:()=>.1,venomdrench:x=>PSN.includes(x.foe.status)?.4:0,simplebeam:()=>.03,gastroacid:()=>.05,worryseed:()=>.04,
 spite:()=>.03,electrify:()=>.02,powder:()=>.03,magiccoat:()=>.03,snatch:()=>.03,grudge:()=>.02,embargo:()=>.03,healblock:()=>.04,acupressure:()=>.2,corrosivegas:x=>x.foe.it==='none'?0:.1};
// Type match-up as it stands right now: an Inverse Rift turns the chart around.
const effNow=(S,at,types)=>S.surge?.k==='inverse'?types.reduce((m,t)=>at<0||t<0?m:m*(CH[at][t]===0?2:1/CH[at][t]),1):eff(at,types);
// How a trainer's style shifts the worth of a move (rivals with a personality, and ghosts of friends).
function styleBias(S,st,mv,x){if(!mv)return 0;const X=mv.c==='X',e=mv.e;switch(st.k){
 case'allout':return X?(e.sb&&x.safe&&x.hpF>.7?-.05:-.35):.12;
 case'stall':return X?(e.hl||e.pro||e.hz||(e.st&&x.foe&&!x.foe.status)||['leechseed','toxic','willowisp','haze','defog','roost','softboiled','recover','slackoff','wish','spikes','toxicspikes','stealthrock'].includes(mv.key)?.22:0):-.06;
 case'hazard':{if(e.hz)return .4;const hz=o=>Object.values(S.sides[o].hz).some(v=>v>0);
  if(['rapidspin','defog'].includes(mv.key))return hz(x.s)?.12:0;return ['whirlwind','roar','dragontail'].includes(mv.key)&&hz(1-x.s)?.12:0}
 case'rain':case'sun':return e.wx===st.k&&S.weather.k!==st.k?.5:mv.c!=='X'&&mv.t===(st.k==='sun'?1:2)?.12:0;
 case'room':return mv.key==='trickroom'&&!S.room?.65:0;
 case'ghost':return Math.min(.3,(st.fav?.[mv.key]||0)*.35);
 default:return 0}}
function aiSlot(S,p,taken,plan={}){const r=aiRank(S,p,taken,plan);if(r.done)return r.done;
 const a=r.sw||r.scored[0].a;if(!r.sw&&r.scored[0].hit)for(const[q,y]of r.scored[0].hit)plan[q]=(plan[q]||0)+y;
 if(!r.sw&&r.scored[0].once)(plan.once??=new Set()).add(r.scored[0].once);return a}
// Every action of one Pokémon with its worth, best first (scored), and the switch it would rather make (sw). done: nothing to decide.
function aiRank(S,p,taken,plan={}){const s=sideOf(p),sd=S.sides[s],diff=S.cfg.diff,me=act(S,p),moves=legalMoves(S,p);if(moves[0].forced||me.cmd)return{done:moves[0]};
 const fs=foes(S,p,false);if(!fs.length)return{done:moves[0]};
 const main=fs.reduce((b,q)=>threat(S,q,p)>threat(S,b,p)?q:b,fs[0]),foe=act(S,main);
 const myFast=fs.every(q=>speed(S,p)>speed(S,q))!==twisted(S);const inc=maxThreat(S,p);const hpF=me.hp/me.maxhp;
 const locked=swLocked(S,s,p),pals=allies(S,p,true);
 // Bag: heal a Pokémon in danger, cure a nasty status.
 if(S.cfg.bag&&diff!=='easy'){const k=sd.kit,i=sd.on[slotOf(p)];const has=id=>k[id]>0&&!taken.has('item'+id)&&itemOK(S,s,id,i);
  if(hpF<.35&&inc<.5){const id=['maxpotion','fullrestore','hyperpotion','superpotion','sitrusberry','potion','oranberry'].find(has);if(id)return{done:{k:'item',id,on:i}}}
  if(['slp','frz','tox','brn'].includes(me.status)&&hpF>.5&&inc<.35){const id=['fullheal','lumberry',{slp:'chestoberry',frz:'aspear',brn:'rawst',tox:'pecha'}[me.status]].find(has);if(id)return{done:{k:'item',id,on:i}}}
  const dead=sd.team.map((m,j)=>j).filter(j=>sd.team[j].fainted);if(dead.length&&inc<.25&&hpF>.6){const id=['maxrevive','revive'].find(id=>k[id]>0&&!taken.has('item'+id));if(id)return{done:{k:'item',id,on:dead.sort((a,b)=>sd.team[b].sx.ko-sd.team[a].sx.ko)[0]}}}}
 const x={S,p,t:main,me,foe,sd,hpF,inc,fast:myFast,safe:inc<.35,locked,bench:bench(S,s).length,pal:pals.length?act(S,pals[0]):null,sick:sd.team.some(m=>!m.fainted&&m.status),weak:sd.team.some((m,i)=>!m.fainted&&!sd.on.includes(i)&&(m.status||m.hp*2<m.maxhp)),foeUp:ups(foe)};
 const left=q=>Math.max(0,act(S,q).hp/act(S,q).maxhp-(plan[q]||0)),choice=CHOICE.has(held(S,me));
 const scored=moves.map(a=>{if(a.i<0)return{a,v:.1,d:.1};const mv=MV[me.mv[a.i]];let v,t=main,dmg=0,hits=[],dead=false,once=null;
  if(mv.c!=='X'){const tg=mv.tg||'n';let d;
   if(tg==='F'||tg==='A'){const hit=positions(S).filter(q=>q!==p&&live(S,q)&&adj(S,p,q)&&!act(S,q).cmd&&(tg==='A'||sideOf(q)!==s));const spread=hit.length>1;d=0;for(const q of hit){const y=aiBlocked(S,p,q,mv)?0:estDmg(S,p,q,me.mv[a.i],spread);d+=sideOf(q)===s?-y*1.5:Math.min(y,left(q));if(sideOf(q)!==s)hits.push([q,y])}}
   else{let best=-1;for(const q of (S.n>1&&aimable(S,p,mv).length?aimable(S,p,mv).filter(q=>sideOf(q)!==s):[main])){const y=aiBlocked(S,p,q,mv)?0:estDmg(S,p,q,me.mv[a.i]),f=left(q),val=f<=0?y*.05:Math.min(y,f)+(y>=f?1:0);if(val>best){best=val;t=q;d=f<=0?y*.05:y}}if(best<0)d=0;else hits.push([t,d])}
   dmg=d;dead=d<=0;const foeF=act(S,t)?left(t)||1:1,now=!SLOW_HITS.has(mv.key);v=Math.min(d,foeF)*1.2;if(d>=foeF&&now){v+=1;if(myFast||mv.pr>0)v+=.6}
   if(mv.e.rc)v-=d*mv.e.rc*.5;if(mv.e.dr)v+=Math.min(d,foeF)*mv.e.dr*.4;if(mv.e.sb&&(mv.e.sb.spa<0||mv.e.sb.atk<0||mv.e.sb.def<0))v-=.08;
   if(mv.e.piv){if(locked)v-=.4;else v+=.05}if(mv.e.st&&d>0&&canStatus(S,t,mv.e.st[0],me))v+=mv.e.st[1]/100*.25;const left_=aiCatch(S,p,t,mv,x);v*=left_;if(!left_)dmg=0}
  else{v=.05;const safe=x.safe,h=AI_ST[mv.key];
   if(mv.e.sb)v=hpF>.6&&(safe||inc<hpF*.45)?sbWorth(me,mv.e.sb,myFast)*(safe?1:.6):.02;
   if(mv.e.tb)v=sideOf(main)!==s&&Object.keys(mv.e.tb).some(y=>foe.bo[y]>-2)&&!foe.v.sub?.2:.02;
   if(mv.e.hl)v=hpF<.5&&inc<mv.e.hl?.9:.0;
   if(mv.e.st)v=canStatus(S,main,mv.e.st[0],me)&&!foe.v.sub&&!(mv.e.powder&&foe.ty.includes(4))&&!(mv.key==='thunderwave'&&foe.ty.includes(8))?stWorth(S,mv.e.st[0],p,main)*(mv.a?Math.max(.55,mv.a/100):1):0;
   if(mv.e.cf)v=foe.conf||foe.ability==='owntempo'||foe.v.sub?0:.35;if(mv.e.att)v=foe.att||foe.g==='N'||me.g==='N'||foe.g===me.g?0:.3;
   if(mv.e.drag)v=foe.v.ingrain?0:x.foeUp>=2&&bench(S,1-s).length?.8:.05;
   if(mv.e.hz){const z=S.sides[1-s].hz[mv.e.hz];v=z===0&&alive(S,1-s)>3?.7:.05;if(z>={rocks:1,spikes:3,tspikes:2,web:1}[mv.e.hz])v=0;if(S.cfg.rotate&&S.cfg.clearHz&&S.turn%S.cfg.every===0)v=.02}
   if(mv.e.wx)v=S.weather.k===mv.e.wx?0:me.mv.some(y=>(mv.e.wx==='sun'&&MV[y].t===1)||(mv.e.wx==='rain'&&MV[y].t===2))?.5:.1;
   if(mv.e.tr)v=S.terrain.k===mv.e.tr?0:.3;if(mv.e.scr)v=sd.scr[mv.e.scr]?0:.45;if(mv.e.pro)v=stallCount(S,me)?0:(foe.charge!==-1||S.sides[s].fut?.[slotOf(p)]?.t===S.turn?.9:.08);
   if(h)v=h(x);if(['healpulse','floralhealing','dragoncheer','instruct','afteryou','acupressure','purify'].includes(mv.key)&&pals.length)t=pals[0];
   if(!myFast&&inc>=hpF&&mv.key!=='destinybond')v*=.2;
   // Choice items lock their holder into what it picks: a status move is rarely worth that.
   if(choice&&!['trick','switcheroo','partingshot'].includes(mv.key))v*=.3;
   if(!['S','L','P','Y'].includes(mv.tg||'n')&&aiBlocked(S,p,t,mv)){v=0;dead=true}
   if(S.n>1){once=aiOnce(S,p,mv,t);if(once&&plan.once?.has(once)){v=0;dead=true}}}
  const v0=v;if(diff==='easy')v=v*.4+Math.random()*.6;else if(diff==='normal')v+=Math.random()*.15;else v+=Math.random()*.04;if(dead)v-=.6;return{a:{...a,...(S.n>1&&aimable(S,p,mv).length?{t}:{})},v,b:v0,d:dmg,hit:hits,once}});
 // A personality only leans towards moves that do something right now (no Recover at full health, no rocks already up).
 const st=sd.style;if(st)for(const o of scored)if(o.a.i>=0&&(o.b==null||o.b>.03))o.v+=styleBias(S,st,MV[me.mv[o.a.i]],{...x,s});
 scored.sort((x,y)=>y.v-x.v);const out={scored,sw:null,x};
 // An all-out attacker never switches by choice. A ghost switches about as often as the trainer it copies.
 if(st?.k==='allout')return out;
 if(st?.k==='ghost'&&!locked&&S.turn>1&&scored[0].v<1.4){const sw=legalSwitches(S,p).filter(i=>!taken.has(i));if(sw.length&&Math.random()<(hpF<.35?st.low:st.sw*.7)){let b=-1,bv=-1e9;for(const i of sw){const v=-withActive(S,p,i,()=>maxThreat(S,p))+matchup(S,p,i)*.5;if(v>bv){bv=v;b=i}}if(b>=0){out.sw={k:'switch',to:b};return out}}}
 // switching
 if(diff!=='easy'&&!locked&&legalSwitches(S,p).length){const killable=inc>=hpF*.95&&!myFast;const bestOut=scored[0].v;
  if((killable&&bestOut<1)||(me.bo.atk<=-2&&me.mv.every(x=>MV[x].c!=='S'))||me.perish===1||me.v.yawn===1&&canStatus(S,p,'slp',me)){let b=-1,bv=-1e9;for(const i of legalSwitches(S,p).filter(i=>!taken.has(i))){const v=withActive(S,p,i,()=>maxThreat(S,p));const sc=-v+matchup(S,p,i)*.5;if((v<.45||me.perish===1)&&sc>bv){bv=sc;b=i}}
   if(b>=0)out.sw={k:'switch',to:b}}
  // Nothing it can do here matters, or the match-up is clearly lost: let someone else take over. Not straight after coming in,
  // and not when it is nearly down (the free switch after it faints is worth more).
  else if(hpF>.25&&bestOut<1&&S.turn-(me.inT??-9)>1){const hurt=Math.max(0,...scored.map(o=>o.d||0)),stuck=hurt<.06&&bestOut<.3,bad=inc>=.34&&hurt<inc*.7&&bestOut<.55;
   // Held to one move that can only fail (First Impression with a Choice item): anyone else is better.
   if(stuck||bad){const now=scored.length===1&&!hurt?-9:matchup(S,p,sd.on[slotOf(p)]);let b=-1,bv=-1e9;for(const i of legalSwitches(S,p).filter(i=>!taken.has(i))){const v=matchup(S,p,i)-withActive(S,p,i,()=>maxThreat(S,p))*.4;if(v>bv){bv=v;b=i}}
    if(b>=0&&bv-now>(stuck?.1:diff==='hard'?.35:.6))out.sw={k:'switch',to:b}}}}
 return out}
// ---------- Hard: thinking a turn ahead ----------
// The Hard rival plays its best few options through against what the player is likely to do, with the real
// rules, and takes the one that leaves it best off. It never looks at the choice the player actually made.
function aiValue(S,s){if(S.phase==='over')return S.winner===s?9:S.winner===-1?0:-9;let v=0;
 S.sides.forEach((sd,k)=>{let x=0;for(const m of sd.team)if(!m.fainted)x+=.45+m.hp/m.maxhp*(m.status?.88:1);const up=sd.team.filter(m=>!m.fainted).length-1;x-=(sd.hz.rocks*.05+sd.hz.spikes*.04+sd.hz.tspikes*.03+sd.hz.web*.03)*up;x+=.05*((sd.scr.reflect>0)+(sd.scr.light>0)+(sd.scr.veil>0)*2);
  for(let j=0;j<S.n;j++){const m=act(S,posOf(k,j));if(m&&!m.fainted)x+=.05*Object.values(m.bo).reduce((a,n)=>a+n,0)*(m.hp/m.maxhp)-(m.v.seed?.12:0)-(m.conf>0?.06:0)}v+=k===s?x:-x});
 for(let j=0;j<S.n;j++){const a=posOf(s,j),b=foeOf(S,a);if(!live(S,a)||b<0)continue;const A=act(S,a),D=act(S,b),mine=Math.min(threat(S,a,b),D.hp/D.maxhp),theirs=Math.min(threat(S,b,a),A.hp/A.maxhp),fast=speed(S,a)>speed(S,b)!==twisted(S);v+=(mine-theirs)*.45+(fast?.08:-.08)+(fast&&mine>=D.hp/D.maxhp?.3:!fast&&theirs>=A.hp/A.maxhp?-.3:0)}
 return v}
function aiThink(S,s){const st=S.sides[s].style;if(S.cfg.diff!=='hard'||S.phase!=='choose'||st?.k==='ghost'||!foes(S,posOf(s,0),false).length)return aiChoose(S,s);
 // Each Pokémon's best few options; in double and triple battles, the combinations of them.
 const slots=Array.from({length:S.n},(_,k)=>posOf(s,k)),keep=S.n===1?3:S.n===2?3:2;let bag=false;
 const opts=slots.map(p=>{if(!live(S,p))return[{a:{k:'pass'},v:0}];const r=aiRank(S,p,new Set());if(r.done){if(r.done.k==='item')bag=true;return[{a:r.done,v:1}]}
  const l=r.scored.filter(o=>o.a.i>=0).slice(0,keep).map(o=>({a:o.a,v:o.v,once:o.once}));if(!l.length)l.push({a:r.scored[0].a,v:0});
  if(st?.k!=='allout'&&!r.x.locked){const sw=(S.n===1?legalSwitches(S,p).map(i=>({i,v:matchup(S,p,i)})).sort((a,b)=>b.v-a.v).slice(0,2).map(o=>o.i):[]);if(r.sw&&!sw.includes(r.sw.to))sw.push(r.sw.to);for(const i of sw)l.push({a:{k:'switch',to:i},v:r.sw?.to===i?r.scored[0].v+.1:0})}return l});
 if(bag&&S.n>1)return aiChoose(S,s);
 let cand=[{a:[],v:0,once:[]}];for(const o of opts)cand=cand.flatMap(c=>o.filter(x=>(x.a.k!=='switch'||!c.a.some(y=>y.k==='switch'&&y.to===x.a.to))&&!(x.once&&c.once.includes(x.once))).map(x=>({a:[...c.a,x.a],v:c.v+Math.min(1,x.v),once:x.once?[...c.once,x.once]:c.once})));
 if(cand.length<2)return aiChoose(S,s);if(cand.length>14)cand=cand.sort((a,b)=>b.v-a.v).slice(0,14);
 // The player's likely answers: the best-looking one, and in single battles the hardest hit if that is another.
 const base={...S.cfg,crit:false,rolls:false},replies=[{k:'pass'}];
 if(S.need[1-s]){replies[0]=aiChoose(S,1-s);if(S.n===1&&live(S,posOf(1-s,0))){const q=aiRank(S,posOf(1-s,0),new Set());if(!q.done){const top=replies[0],hard=[...q.scored].sort((a,b)=>(b.d||0)-(a.d||0))[0].a;if(top.k!=='move'||hard.i!==top.i)replies.push(hard)}}}
 for(const c of cand){let sum=0,n=0;const mine=S.n===1?c.a[0]:{k:'multi',a:c.a};replies.forEach((rep,j)=>{const w=j?.6:1;for(const seed of S.n===1?[1,2,3,4]:[1,2,3]){try{const x=structuredClone(S);x.cfg=base;x.r=(x.r^Math.imul(seed*7919+j,0x9E3779B1))|0;const acts=[];acts[s]=structuredClone(mine);acts[1-s]=structuredClone(rep);step(x,acts);
   for(let g=0;g<4&&x.phase==='replace';g++)step(x,[0,1].map(k=>x.need[k]?aiChoose(x,k):{k:'pass'}));sum+=aiValue(x,s)*w;n+=w}catch{}}});
  c.t=(n?sum/n:-99)+c.v*.18-.06*c.a.filter(a=>a.k==='switch').length}
 const best=cand.sort((a,b)=>b.t-a.t)[0];return S.n===1?best.a[0]:{k:'multi',a:best.a}}

// ===================== NARRATION =====================
const pick=a=>a[Math.floor(Math.random()*a.length)];
const TFX=[['a shockwave of raw force','a blur of pure power'],['a roaring spiral of flame','white-hot fire that turns the air to shimmer'],['a crashing torrent of water','a pressurised blast that sprays the front rows'],['crackling bolts that light up the stadium','a jagged arc of lightning'],['a storm of razor leaves','blades of living green'],['a freezing gale that frosts the turf','glittering ice shards'],['a thunderous martial blow','a fist wreathed in fighting spirit'],['a sickly purple surge','dripping venom that hisses on the ground'],['a fissure that splits the arena floor','a wave of shattered earth'],['a howling cutting wind','a dive from the very top of the dome'],['a pulse of warped light','an invisible wave that bends the air'],['a buzzing swarm of energy','a chittering strike'],['a rain of jagged boulders','stone that erupts from the ground'],['a ghostly orb from another world','shadows that claw their way forward'],['a draconic roar given shape','an ancient, furious energy'],['a wave of pure darkness','a strike from the shadows'],['a gleaming steel beam','a strike that rings like a bell'],['a shimmering burst of starlight','a pastel wave that sparkles across the field']];
const CROWD=['The crowd is on its feet!','Gasps ripple around the stadium!','The commentators can barely keep up!','Flash bulbs explode across the stands!','A wall of noise shakes the dome!','Silence... then a roar from the crowd!'];
function flair(e,S,me){const full=S.cfg.narr==='full';if(S.cfg.narr==='off')return null;const side=S.sides[sideOf(e.s)]||{};const tn=side.name;
 if(e.k==='switch')return full?pick([`${tn}: "Go, ${e.name}!" ${e.name} slams onto the field and lets out a battle cry!`,`${tn} hurls the capsule high: "${e.name}, it's your stage!"`,`A blaze of light: ${e.name} lands in a crouch, eyes locked on its foe!`]):`${tn} sends out ${e.name}!`;
 if(e.k==='move'){if(e.charge==='ground')return e.name+' burrowed underground!';if(e.charge==='charge')return e.name+' is charging '+e.mv+'!';if(e.charge)return e.charge==='air'?`${e.name} launches itself high above the stadium lights!`:`${e.name} dives deep beneath the arena waters!`;
  return full&&e.t>=0?`${e.name} unleashes ${e.mv}! ${pick(TFX[e.t])}!`.replace(/!(\s+)(\w)/,(a,b,c)=>'! '+c.toUpperCase()):`${e.name} used ${e.mv}!`}
 return null}

