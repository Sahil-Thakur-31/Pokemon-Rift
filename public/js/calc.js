// Pokémon Rift: the damage calculator (More, the Pokédex and the Team page). It asks the battle engine itself (calc in moves.js),
// so the numbers are the ones a battle would give. Nothing here changes a battle or a saved team.
// s: the two sides. wx, tr: weather and terrain ('' none); wxA, trA: set by an ability, so they follow the Pokémon picked. best: show the best moves it can learn.
const DC={s:[null,null],wx:'',tr:'',wxA:false,trA:false,crit:false,dbl:false,best:[false,false]};
const DC_BO=[['atk','Attack'],['def','Defense'],['spa','Sp. Atk'],['spd','Sp. Def'],['spe','Speed']];
const DC_ST=[['','Healthy'],['brn','Burned'],['par','Paralyzed'],['psn','Poisoned'],['tox','Badly poisoned'],['slp','Asleep'],['frz','Frozen']];
const DC_TRAIN=[['own','As built'],['atk','Max attack and Speed'],['def','Max HP and Defense'],['spd','Max HP and Sp. Def'],['none','No training']];
const dcSide=(b,src=-1)=>({b:tcCopy(b),src,hp:100,st:'',bo:Object.fromEntries(DC_BO.map(([k])=>[k,0])),tw:false,scr:false,train:'own',base:{ev:[...b.ev],nat:[...b.nat]}});
// Does it attack more with physical moves than special ones?
const dcPhys=b=>{const n=c=>b.mv.filter(i=>MV[i]?.c===c).length,p=n('P'),s=n('S');return p===s?b.bs[1]>=b.bs[3]:p>s};
// EVs and nature for a kind of training. Also used by the quick training buttons of the team builder.
function trainFor(k,b){const p=dcPhys(b),low=p?3:1;
 return{atk:{ev:p?[0,252,0,0,4,252]:[0,0,0,252,4,252],nat:[p?1:3,low]},fast:{ev:p?[0,252,0,0,4,252]:[0,0,0,252,4,252],nat:[5,low]},bulk:{ev:p?[252,252,0,0,4,0]:[252,0,0,252,4,0],nat:[p?1:3,low]},
  def:{ev:[252,0,252,0,4,0],nat:[2,low]},spd:{ev:[252,0,4,0,252,0],nat:[4,low]},none:{ev:[0,0,0,0,0,0],nat:[1,1]}}[k]}
// The buttons on the Team page: a name for each kind of training, and whether a build already has it.
const TRAIN_SETS=[['fast','Fast attacker'],['bulk','Strong and bulky'],['def','Physical wall'],['spd','Special wall']];
const trainIs=(b,k)=>{const t=trainFor(k,b);return t.ev.join()===b.ev.join()&&t.nat.join()===b.nat.join()};
function dcTrain(x,k){const t=k==='own'?x.base:trainFor(k,x.b);x.train=k;x.b.ev=[...t.ev];x.b.nat=[...t.nat]}
function dcInit(){if(!DC.s[0])dcSet(0,team[0],0);if(!DC.s[1])dcSet(1,build(dexIndex.get(445)??0))}
// Put a Pokémon on a side. Weather or terrain its ability brings is switched on, unless the player chose one.
function dcSet(i,b,src=-1){DC.s[i]=dcSide(b,src);dcAuto()}
function dcAuto(){const k=DC.s.filter(Boolean).map(x=>x.b.ab.replace(/^pk_/,'')),w=k.map(a=>entryWeather[a]).find(Boolean)||'',t=k.map(a=>entryTerrain[a]).find(Boolean)||'';
 if(DC.wxA||!DC.wx){DC.wx=w;DC.wxA=!!w}if(DC.trA||!DC.tr){DC.tr=t;DC.trA=!!t}}
// A battle state with just these two on the field. Position 0 is the left side, 1 the right one.
function dcState(){const plain=FIELDS.findIndex(f=>!f.w&&!f.t),S=newBattle({...DEF_CFG,lvl:cfg.lvl,std:cfg.std,size:1,fmt:1,bag:0,ban:[],surge:false,rotate:false,clock:false,start:plain},DC.s.map(x=>[x.b]),['A','B'],1,[{},{}]);
 S.phase='choose';if(DC.dbl)S.n=2;S.weather={k:DC.wx||null,left:0};S.terrain={k:DC.tr||null,left:0};
 S.sides.forEach((sd,i)=>{const x=DC.s[i],m=sd.team[0];sd.on=DC.dbl?[0,-1]:[0];m.hp=clamp(Math.floor(m.maxhp*x.hp/100),1,m.maxhp);m.status=x.st||null;if(x.st==='tox')m.tox=1;if(x.st==='slp')m.slp=2;if(m.ability==='slowstart')m.slow=5;Object.assign(m.bo,x.bo);
  sd.tw=x.tw?4:0;if(x.scr)sd.scr={reflect:5,light:5,veil:0};if(m.it==='booster'&&PARADOX.includes(m.ability)&&!paradoxOn(S,m)){m.v.booster=1;m.it='none'}});
 // Trace copies the other one's ability, and Mimicry and the weather forms follow the field.
 for(const i of[0,1]){const m=act(S,i),o=act(S,1-i);if(m.ability==='trace'&&o.ability&&!UNTRACEABLE.has(o.ability))m.ability=o.ability}
 for(const i of [0,1])if(gasOn(S,act(S,i))&&act(S,i).ability!=='neutralizinggas')suppress(S,i,[]);
 fieldForms(S,[],null,'field');paradoxCheck(S,null);return S}
// How often a move hits: [[times, chance], …]. The same chances as hitCount in moves.js.
function dcHits(S,m,mv){const n=mv.e.multi,dice=held(S,m)==='dice';if(!n||n===1)return[[1,1]];if(mv.key==='watershuriken'&&spName(m)==='Greninja-Ash'&&m.ability==='battlebond')return[[3,1]];
 const even=(a,b)=>Array.from({length:b-a+1},(_,i)=>[a+i,1/(b-a+1)]);
 if(dice&&n===10&&m.ability!=='skilllink')return even(4,10);if(!Array.isArray(n))return[[n,1]];if(m.ability==='skilllink')return[[n[1],1]];if(dice&&n[1]===5)return even(4,5);
 return n[0]===2&&n[1]===5?[[2,.35],[3,.35],[4,.15],[5,.15]]:even(n[0],n[1])}
const dcAdd=(m,k,p)=>m.set(k,(m.get(k)||0)+p);
// The damage of one use as a map of amount to chance. later: the target was hit before, so effects of full HP and a used-up berry no longer count.
function dcUse(S,as,ds,mv,later=false){
 // Aegislash attacks in its Blade Forme; Protean and Libero turn their Pokémon into the type of its move.
 const now=act(S,as);if(now.ability==='stancechange'&&spName(now)==='Aegislash'&&mv.c!=='X'){S=JSON.parse(JSON.stringify(S));formChange(S,as,'Aegislash-Blade',[])}
 else if(['protean','libero'].includes(now.ability)){const t=moveType(S,now,mv).type;if(t>=0){S=JSON.parse(JSON.stringify(S));act(S,as).ty=[t]}}
 const a=act(S,as),d=act(S,ds),keep={hp:d.hp,it:d.it,def:d.bo.def,hurt:d.hurt},wear={weakarmor:-1,stamina:1}[breaker(a,mv)?'':d.ability]||0,spread=DC.dbl&&'FA'.includes(reachOf(S,a,mv)),va=speed(S,as),vd=speed(S,ds),pa=priority(a,mv,S),first=pa>0||pa===0&&(va!==vd&&va>vd!==twisted(S)),
  bond=!mv.e.multi&&a.ability==='parentalbond'&&!spread&&!mv.e.two&&!mv.e.ohko&&!NO_BOND.has(mv.key),hits=bond?[[2,1]]:dcHits(S,a,mv),most=Math.max(...hits.map(h=>h[0])),rolls=cfg.rolls?Array.from({length:16},(_,i)=>85+i):[100],shell=!later&&d.hp===d.maxhp;
 const out=new Map();let run=new Map([[0,1]]),info=null;
 for(let h=1;h<=most;h++){if(h>1||later){d.hp=Math.min(d.hp,d.maxhp-1)||1}
  const one=new Map();let r;for(const roll of rolls){r=calc(S,as,ds,mv,{crit:DC.crit,roll,spread,hit:h,bond:bond&&h===2,first,last:!first,shell});dcAdd(one,r.dmg,1/rolls.length)}
  info??=r;if(r.berry)d.it='none';if(wear&&(r.phys||wear>0)&&r.dmg)d.bo.def=clamp(d.bo.def+wear,-6,6);if(r.dmg)d.hurt=true;const nx=new Map();for(const[x,p]of run)for(const[y,q]of one)dcAdd(nx,x+y,p*q);run=nx;
  const w=hits.find(x=>x[0]===h)?.[1];if(w)for(const[x,p]of run)dcAdd(out,x,p*w)}
 const used=d.it!==keep.it;d.hp=keep.hp;d.it=keep.it;d.bo.def=keep.def;d.hurt=keep.hurt;return{dist:out,e:info.e,type:info.type,phys:info.phys,berry:used,hits,spread}}
// HP won or lost at the end of a turn: weather, Leftovers, Black Sludge, Grassy Terrain, poison and burns.
function dcRest(S,p,turn){const m=act(S,p),f=n=>Math.max(1,Math.floor(m.maxhp/n)),guard=m.ability==='magicguard';let x=0;
 if(!guard&&S.weather.k==='sand'&&wk(S)==='sand'&&!m.ty.some(t=>t===8||t===12||t===16)&&!['overcoat','sandveil','sandrush','sandforce'].includes(m.ability)&&held(S,m)!=='goggles')x-=f(16);
 if(S.terrain.k==='grassy'&&grounded(m,S))x+=f(16);const it=held(S,m);if(it==='satchel'||it==='sludge'&&m.ty.includes(7))x+=f(16);else if(it==='sludge'&&!guard)x-=f(8);
 if(PSN.includes(m.status)){if(m.ability==='poisonheal')x+=f(8);else if(!guard)x-=m.status==='psn'?f(8):f(16)*turn}
 if(m.status==='brn'&&!guard)x-=f(m.ability==='heatproof'?32:16);return x}
// The chance to knock the target out within 1, 2, 3 and 4 uses.
function dcKO(S,as,ds,mv,one){const d=act(S,ds),a=act(S,as),mb=breaker(a,mv),full=d.hp===d.maxhp,single=one.hits.length===1&&one.hits[0][0]===1&&a.ability!=='parentalbond';
 const face=!mb&&(d.ability==='disguise'||d.ability==='iceface'&&one.phys),hang=full&&single&&(d.ability==='sturdy'&&!mb||held(S,d)==='charm'),no=['falseswipe','holdback'].includes(mv.key);
 const next=dcUse(S,as,ds,mv,true).dist,out=[];let hp=new Map([[d.hp,1]]),ko=0;
 // The berry is gone after the first use.
 if(one.berry){const it=d.it;d.it='none';const n2=dcUse(S,as,ds,mv,true).dist;d.it=it;next.clear();for(const[k,v]of n2)next.set(k,v)}
 for(let t=1;t<=4;t++){const D=t===1?(face&&single?new Map([[d.ability==='disguise'?Math.floor(d.maxhp/8):0,1]]):one.dist):next,left=new Map();
  for(const[h,p]of hp)for(const[x,q]of D){let y=h-x;if(y<=0&&(no||t===1&&hang))y=1;if(y<=0)ko+=p*q;else dcAdd(left,y,p*q)}
  out.push(Math.min(1,ko));const r=dcRest(S,ds,t);hp=new Map();for(const[h,p]of left){const y=Math.min(d.maxhp,h+r);if(y<=0)ko+=p;else dcAdd(hp,y,p)}if(ko>=1-1e-9)break}
 return{p:out,note:face?(d.ability==='disguise'?'Disguise takes the first hit':'Ice Face takes the first hit'):hang&&Math.max(...one.dist.keys())>=d.hp?(d.ability==='sturdy'&&!mb?'Sturdy leaves 1 HP':'Focus Sash leaves 1 HP'):''}}
const dcPct=p=>p>=.995?'99%':p<.01?'under 1%':Math.round(p*100)+'%';
function dcWords(k){const i=k.p.findIndex(p=>p>1e-6);if(i<0)return['Needs 5 or more hits','far'];const n=i+1,s=n===1?'1 hit':n+' hits',sure=k.p[i]>=1-1e-6;
 return[sure?`Knocks out in ${s}`:`${dcPct(k.p[i])} to knock out in ${s}`,n===1?(sure?'ko':'may'):n===2?'two':'far']}
// Everything a side's moves do to the other side, strongest first when the best moves are shown.
function dcRows(i,S=dcState()){const as=i,ds=1-i,d=act(S,ds),b=DC.s[i].b,ids=DC.best[i]?SP[b.sp].learn:b.mv;
 let l=ids.map(id=>MV[id]).filter(m=>m&&m.c!=='X').map(mv=>{const u=dcUse(S,as,ds,mv),k=[...u.dist.keys()];let min=Math.min(...k),max=Math.max(...k),avg=0;for(const[x,p]of u.dist)avg+=x*p;return{mv,u,min,max,avg}});
 if(DC.best[i]){const slow=m=>m.e.rest||m.e.two||m.key==='focuspunch'?.5:EXPLODE.has(m.key)||m.e.ohko?0:1;l=l.filter(x=>x.max>0).sort((x,y)=>y.avg*(y.mv.a?y.mv.a/100:1)*slow(y.mv)-x.avg*(x.mv.a?x.mv.a/100:1)*slow(x.mv)).slice(0,8)}
 for(const x of l){x.lo=Math.floor(x.min*1000/d.maxhp)/10;x.hi=Math.floor(x.max*1000/d.maxhp)/10;x.ko=x.max>0&&!x.mv.e.ohko&&x.mv.e.fixed!=='half'&&x.mv.key!=='endeavor'?dcKO(S,as,ds,x.mv,x.u):null}
 return{l,hp:d.hp,max:d.maxhp,status:b.mv.map(id=>MV[id]).filter(m=>m&&m.c==='X')}}

// ---------- page ----------
const dcName=x=>esc(x.b.nick&&x.src>=0?x.b.nick:spName(x.b));
function dcRowHTML(x,D){const{mv,u}=x,e=u.e,none=e===0,odd=!none&&x.max===0,[w,c]=none?['No effect','none']:odd?['Depends on the battle','far']:mv.e.ohko?['Knocks out if it lands','may']:x.ko?dcWords(x.ko):['Never knocks out by itself','far'];
 const now=D.hp/D.max*100,lo=clamp(now-Math.min(x.hi,now),0,100),hi=clamp(now-Math.min(x.lo,now),0,100),eT=none||mv.e.fixed||mv.e.ohko||e===1?'':`${tgX(e)}×`;
 return `<div class="dcRow ${c}" data-info="m:${mv.id}" style="--type:${u.type>=0?TC[u.type]:'#888'}"><div class="dcL1">${u.type>=0?tchip(u.type):''}<b>${esc(mv.n)}</b>${eT?`<i class="dcE ${e>1?'up':'dn'}">${eT}</i>`:''}<strong>${none?'0%':odd?'?':mv.e.ohko?'100%':x.lo===x.hi?x.lo+'%':`${x.lo}–${x.hi}%`}</strong></div>
 <span class="dcBar" aria-hidden="true"><i class="a" style="width:${lo}%"></i><i class="b" style="left:${lo}%;width:${Math.max(0,hi-lo)}%"></i></span>
 <div class="dcL2"><b>${w}</b><span>${[x.ko?.note,none||odd||mv.e.ohko?'':`${x.min===x.max?x.min:x.min+'–'+x.max} of ${D.hp} HP`,mv.a&&mv.a<100?mv.a+'% to hit':''].filter(Boolean).join(' · ')}</span></div></div>`}
function dcList(i,S){const D=dcRows(i,S),x=DC.s[i],y=DC.s[1-i],seg=(v,l)=>`<button type="button" data-dcbest="${i}:${v}" class="${+DC.best[i]===v?'on':''}" aria-pressed="${+DC.best[i]===v}">${l}</button>`;
 return `<section class="card tgCard dcCard"><h3 class="tgH">${icon('swords')}<span>${dcName(x)} hits ${dcName(y)}</span></h3><div class="dxSeg" role="group" aria-label="Moves shown">${seg(0,'Its moves')}${seg(1,'Best it can learn')}</div>
 <div class="dcRows">${D.l.map(r=>dcRowHTML(r,D)).join('')||'<p class="tgNone">No attacking moves.</p>'}</div>${!DC.best[i]&&D.status.length?`<p class="dcStat">No damage: ${D.status.map(m=>esc(m.n)).join(', ')}</p>`:''}</section>`}
function dcSideV(i,S){const x=DC.s[i],m=act(S,i),tags=[x.hp<100?x.hp+'% HP':'',x.st?DC_ST.find(s=>s[0]===x.st)[1]:'',...DC_BO.filter(([k])=>x.bo[k]).map(([k,n])=>`${n} ${x.bo[k]>0?'+':'−'}${Math.abs(x.bo[k])}`),x.train==='own'?'':DC_TRAIN.find(t=>t[0]===x.train)[1],x.tw?'Tailwind':'',x.scr?'Screens':''].filter(Boolean);
 return `<button type="button" class="dcSide" data-dcedit="${i}" style="--type:${TC[x.b.ty[0]]}" aria-label="Change ${dcName(x)}">${sprite(x.b,false)}<b class="fitW">${dcName(x)}</b><span class="chips">${x.b.ty.map(tchip).join('')}</span>
 <small class="dcKit">${itemIcon(x.b.it)}<span>${x.b.it==='none'?'No item':esc(itemName(x.b))}</span></small><small>${esc(AB[x.b.ab][0])}</small><small>${m.hp} HP · ${speed(S,i)} Speed</small>${tags.length?`<span class="dcTags">${tags.map(t=>`<i>${t}</i>`).join('')}</span>`:''}<span class="dcChange">${icon('edit')}Change</span></button>`}
function calcV(){dcInit();dcFollow();const S=dcState(),v=[speed(S,0),speed(S,1)],slow=twisted(S),f=v[0]===v[1]?null:(v[0]>v[1])!==slow?0:1;
 const sel=(id,l,o,val)=>`<label>${l}<select id="${id}"><option value="">None</option>${Object.entries(o).map(([k,n])=>`<option value="${k}" ${k===val?'selected':''}>${n}</option>`).join('')}</select></label>`,tog=(k,l,on)=>`<button type="button" class="dcTog${on?' on':''}" data-dctog="${k}" aria-pressed="${on}">${l}</button>`;
 return `<div class="tgPage dcPage" id="dcPage"><div class="tgHead"><div>${moreBack()}<h2>Damage calculator</h2></div></div>
 <section class="card dcTop"><div class="dcVs">${dcSideV(0,S)}<button type="button" class="iconBtn dcSwap" data-dcswap="1" aria-label="Swap sides" title="Swap sides">${icon('swap')}</button>${dcSideV(1,S)}</div>
 <p class="dcFirst">${f==null?'Both have the same Speed: either can go first.':`<b>${dcName(DC.s[f])}</b> goes first with normal-priority moves.`}</p>
 <div class="form dcForm">${sel('dcWx','Weather',WN,DC.wx)}${sel('dcTr','Terrain',TN,DC.tr)}</div><div class="dcTogs">${tog('crit','Critical hit',DC.crit)}${tog('dbl','Double battle',DC.dbl)}</div></section>
 <div class="dcCols">${dcList(0,S)}${dcList(1,S)}</div>
 <p class="tgNote dcNote">Level ${cfg.lvl}${cfg.rolls?'':', damage rolls off'}, from your rules. The knockout chance assumes every hit lands and counts Leftovers, weather, poison and burns.</p></div>`}
function bindCalc(){const p=$('#dcPage');if(!p)return;fitWords(p);
 $('#dcWx').onchange=e=>{DC.wx=e.target.value;DC.wxA=false;render()};$('#dcTr').onchange=e=>{DC.tr=e.target.value;DC.trA=false;render()};
 p.onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.dcedit!=null)return dcEdit(+d.dcedit);
  if(d.dcswap){DC.s.reverse();DC.best.reverse();render();return}
  if(d.dctog){DC[d.dctog]=!DC[d.dctog];render();return}
  if(d.dcbest){const[i,v]=d.dcbest.split(':');DC.best[+i]=v==='1';render()}}}
// The window for one side: which Pokémon, its item, ability, training, HP, status and stat changes.
function dcEdit(i){const x=DC.s[i],opt=(l,v)=>l.map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${esc(n)}</option>`).join('');
 modal(`<div class="sectionHead sheetHead"><h2>${dcName(x)}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="dcMine" role="group" aria-label="From your team">${team.slice(0,6).map((b,j)=>`<button type="button" data-dcmine="${j}" class="${x.src===j?'on':''}" aria-label="${esc(b.nick||spName(b))}" title="${esc(b.nick||spName(b))}">${sprite(b,false)}</button>`).join('')}</div>
 <button type="button" class="dcAny" id="dcAny">${icon('search')}<span>Any other Pokémon</span></button>
 <div class="form dcForm"><label>Held item<select data-dcf="it"><option value="none">None</option>${ITEM_GROUPS.map(([g,ks])=>`<optgroup label="${g}">${ks.map(k=>`<option value="${k}" ${k===x.b.it?'selected':''}>${itemIcon(k)}<span>${esc(itemName(x.b,k))}</span></option>`).join('')}</optgroup>`).join('')}</select></label>
 <label>Ability<select data-dcf="ab">${opt(SP[x.b.sp].abs.map(k=>[k,AB[k][0]]),x.b.ab)}</select></label>
 <label>Training<select data-dcf="train">${opt(DC_TRAIN,x.train)}</select></label><label>Condition<select data-dcf="st">${opt(DC_ST,x.st)}</select></label></div>
 <label class="dcHp"><span>HP left <b id="dcHpV">${x.hp}%</b></span><input type="range" id="dcHp" min="1" max="100" value="${x.hp}"></label>
 <div class="dcBoosts">${DC_BO.map(([k,n])=>`<div><span>${n}</span><div class="stepper"><button type="button" data-dcbo="${k}:-1" aria-label="Lower ${n}">−</button><b id="dcBo_${k}">${dcBo(x.bo[k])}</b><button type="button" data-dcbo="${k}:1" aria-label="Raise ${n}">+</button></div></div>`).join('')}</div>
 <div class="dcTogs"><button type="button" class="dcTog${x.tw?' on':''}" data-dcs="tw" aria-pressed="${x.tw}">Tailwind</button><button type="button" class="dcTog${x.scr?' on':''}" data-dcs="scr" aria-pressed="${x.scr}">Reflect and Light Screen</button></div>
 <button type="button" class="pri dcDone" id="dcDone">Done</button>`,()=>{const mc=$('#modalc');
  mc.querySelectorAll('[data-dcmine]').forEach(b=>b.onclick=()=>{const j=+b.dataset.dcmine;dcSet(i,team[j],j);render();dcEdit(i)});$('#dcAny').onclick=()=>dcFind(i);$('#dcDone').onclick=closeModal;
  mc.querySelectorAll('[data-dcf]').forEach(s=>s.onchange=()=>{const f=s.dataset.dcf,v=s.value;if(f!=='st')x.mod=true;if(f==='train')dcTrain(x,v);else if(f==='st')x.st=v;else{x.b[f]=v;if(f==='ab')dcAuto()}render()});
  $('#dcHp').oninput=e=>{x.hp=+e.target.value;$('#dcHpV').textContent=x.hp+'%'};$('#dcHp').onchange=()=>render();
  mc.querySelectorAll('[data-dcbo]').forEach(b=>b.onclick=()=>{const[k,n]=b.dataset.dcbo.split(':');x.bo[k]=clamp(x.bo[k]+ +n,-6,6);$('#dcBo_'+k).textContent=dcBo(x.bo[k]);render()});
  mc.querySelectorAll('[data-dcs]').forEach(b=>b.onclick=()=>{const k=b.dataset.dcs;x[k]=!x[k];b.classList.toggle('on',x[k]);b.setAttribute('aria-pressed',x[k]);render()})})}
const dcBo=v=>v>0?'+'+v:v<0?'−'+-v:'0';
// Search for any Pokémon: used by the calculator and the speed list. then(id) gets the one picked.
function findMon(title,then){const norm=v=>v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
 modal(`<div class="sectionHead sheetHead"><h2>${title}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <input type="search" id="fmq" placeholder="Name or National Dex number" aria-label="Search Pokémon" autocomplete="off"><div class="tcPickL" id="fmL"></div>`,()=>{
  const draw=()=>{const q=norm($('#fmq').value),l=dex.filter(s=>!q||(/^\d+$/.test(q)?s.dex===+q:norm(s.n).includes(q))).sort((a,b)=>q?norm(b.n).startsWith(q)-norm(a.n).startsWith(q):0).slice(0,40);
   $('#fmL').innerHTML=l.map(s=>`<button type="button" data-fm="${s.id}">${dxImg(s,96)}<span><b>${esc(s.n)}</b><span class="chips">${dxTypes(s).map(tchip).join('')}</span></span></button>`).join('')||'<p class="tgNone">No Pokémon match.</p>'};
  $('#fmq').oninput=draw;draw();searchFocus('#fmq');$('#fmL').onclick=e=>{const b=e.target.closest('[data-fm]');if(b)then(+b.dataset.fm)}})}
function dcFind(i){findMon('Pick a Pokémon',id=>{dcSet(i,build(id));render();dcEdit(i)})}
// Open the calculator with a Pokémon on one side: from the Pokédex (as the target) or the Team page (as the attacker).
function openCalc(b,i,src=-1){dcInit();dcSet(i,b,src);openMode('calc')}
// Your own Pokémon follow the team: a change made on the Team page shows here, unless its item, ability or training was changed here.
function dcFollow(){DC.s.forEach(x=>{if(!x||x.src<0||x.mod)return;const b=team[x.src];if(!b)return;if(b.sp!==x.b.sp){x.src=-1;return}x.b=tcCopy(b);x.base={ev:[...b.ev],nat:[...b.nat]}})}
