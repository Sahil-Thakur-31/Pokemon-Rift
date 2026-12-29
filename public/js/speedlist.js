// Pokémon Rift: the speed list (More and the Team page). Who your Pokémon outrun, who is just ahead, and the Speed EVs it takes to catch them.
// i: the team member. foe: how the others are trained. tw, up: Tailwind and one Speed boost for yours. hi, lo: speeds shown above and below. aim: the Pokémon to outrun.
const SPD={i:0,foe:'max',tw:false,up:false,off:null,hi:5,lo:5,aim:null,open:new Set()};
const SPD_FOE=[['max','Full Speed training'],['scarf','Full Speed and Choice Scarf'],['ev','Speed EVs, neutral nature'],['none','No Speed training']];
const spdOff=()=>SPD.off??tcHide();
// The Speed another Pokémon reaches with that training.
function spdFoe(s,how=SPD.foe){const v=calcStats({sp:s.id,bs:s.bs,iv:[31,31,31,31,31,31],ev:[0,0,0,0,0,how==='none'?0:252],nat:how==='max'||how==='scarf'?[5,1]:[1,1]},cfg.lvl)[5];return how==='scarf'?hr(v*1.5):v}
// Your Pokémon's Speed in battle, with its item, ability and the switches on the page. ev, nat: try other training.
function spdMine(b,o={}){const x={...b,ev:o.ev!=null?b.ev.map((v,k)=>k===5?o.ev:v):b.ev,nat:o.nat||b.nat};if(cfg.std)x.bs=SP[b.sp].bs;const m={st:calcStats(x,cfg.lvl)};
 let k=1;if(b.it==='scarf'&&b.ab!=='pk_klutz')k*=1.5;if(SPD.tw)k*=2;return hr(Math.floor(m.st[5]*(SPD.up?1.5:1))*k)}
// The fewest Speed EVs that outrun this speed, or null. free: how many EVs the build has left for it.
function spdNeed(b,goal){const free=510-b.ev.reduce((a,v,k)=>a+(k===5?0:v),0),find=nat=>{for(let ev=0;ev<=252;ev+=4)if(spdMine(b,{ev,nat})>goal)return ev;return null},low=b.nat[1]===5||b.nat[0]===b.nat[1]?dcPhys(b)?3:1:b.nat[1];
 return{free,now:b.ev[5],ev:find(b.nat),fast:b.nat[0]===5?null:find([5,low]),nat:[5,low]}}
function spdTable(){const off=spdOff(),m=new Map();let all=0;for(const s of dex){if(!spAllowed(s,off))continue;all++;const v=spdFoe(s);if(!m.has(v))m.set(v,[]);m.get(v).push(s)}
 return{all,l:[...m].sort((a,b)=>b[0]-a[0])}}
function speedV(){SPD.i=clamp(SPD.i,0,team.length-1);const b=team[SPD.i],me=spdMine(b),T=spdTable(),n=f=>T.l.reduce((a,[v,l])=>a+(f(v)?l.length:0),0),slower=n(v=>v<me),same=n(v=>v===me),faster=n(v=>v>me),name=x=>esc(x.nick||spName(x));
 const up=T.l.filter(x=>x[0]>me),tie=T.l.filter(x=>x[0]===me),dn=T.l.filter(x=>x[0]<me),pct=T.all?Math.round(slower/T.all*100):0;
 const row=([v,l],c)=>{const seen=new Set(),u=l.filter(s=>!seen.has(s.dex)&&seen.add(s.dex)),all=SPD.open.has(v),max=6;
  return `<div class="spRow ${c}"><b>${v}</b><div>${(all?u:u.slice(0,max)).map(s=>`<button type="button" data-spaim="${s.id}" class="${SPD.aim===s.id?'on':''}" aria-label="${esc(s.n)}" title="${esc(s.n)}">${dxImg(s,44)}</button>`).join('')}${u.length>max&&!all?`<button type="button" class="spAll" data-spopen="${v}" aria-label="Show all ${u.length}">+${u.length-max}</button>`:''}</div></div>`};
 const A=SPD.aim!=null?SP[SPD.aim]:null,seg=(k,l,on)=>`<button type="button" class="dcTog${on?' on':''}" data-sptog="${k}" aria-pressed="${on}">${l}</button>`;
 return `<div class="tgPage spPage" id="spPage"><div class="tgHead"><div>${moreBack()}<h2>Speed list</h2></div></div><div class="tgMatch">
 <section class="card tgPick spTop"><div class="tcOut" role="group" aria-label="Your Pokémon">${team.slice(0,6).map((x,j)=>`<button type="button" data-spi="${j}" class="${j===SPD.i?'on':''}" aria-pressed="${j===SPD.i}" aria-label="${name(x)}" title="${name(x)}">${sprite(x,false)}</button>`).join('')}</div>
  <div class="tgStats spStats"><div class="tgStat i"><b>${me}</b><small>Speed</small></div><div class="tgStat r"><b>${pct}%</b><small>It outruns</small></div><div class="tgStat w"><b>${faster.toLocaleString('en')}</b><small>Faster</small></div><div class="tgStat"><b>${same}</b><small>Same</small></div></div>
  <div class="dcTogs">${seg('tw','Tailwind',SPD.tw)}${seg('up','+1 Speed',SPD.up)}${b.it==='scarf'?'<span class="spScarf">Choice Scarf counted</span>':''}</div>
  <div class="form dcForm"><label>The others have<select id="spFoe">${SPD_FOE.map(([k,l])=>`<option value="${k}" ${k===SPD.foe?'selected':''}>${l}</option>`).join('')}</select></label></div>
  <button type="button" class="tgWhich" data-spwhich="1">${icon('ball')}<span>Compared with <b>${T.all.toLocaleString('en')}</b> Pokémon</span>${icon('arrow')}</button></section>
 <div class="tgRes">${spdAimV(b,A,me)}
 <section class="card tgCard"><h3 class="tgH">${icon('list')}<span>Around ${name(b)}</span><small>Tap one to outrun it</small></h3><div class="spList">
  ${up.length>SPD.hi?`<button type="button" class="dxMore" data-spmore="hi">Show faster ones</button>`:''}${up.slice(-SPD.hi).map(r=>row(r,'up')).join('')}
  <div class="spRow me"><b>${me}</b><div><span class="spMe">${sprite(b,false)}</span><strong>${name(b)}</strong></div></div>${tie.map(r=>row(r,'tie')).join('')}
  ${dn.slice(0,SPD.lo).map(r=>row(r,'dn')).join('')}${dn.length>SPD.lo?`<button type="button" class="dxMore" data-spmore="lo">Show slower ones</button>`:''}</div></section>
 <p class="tgNote">Level ${cfg.lvl}, from your rules. Abilities such as Swift Swim aren’t counted. Under Trick Room and in a Slow Rift the slower one goes first.</p></div></div></div>`}
// What it takes to outrun the Pokémon that was tapped.
function spdAimV(b,s,me){if(!s)return `<section class="card spAim"><button type="button" class="dcAny" data-spfind="1">${icon('search')}<span>Pick a Pokémon to outrun</span></button></section>`;
 const v=spdFoe(s),N=spdNeed(b,v),nm=esc(b.nick||spName(b)),ok=me>v,nat=Object.keys(NATURES).find(k=>NATURES[k][0]===N.nat[0]&&NATURES[k][1]===N.nat[1]);
 let t,btn='';const over=n=>`That is ${n-N.free} more EVs than this build has left, so take some from another stat.`;
 if(ok&&N.ev!=null&&N.ev<N.now){t=`${nm} outruns it, ${me} to ${v}. ${N.ev} Speed EVs are enough, which frees ${N.now-N.ev} for other stats.`;btn=[N.ev,'',`Use ${N.ev} Speed EVs`]}
 else if(ok)t=`${nm} outruns it, ${me} to ${v}.`;
 else if(N.ev!=null){t=`${me===v?'They tie':`It is faster, ${v} to ${me}`}. ${nm} needs ${N.ev} Speed EVs to go first${N.now?` (it has ${N.now})`:''}. ${N.ev>N.free?over(N.ev):''}`;if(N.ev<=N.free)btn=[N.ev,'',`Use ${N.ev} Speed EVs`]}
 else if(N.fast!=null){t=`It is faster, ${v} to ${me}. ${nm} can go first with a ${nat} nature and ${N.fast} Speed EVs. ${N.fast>N.free?over(N.fast):''}`;if(N.fast<=N.free)btn=[N.fast,nat,`Use ${nat} and ${N.fast} EVs`]}
 else t=`It is faster, ${v} to ${me}, and training alone can’t change that. ${b.it==='scarf'?'Tailwind':'A Choice Scarf, Tailwind'}, a Speed boost or a priority move can.`;
 return `<section class="card spAim ${ok?'ok':''}"><span class="spAimI">${dxImg(s,72)}</span><div><b>${esc(s.n)}</b><p>${t}</p></div><div class="spBtns">${btn?`<button type="button" class="pri" data-spuse="${btn[0]}:${btn[1]}">${btn[2]}</button>`:''}<button type="button" data-spcalc="${s.id}">Damage</button><button type="button" data-spfind="1">Another</button></div></section>`}
function bindSpeed(){const p=$('#spPage');if(!p)return;const f=$('#spFoe');f.onchange=()=>{SPD.foe=f.value;SPD.open.clear();render()};
 p.onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.spi!=null){SPD.i=+d.spi;SPD.hi=SPD.lo=5;SPD.open.clear();render()}
  else if(d.sptog){SPD[d.sptog]=!SPD[d.sptog];render()}
  else if(d.spopen){SPD.open.add(+d.spopen);render()}
  else if(d.spmore){SPD[d.spmore]+=10;render()}
  else if(d.spaim){SPD.aim=SPD.aim===+d.spaim?null:+d.spaim;render();$('.spAim')?.scrollIntoView?.({block:'nearest'})}
  else if(d.spfind)findMon('Pokémon to outrun',id=>{SPD.aim=id;closeModal();render()});
  else if(d.spcalc)openCalcPair(SPD.i,+d.spcalc);
  else if(d.spwhich)groupsModal('Compared with',spdOff,off=>{SPD.off=off;render()});
  else if(d.spuse){if(teamBusy())return;const[ev,nat]=d.spuse.split(':');rememberTeam();const b=team[SPD.i];b.ev[5]=+ev;if(nat)b.nat=[...NATURES[nat]];commitTeam();dxToast(`${b.nick||spName(b)} now has ${ev} Speed EVs. You can undo it on the Team page.`)}}}
// The damage calculator with your Pokémon against another one.
function openCalcPair(i,id){dcInit();dcSet(0,team[i],i);dcSet(1,build(id));openMode('calc')}
