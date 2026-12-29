// ---------- More page: the type dictionary ----------
// Everything about the 18 types and any pair of them: what hurts it and what it hurts, its special rules in this game,
// what powers its moves up, which Pokémon have it, the full chart, every type pair to search and sort, and a coverage
// checker for move types. The numbers come from the battle engine's own effOf, plus the abilities, item, weather,
// terrain, battle effects and special moves switched on under Adjust, so they match what happens in battle.
const TG_ALL=TY.map((_,i)=>i);
// [key, name, what it does]. Filter, Solid Rock and Prism Armor do the same thing, so they share one choice.
const TG_AB=[['','None'],['levitate','Levitate','Ground moves miss'],['flashfire','Flash Fire','Takes in Fire moves'],['wellbakedbody','Well-Baked Body','Takes in Fire moves'],
 ['waterabsorb','Water Absorb','Takes in Water moves'],['stormdrain','Storm Drain','Takes in Water moves'],['dryskin','Dry Skin','Takes in Water moves; Fire ×1.25'],
 ['voltabsorb','Volt Absorb','Takes in Electric moves'],['lightningrod','Lightning Rod','Takes in Electric moves'],['motordrive','Motor Drive','Takes in Electric moves'],
 ['sapsipper','Sap Sipper','Takes in Grass moves'],['eartheater','Earth Eater','Takes in Ground moves'],['thickfat','Thick Fat','Fire and Ice ×½'],['heatproof','Heatproof','Fire ×½'],
 ['waterbubble','Water Bubble','Fire ×½'],['purifyingsalt','Purifying Salt','Ghost ×½'],['fluffy','Fluffy','Fire ×2 (contact moves ×½)'],
 ['filter','Filter · Solid Rock · Prism Armor','Super-effective hits ×¾'],['wonderguard','Wonder Guard','Only super-effective moves hit']];
const TG_ATK=[['','None'],['scrappy','Scrappy · Mind’s Eye','Normal and Fighting moves hit Ghost'],['tintedlens','Tinted Lens','Resisted hits deal ×2']];
const TG_WX=[['','None'],['sun','Sun','Fire ×1.5, Water ×½'],['rain','Rain','Water ×1.5, Fire ×½'],['wind','Strong winds','Flying loses its weaknesses']];
const TG_TR=[['','None'],['electric','Electric','Electric moves ×1.3'],['grassy','Grassy','Grass moves ×1.3'],['psychic','Psychic','Psychic moves ×1.3'],['misty','Misty','Dragon ×½ on targets on the ground']];
const TG_FX=[['grav','Gravity','Ground hits Pokémon in the air'],['fore','Foresight','Normal and Fighting hit Ghost'],['miracle','Miracle Eye','Psychic hits Dark'],['tar','Tar Shot','Fire ×2 more']];
const TG_MV=[['fd','Freeze-Dry','Ice move, ×2 on Water'],['fp','Flying Press','Fighting and Flying at once'],['ta','Thousand Arrows','Ground move that hits the air']];
const TG_O0=()=>({ab:'',atk:'',wx:'',terr:'',balloon:false,grav:false,fore:false,miracle:false,tar:false,fd:false,fp:false,ta:false});
const TG_PF0=()=>({inc:[],res:[],imm:[],noWeak:[],weak:[]});
const TG={tab:'match',pick:[],o:TG_O0(),c2:-1,hi:[-1,-1],only:'',pr:{sort:'score',show:'used',f:TG_PF0(),limit:60},
 hide:null,cov:{t:[],tgt:'pairs',abil:false,limit:24},mt:{c:'',s:'power',q:''}};
// The rules each type has in this game beyond the chart.
const TG_FACT={0:['Ghost types are immune to Normal moves unless the attacker has Scrappy or Mind’s Eye, or used Foresight.','Normalize turns every move Normal; Pixilate and its kind turn Normal moves into their type.'],
 1:['Can’t be burned.','Fire moves ×1.5 in sun and ×½ in rain.','Not hurt by the sea of fire from Fire and Grass Pledge.'],
 2:['Water moves ×1.5 in rain and ×½ in sun.','Salt Cure takes ¼ of its HP each turn instead of ⅛.'],
 3:['Can’t be paralyzed.','Electric moves ×1.3 on Electric Terrain when the user is on the ground.'],
 4:['Powder and spore moves and Leech Seed don’t affect it.','Grass moves ×1.3 on Grassy Terrain when the user is on the ground.'],
 5:['Can’t be frozen.','Defense ×1.5 in snow.','Freeze-Dry is an Ice move that is super effective on Water.'],
 6:['Fighting moves hit Ghost types with Scrappy, Mind’s Eye or Foresight.','Flying Press is Fighting and Flying at once.'],
 7:['Can’t be poisoned, unless the attacker has Corrosion.','Takes away Toxic Spikes when it comes in on the ground.','Black Sludge heals it; it hurts other types.'],
 8:['Not hurt by sandstorm.','Ground moves miss Pokémon in the air (Flying type, Levitate, Air Balloon, Magnet Rise), unless Gravity, Smack Down or Thousand Arrows.','Grassy Terrain halves Earthquake, Bulldoze and Magnitude on targets on the ground.'],
 9:['In the air: Ground moves, Spikes, Toxic Spikes and terrain don’t affect it.','Strong winds take away its weaknesses.'],
 10:['Psychic moves ×1.3 on Psychic Terrain when the user is on the ground.','Dark types are immune, unless hit by Miracle Eye.'],
 11:[],
 12:['Special Defense ×1.5 in sandstorm.','Not hurt by sandstorm.','Stealth Rock hurts by how well Rock hits the Pokémon coming in.'],
 13:['Can’t be trapped or kept from switching out.','Normal and Fighting moves miss it, unless the attacker has Scrappy or Mind’s Eye, or used Foresight.'],
 14:['Misty Terrain halves Dragon moves on targets on the ground.'],
 15:['Status moves from a Pokémon with Prankster don’t affect it.','Psychic moves miss it, unless it was hit by Miracle Eye.'],
 16:['Can’t be poisoned, unless the attacker has Corrosion.','Not hurt by sandstorm.','Magnet Pull keeps it from switching out.','Salt Cure takes ¼ of its HP each turn instead of ⅛.'],
 17:['Dragon moves don’t affect it.']};
const tgAbName=k=>k==='filter'?'Filter · Solid Rock · Prism Armor':AB['pk_'+k]?.[0]||(TG_AB.find(x=>x[0]===k)||[,k])[1];
// A Pokémon's ability as one of the choices above ('' when it does not change type matchups).
const tgAbKey=a=>{a=String(a||'').replace(/^pk_/,'');if(a==='solidrock'||a==='prismarmor')return 'filter';return a&&TG_AB.some(x=>x[0]===a)?a:''};
const tgKey=ty=>ty.slice().sort((a,b)=>a-b).join('-');
const tgShort=t=>TY[t].slice(0,3);
const tgName=ty=>ty.map(t=>TY[t]).join(' / ');
// How much damage a move of type `at` does to a Pokémon of types `def`, as a multiplier.
function tgMult(at,def,o=TG.o,da=o.ab){if(at<0)return 1;
 const k=at===5&&o.fd?'freezedry':at===6&&o.fp?'flyingpress':at===8&&o.ta?'thousandarrows':'';
 const S={n:0,weather:{k:o.wx||null},terrain:{k:o.terr||null},grav:!!o.grav,magic:false};
 const d={ty:def,v:{fore:!!o.fore,miracle:!!o.miracle,tar:!!o.tar},ability:da,it:o.balloon?'balloon':'none'};
 const e=effOf(S,{ability:o.atk==='scrappy'?'scrappy':''},d,{key:k},at,da);
 if(e===0||da==='wonderguard'&&e<=1||absorbType[da]===at)return 0;
 let m=e;
 if(o.atk==='tintedlens'&&e<1)m*=2;
 if(da==='filter'&&e>1)m*=.75;
 if(da==='dryskin'&&at===1)m*=1.25;
 if(da==='thickfat'&&(at===1||at===5)||(da==='heatproof'||da==='waterbubble')&&at===1||da==='purifyingsalt'&&at===13)m*=.5;
 if(da==='fluffy'&&at===1)m*=2;
 if(o.wx==='sun'){if(at===1)m*=1.5;else if(at===2)m*=.5}else if(o.wx==='rain'){if(at===2)m*=1.5;else if(at===1)m*=.5}
 if(o.terr&&{electric:3,grassy:4,psychic:10}[o.terr]===at)m*=5325/4096;
 if(o.terr==='misty'&&at===14&&!airborne(d,S,da))m*=.5;
 return Math.round(m*1e4)/1e4}
const TG_FR={.5:'½',.25:'¼',.75:'¾',.125:'⅛',.0625:'1/16',.375:'⅜'};
const tgX=m=>m===0?'0':TG_FR[m]||String(Math.round(m*100)/100);
const tgCls=m=>m===0?'ti':m>1.001?'tw':m<.999?'tr':'tn';
const tgWord=m=>m===0?'No effect':m>=3.99?'Extremely weak':m>1.001?'Weak':m<.999?(m<=.26?'Strongly resists':'Resists'):'Normal';
const tgHitWord=m=>m===0?'No effect':m>=3.99?'Extremely effective':m>1.001?'Super effective':m<.999?'Not very effective':'Normal';
// Groups of types by multiplier, highest first.
function tgGroups(list){const g=new Map();for(const[t,m]of list){if(!g.has(m))g.set(m,[]);g.get(m).push(t)}return [...g].sort((a,b)=>b[0]-a[0])}
const tgDefList=(P,o)=>TG_ALL.map(a=>[a,tgMult(a,P,o)]);
// Which Pokémon the lists, counts and coverage use. Until changed here it follows the battle rules (Allowed Pokémon).
const tgHide=()=>TG.hide??cfg.ban??[];
let TG_BY=null;
function tgMons(ty){if(!TG_BY){TG_BY=new Map();for(const s of dex){const k=tgKey(dxTypes(s));if(!TG_BY.has(k))TG_BY.set(k,[]);TG_BY.get(k).push(s)}
 for(const l of TG_BY.values())l.sort((a,b)=>dxTotal(b)-dxTotal(a)||a.dex-b.dex)}const off=tgHide(),l=TG_BY.get(tgKey(ty))||[];return off.length?l.filter(s=>spAllowed(s,off)):l}
const tgAny=t=>dex.filter(s=>s.ty.includes(t)&&spAllowed(s,tgHide()));
const tgTypeBtn=(t,on,attr)=>`<button type="button" class="tgT${on?' on':''}" ${attr}="${t}" data-info="y:${t}" style="--type:${TC[t]}" aria-pressed="${!!on}">${TY[t]}</button>`;
const tgChips=ts=>ts.map(t=>tchip(t)).join('');
const tgOpt=(arr,k)=>arr.find(x=>x[0]===k);

// ----- page -----
function typesV(){if(!TG.pick.length){const s=SP[team[0]?.sp];TG.pick=s?dxTypes(s).slice(0,2):[1];if(!TG.pick.length)TG.pick=[1]}
 const T=[['match','Matchups'],['chart','Chart'],['pairs','Pairs'],['cover','Coverage'],['quiz','Quiz']];
 return `<div class="tgPage" id="tgPage">
 <div class="tgHead"><div>${moreBack()}<h2>Type dictionary</h2></div><button type="button" class="tgAdjBtn" id="tgAdj" aria-haspopup="dialog">${tgAdjInner()}</button></div>
 <div class="bdTabs tgTabs" role="tablist" aria-label="Type dictionary">${T.map(([k,l])=>`<button type="button" role="tab" data-tgtab="${k}" aria-selected="${TG.tab===k}">${l}</button>`).join('')}</div>
 <div id="tgOn">${tgOnHTML()}</div>
 <div id="tgBody" class="tgBody" data-tab="${TG.tab}">${tgBodyHTML()}</div></div>`}
function tgAdjInner(){const n=tgOnList().length;return `${icon('rules')}<span>Adjust</span>${n?`<b class="fTabN">${n}</b>`:''}`}
function tgOnList(){const o=TG.o,L=[];if(o.ab)L.push(['ab',tgAbName(o.ab)]);if(o.balloon)L.push(['balloon','Air Balloon']);if(o.atk)L.push(['atk',tgOpt(TG_ATK,o.atk)[1]]);
 for(const[k,l]of TG_MV)if(o[k])L.push([k,l]);if(o.wx)L.push(['wx',tgOpt(TG_WX,o.wx)[1]]);if(o.terr)L.push(['terr',tgOpt(TG_TR,o.terr)[1]+' Terrain']);
 for(const[k,l]of TG_FX)if(o[k])L.push([k,l]);for(const k of tgHide())L.push(['h:'+k,'No '+groupName(k)]);return L}
function tgOnHTML(){const L=tgOnList();if(!L.length)return '';
 return `<div class="tgOn"><span class="tgOnLbl">${icon('rules')}Counting</span>${L.map(([k,l])=>`<button type="button" class="tgOnChip" data-tgoff="${k}" aria-label="Stop counting ${esc(l)}">${esc(l)}<span aria-hidden="true">×</span></button>`).join('')}<button type="button" class="tgOnReset" data-tgoff="*">Reset</button></div>`}
function tgBodyHTML(){return TG.tab==='chart'?tgChartHTML():TG.tab==='pairs'?tgPairsHTML():TG.tab==='cover'?tgCoverHTML():TG.tab==='quiz'?quizHTML():tgMatchHTML()}
function tgRefresh(){const b=$('#tgBody');if(!b)return;b.dataset.tab=TG.tab;b.innerHTML=tgBodyHTML();const on=$('#tgOn');if(on)on.innerHTML=tgOnHTML();const a=$('#tgAdj');if(a)a.innerHTML=tgAdjInner();
 document.querySelectorAll('[data-tgtab]').forEach(x=>x.setAttribute('aria-selected',x.dataset.tgtab===TG.tab));if(TG.tab==='chart')tgChartHi();if(typeof fitWords==='function')fitWords(b)}
const tgTop=()=>{const p=$('#tgPage');if(p&&p.getBoundingClientRect().top<0)window.scrollTo(0,window.scrollY+p.getBoundingClientRect().top-8)};

// ----- team shortcuts -----
const tgTeamRow=attr=>team.length?`<div class="tgTeam"><span>From your team</span><div class="tgTeamL">${team.map((b,i)=>`<button type="button" ${attr}="${i}" aria-label="Use ${esc(spName(b))}" title="${esc(spName(b))}">${sprite(b,true,false,true)}</button>`).join('')}</div></div>`:'';
// The types its damaging moves really have (Pixilate and its kind, Normalize), and the special moves it knows.
function tgMoveTypes(b){const ab=String(b.ab||'').replace(/^pk_/,''),out=[],keys=new Set();
 for(const id of b.mv||[]){const m=MV[id];if(!m||m.c==='X')continue;keys.add(m.key);let t=m.t;if(ab==='normalize'&&!FIXED_TYPE.has(m.key))t=0;else if(t===0&&ATE[ab]!=null&&!FIXED_TYPE.has(m.key))t=ATE[ab];if(t>=0&&!out.includes(t))out.push(t)}
 return {types:out.slice(0,4),keys,ab}}

// ----- Matchups -----
function tgMatchHTML(){const P=TG.pick;
 const slot=i=>{const t=P[i];return t!=null?`<button type="button" class="tgSlot on" data-tgslot="${i}" style="--type:${TC[t]}" aria-label="Remove ${TY[t]}"><b class="fitW">${TY[t]}</b><span class="tgSlotX" aria-hidden="true">×</span></button>`:`<span class="tgSlot">${i?'Second type':'Pick a type'}</span>`};
 const pick=`<section class="card tgPick"><div class="tgSlots">${slot(0)}<span class="tgAmp" aria-hidden="true">+</span>${slot(1)}
  <div class="tgSlotTools"><button type="button" class="tIco quiet" id="tgSwap" aria-label="Swap the two types" title="Swap" ${P.length<2?'disabled':''}>${icon('swap')}</button><button type="button" class="tIco quiet" id="tgClear" aria-label="Clear" title="Clear" ${P.length?'':'disabled'}>${icon('close')}</button></div></div>
  <div class="tgTypes">${TG_ALL.map(t=>tgTypeBtn(t,P.includes(t),'data-tgt')).join('')}</div>${tgTeamRow('data-tgteam')}</section>`;
 if(!P.length)return `<div class="tgMatch">${pick}<div class="tgRes"><section class="card tgEmpty">Pick one or two types to see everything about them.</section></div></div>`;
 const D=tgDefList(P),G=tgGroups(D),weak=D.filter(x=>x[1]>1.001),x4=D.filter(x=>x[1]>=3.99).length,res=D.filter(x=>x[1]>0&&x[1]<.999).length,imm=D.filter(x=>x[1]===0).length;
 const sr=eff(12,P)*12.5,mons=tgMons(P);
 const cell=(v,l,cls='')=>`<div class="tgStat ${cls}"><b>${v}</b><small>${l}</small></div>`;
 const sum=`<section class="card tgSum" style="--t1:${TC[P[0]]};--t2:${TC[P[1]??P[0]]}"><div class="tgSumTop"><div class="tgSumT">${tgChips(P)}</div><button type="button" class="tgDexBtn" data-tgdex="${P.join(',')}" data-tgexact="1">${icon('ball')}${mons.length} Pokémon</button></div>
  <div class="tgStats">${cell(weak.length,x4?`Weak · ${x4} ×4`:'Weak','w')}${cell(res,'Resist','r')}${cell(imm,'Immune','i')}${cell(Math.round(sr*10)/10+'%','Stealth Rock','s')}</div></section>`;
 const def=`<section class="card tgCard"><h3 class="tgH">${icon('shield')}Taking hits</h3><div class="tgRows">${G.map(([m,ts])=>`<div class="tgRow ${tgCls(m)}${m>=3.99?' x4':''}"><span class="tgMul">×${tgX(m)}</span><span class="tgWord">${tgWord(m)}</span><div class="tgChipL">${ts.map(t=>`<button type="button" class="tgChipB" data-tgt1="${t}" style="--type:${TC[t]}">${TY[t]}</button>`).join('')}</div></div>`).join('')}</div></section>`;
 const atk=`<section class="card tgCard"><h3 class="tgH">${icon('swords')}Dealing hits <small>with ${P.length>1?'each of its types':'moves of its type'}</small></h3>${P.map(t=>tgAtkBlock(t)).join('')}${P.length>1?tgBothBlock(P):''}</section>`;
 const pk=tgMonsCard(P,mons);
 return `<div class="tgMatch">${pick}<div class="tgRes tgRes2">${sum}${def}${atk}${pk}${P.map(t=>tgAboutCard(t,P.length===1)).join('')}</div></div>`}
function tgAtkBlock(t){const L=TG_ALL.map(d=>[d,tgMult(t,[d],TG.o,'')]),G=tgGroups(L.filter(x=>Math.abs(x[1]-1)>.001)),n=L.filter(x=>Math.abs(x[1]-1)<=.001).length;
 return `<div class="tgAtk"><div class="tgAtkH">${tchip(t)}<span>moves</span></div>${G.length?`<div class="tgRows">${G.map(([m,ts])=>`<div class="tgRow ${m>1?'tse':m===0?'ti':'tr'}"><span class="tgMul">×${tgX(m)}</span><span class="tgWord">${tgHitWord(m)}</span><div class="tgChipL">${ts.map(d=>`<button type="button" class="tgChipB" data-tgt1="${d}" style="--type:${TC[d]}">${TY[d]}</button>`).join('')}</div></div>`).join('')}</div>`:''}<p class="tgNeu">Normal damage on ${n} type${n===1?'':'s'}.</p></div>`}
// With two types to attack with: what the better of the two does to each type.
function tgBothBlock(P){const best=TG_ALL.map(d=>[d,Math.max(...P.map(t=>tgMult(t,[d],TG.o,'')))]),se=best.filter(x=>x[1]>1.001).length,wall=best.filter(x=>x[1]<.999);
 return `<div class="tgBoth"><b>Using both</b><span>Super effective on <b>${se}</b> of 18 types.</span>${wall.length?`<span>Both resisted by ${wall.map(([d])=>`<button type="button" class="tgChipB" data-tgt1="${d}" style="--type:${TC[d]}">${TY[d]}</button>`).join('')}</span>`:'<span>No type resists both.</span>'}</div>`}
function tgMonsCard(P,mons){const any=P.length===1?tgAny(P[0]).length:0;
 const list=mons.slice(0,12).map(s=>`<button type="button" class="tgMon" data-tgmon="${s.id}" style="--type:${TC[s.ty[0]]}">${dxImg(s,96)}<b>${esc(dxBase(s))}</b>${dxForm(s)?`<small>${esc(dxForm(s))}</small>`:''}</button>`).join('');
 return `<section class="card tgCard tgWide"><h3 class="tgH">${icon('ball')}${P.length>1?esc(tgName(P))+' Pokémon':'Only '+TY[P[0]]}<small>${mons.length}</small></h3>
 ${mons.length?`<div class="tgMons">${list}</div>`:`<p class="tgNone">No Pokémon has exactly ${P.length>1?'these two types':'this one type'}.</p>`}
 <div class="tgMonsFoot">${mons.length>12?`<button type="button" data-tgdex="${P.join(',')}" data-tgexact="1">${icon('list')}All ${mons.length} in the Pokédex</button>`:''}${P.length===1?`<button type="button" data-tgdex="${P[0]}">${icon('ball')}Every ${TY[P[0]]} Pokémon (${any})</button>`:''}</div></section>`}
// What powers a type's moves up: its held item and abilities (from the engine's own tables).
function tgPower(t){const L=[],ab=k=>esc(AB['pk_'+k]?.[0]||k);
 const it=Object.keys(TYPE_ITEM).find(k=>TYPE_ITEM[k]===t);if(it)L.push(`${itemIcon(it)}<span><b>${esc(itemName({it}))}</b> held: ×1.2</span>`);
 for(const[a,ty]of Object.entries(lowHP))if(ty===t)L.push(`<span><b>${ab(a)}</b>: ×1.5 at ⅓ HP or less</span>`);
 const more={1:[['flashfire','×1.5 after it takes in a Fire move']],2:[['waterbubble','×2']],3:[['transistor','×1.3']],14:[['dragonsmaw','×1.5']],16:[['steelyspirit','×1.5 for it and its allies']]}[t]||[];
 for(const[a,x]of more)L.push(`<span><b>${ab(a)}</b>: ${x}</span>`);
 if([8,12,16].includes(t))L.push(`<span><b>${ab('sandforce')}</b>: ×1.3 in sandstorm</span>`);
 for(const[a,ty]of Object.entries(ATE))if(ty===t)L.push(`<span><b>${ab(a)}</b>: Normal moves become ${TY[t]}, ×1.2</span>`);
 return L}
function tgAboutCard(t,wide){const mv=MV.filter(m=>m.t===t),P=mv.filter(m=>m.c==='P').length,Sp=mv.filter(m=>m.c==='S').length,X=mv.length-P-Sp;
 const top=mv.filter(m=>m.c!=='X'&&m.p>1).sort((a,b)=>b.p-a.p||a.n.localeCompare(b.n)).slice(0,3),facts=TG_FACT[t]||[],pw=tgPower(t),all=tgAny(t).length,pure=tgMons([t]).length;
 return `<section class="card tgCard tgAbout${wide?' tgWide':''}" style="--type:${TC[t]}"><h3 class="tgH">${tchip(t)}<span>About ${TY[t]}</span></h3>
 <div class="tgFacts"><div class="tgFact"><small>Pokémon</small><b>${all}</b><span>${pure} only ${TY[t]}</span></div><div class="tgFact"><small>Moves</small><b>${mv.length}</b><span>${P} physical · ${Sp} special · ${X} status</span></div></div>
 ${facts.length?`<h4>Special rules</h4><ul class="tgList">${facts.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>`:''}
 ${pw.length?`<h4>Powered up by</h4><ul class="tgList tgPow">${pw.map(x=>`<li>${x}</li>`).join('')}</ul>`:''}
 ${top.length?`<h4>Strongest moves</h4><div class="tgTopMv">${top.map(m=>`<span>${catIcon(m.c)}<b>${esc(m.n)}</b><em>${m.p}</em></span>`).join('')}</div>`:''}
 <button type="button" class="tgAllMv" data-tgmoves="${t}">${icon('list')}All ${mv.length} ${TY[t]} moves</button></section>`}
// Every move of one type: search, class and order.
function tgMovesWindow(t){const M=TG.mt;M.q='';
 const fill=()=>{const q=dxNorm(M.q),l=MV.filter(m=>m.t===t&&(!M.c||m.c===M.c)&&(!q||dxNorm(m.n).includes(q)));const k=M.s;
  l.sort((a,b)=>(k==='power'?(b.p||0)-(a.p||0):k==='acc'?(b.a===true||!b.a?101:b.a)-(a.a===true||!a.a?101:a.a):k==='pp'?b.pp-a.pp:k==='pr'?b.pr-a.pr:0)||a.n.localeCompare(b.n));
  const none=new Set();$('#tgMvBody').innerHTML=l.length?`<ul class="dxMvList">${l.map(m=>dxMvRow(m,none)).join('')}</ul>`:'<p class="dxNoMoves">No moves match.</p>';$('#tgMvCount').textContent=`${l.length} move${l.length===1?'':'s'}`};
 modal(`<div class="dxMvModal"><div class="sectionHead sheetHead"><h2>${TY[t]} moves</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="dxMvTools"><label class="dxQ">${icon('search')}<input type="search" id="tgmq" placeholder="Move name" autocomplete="off" aria-label="Search moves"></label>
  <div class="dxSeg" role="group" aria-label="Which moves">${[['','All'],['P','Physical'],['S','Special'],['X','Status']].map(([k,n])=>`<button type="button" data-tmc="${k}" class="${M.c===k?'on':''}" aria-pressed="${M.c===k}">${n}</button>`).join('')}</div>
  <div class="dxSeg" role="group" aria-label="Sort moves">${[['power','Power'],['acc','Acc.'],['pp','PP'],['pr','Priority'],['name','A–Z']].map(([k,n])=>`<button type="button" data-tms="${k}" class="${M.s===k?'on':''}" aria-pressed="${M.s===k}">${n}</button>`).join('')}</div></div>
 <p class="dxMvCount" id="tgMvCount" aria-live="polite"></p><div id="tgMvBody"></div></div>`,()=>{const c=$('#modalc');
  c.querySelectorAll('[data-tmc],[data-tms]').forEach(b=>b.onclick=()=>{const k=b.dataset.tmc!=null?'tmc':'tms';if(k==='tmc')M.c=b.dataset.tmc;else M.s=b.dataset.tms;
   c.querySelectorAll(`[data-${k}]`).forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});fill()});
  const q=$('#tgmq');q.oninput=()=>{M.q=q.value;fill()};fill()})}

// ----- Chart -----
function tgChartHTML(){const two=TG.c2,only=TG.only;
 const head=TG_ALL.map(d=>`<button type="button" class="tgCH" data-tcc="${d}" style="--type:${TC[d]}" aria-label="Defending ${TY[d]}${two>=0&&two!==d?' / '+TY[two]:''}">${tgShort(d)}</button>`).join('');
 let rows='';for(const a of TG_ALL){rows+=`<button type="button" class="tgRH" data-tcr="${a}" style="--type:${TC[a]}" aria-label="Attacking ${TY[a]}">${TY[a]}</button>`;
  for(const d of TG_ALL){const m=tgMult(a,two>=0&&two!==d?[d,two]:[d]),c=tgCls(m);rows+=`<span class="tgC ${c}${m>=3.99?' x4':m>0&&m<=.26?' x14':''}${only&&only!==c?' dim':''}" data-tc="${a},${d}">${Math.abs(m-1)<.001?'':tgX(m)}</span>`}}
 const sel=(k,l)=>`<button type="button" data-tgonly="${k}" class="${only===k?'on':''}" aria-pressed="${only===k}">${l}</button>`;
 return `<section class="card tgChartCard">
 <div class="tgChartBar"><div class="dxSeg tgOnly" role="group" aria-label="Highlight">${sel('','All')}${sel('tw','Super')}${sel('tr','Not very')}${sel('ti','No effect')}</div></div>
 <div class="tgSecond"><span>Defender’s 2nd type</span><div class="tgSecondL"><button type="button" class="tgT${two<0?' on':''} tgNoT" data-tgc2="-1" aria-pressed="${two<0}">None</button>${TG_ALL.map(t=>tgTypeBtn(t,two===t,'data-tgc2')).join('')}</div></div>
 <p class="tgRead" id="tgRead" aria-live="polite"></p>
 <div class="tgChartWrap"><div class="tgGrid" id="tgGrid"><span class="tgCorner"><small>Attack ↓</small><small>Defend →</small></span>${head}${rows}</div></div></section>`}
function tgChartHi(){const g=$('#tgGrid');if(!g)return;const[r,c]=TG.hi;
 g.querySelectorAll('[data-tc]').forEach(x=>{const i=x.dataset.tc.indexOf(','),a=+x.dataset.tc.slice(0,i),d=+x.dataset.tc.slice(i+1);x.classList.toggle('hr',a===r);x.classList.toggle('hc',d===c);x.classList.toggle('hit',a===r&&d===c)});
 g.querySelectorAll('[data-tcr]').forEach(x=>x.classList.toggle('on',+x.dataset.tcr===r));g.querySelectorAll('[data-tcc]').forEach(x=>x.classList.toggle('on',+x.dataset.tcc===c));
 const rd=$('#tgRead');if(rd)rd.innerHTML=tgReadHTML()}
function tgReadHTML(){const[r,c]=TG.hi,two=TG.c2,def=d=>two>=0&&two!==d?[d,two]:[d];
 const open=ty=>`<button type="button" class="tgOpen" data-tgopen="${ty.join(',')}">${icon('arrow')}Open ${esc(tgName(ty))}</button>`;
 if(r>=0&&c>=0){const D=def(c),m=tgMult(r,D);return `<span class="tgReadMain">${tchip(r)}<span aria-hidden="true">→</span>${tgChips(D)}<b class="tgMulB ${tgCls(m)}">×${tgX(m)}</b><span>${tgHitWord(m)}</span></span>${open(D)}`}
 if(r>=0){const L=TG_ALL.map(d=>tgMult(r,def(d))),n=f=>L.filter(f).length;return `<span class="tgReadMain">${tchip(r)}<span>moves: super effective on <b>${n(m=>m>1.001)}</b>, not very effective on <b>${n(m=>m>0&&m<.999)}</b>, no effect on <b>${n(m=>m===0)}</b></span></span>`}
 if(c>=0){const D=def(c),L=tgDefList(D),n=f=>L.filter(x=>f(x[1])).length;return `<span class="tgReadMain">${tgChips(D)}<span>weak to <b>${n(m=>m>1.001)}</b>, resists <b>${n(m=>m>0&&m<.999)}</b>, immune to <b>${n(m=>m===0)}</b></span></span>${open(D)}`}
 return '<span class="tgReadHint">Tap a box, a row or a column.</span>'}

// ----- Type pairs -----
const TG_SORTS=[['score','Best defense'],['weak','Fewest weaknesses'],['res','Most resistances'],['imm','Most immunities'],['mons','Most Pokémon'],['type','Type order']];
function tgPairs(){const out=[];for(const a of TG_ALL)for(const b of TG_ALL){if(b<a)continue;const ty=a===b?[a]:[a,b],m=TG_ALL.map(t=>tgMult(t,ty));
 out.push({ty,m,weak:m.filter(x=>x>1.001).length,x4:m.filter(x=>x>=3.99).length,res:m.filter(x=>x>0&&x<.999).length,imm:m.filter(x=>x===0).length,
  score:m.reduce((s,x)=>s-Math.log2(Math.max(x,1/8)),0),mons:tgMons(ty)})}return out}
function tgPairList(){const R=TG.pr,f=R.f;let l=tgPairs();
 if(R.show==='used')l=l.filter(p=>p.mons.length);else if(R.show==='unused')l=l.filter(p=>!p.mons.length);
 l=l.filter(p=>f.inc.every(t=>p.ty.includes(t))&&f.res.every(t=>p.m[t]<.999)&&f.imm.every(t=>p.m[t]===0)&&f.noWeak.every(t=>p.m[t]<=1.001)&&f.weak.every(t=>p.m[t]>1.001));
 const k=R.sort,v=p=>k==='weak'?p.weak*10+p.x4-p.score/100:k==='res'?-(p.res+p.imm)-p.score/100:k==='imm'?-p.imm-p.score/100:k==='mons'?-p.mons.length:k==='type'?p.ty[0]*20+(p.ty[1]??-1):-p.score;
 return l.sort((a,b)=>v(a)-v(b)||a.ty[0]-b.ty[0]||(a.ty[1]??-1)-(b.ty[1]??-1))}
const tgPfCount=()=>{const f=TG.pr.f;return f.inc.length+f.res.length+f.imm.length+f.noWeak.length+f.weak.length};
const TG_PF=[['inc','Has the type'],['res','Resists or immune to'],['imm','Immune to'],['noWeak','Not weak to'],['weak','Weak to']];
function tgPairsHTML(){const R=TG.pr,l=tgPairList(),n=tgPfCount(),show=(k,t)=>`<button type="button" data-tgshow="${k}" class="${R.show===k?'on':''}" aria-pressed="${R.show===k}">${t}</button>`;
 const act=TG_PF.flatMap(([k,lbl])=>R.f[k].map(t=>`<button type="button" class="tgOnChip" data-tgpfx="${k}:${t}" aria-label="Remove ${esc(lbl)} ${TY[t]}">${esc(lbl)} <b style="color:${TC[t]}">${TY[t]}</b><span aria-hidden="true">×</span></button>`)).join('');
 const row=p=>`<button type="button" class="tgPair" data-tgopen="${p.ty.join(',')}"><span class="tgPairT">${tgChips(p.ty)}</span>
  <span class="tgPairS"><span class="w"><b>${p.weak}</b>weak${p.x4?` <em>${p.x4}×4</em>`:''}</span><span class="r"><b>${p.res}</b>resist</span><span class="i"><b>${p.imm}</b>immune</span></span>
  <span class="tgPairN">${p.mons.slice(0,3).map(s=>dxImg(s,96)).join('')}<b>${p.mons.length}</b></span></button>`;
 return `<section class="card tgPairsCard"><div class="tgPairBar"><button type="button" class="dxFiltBtn${n?' on':''}" id="tgPF" aria-haspopup="dialog">${icon('filter')}<span>Filters</span>${n?`<b class="fTabN">${n}</b>`:''}</button>
  <button type="button" class="dxSortBtn" id="tgPS" aria-haspopup="dialog">${icon('sort')}<span>${tgOpt(TG_SORTS,R.sort)[1]}</span></button>
  <div class="dxSeg tgShow" role="group" aria-label="Which pairs">${show('used','Used')}${show('all','All')}${show('unused','Unused')}</div></div>
  ${act?`<div class="tgOn tgPfOn">${act}<button type="button" class="tgOnReset" data-tgpfx="*">Clear</button></div>`:''}
  <p class="tgCount">${l.length} type pair${l.length===1?'':'s'}${R.show==='used'?' that Pokémon have':R.show==='unused'?' no Pokémon has':''}</p>
  <div class="tgPairHead" aria-hidden="true"><span>Types</span><span>Weak · Resist · Immune</span><span>Pokémon</span></div>
  ${l.length?`<div class="tgPairs">${l.slice(0,R.limit).map(row).join('')}</div>`:'<p class="tgNone">No type pair matches these filters.</p>'}
  ${l.length>R.limit?`<button type="button" class="tgMore" data-tgmore="pairs">Show ${Math.min(60,l.length-R.limit)} more</button>`:''}</section>`}
function tgPairFilters(){const f=TG.pr.f;
 const fill=()=>TG_PF.map(([k,l])=>`<section class="tgSec"><h3>${l}${k==='inc'?' <small>up to 2</small>':''}</h3><div class="tgTypes small">${TG_ALL.map(t=>tgTypeBtn(t,f[k].includes(t),`data-tgpf="${k}" data-t`)).join('')}</div></section>`).join('');
 modal(`<div class="tgAdjSheet"><div class="sectionHead sheetHead"><h2>Filters</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><div id="tgPFBody">${fill()}</div>
 <div class="tgAdjFoot"><button type="button" class="quiet" id="tgPFClear">${icon('undo')}Clear all</button><button type="button" class="pri" id="tgPFDone">Show <span id="tgPFN"></span></button></div></div>`,()=>{
  const body=$('#tgPFBody'),cnt=()=>{$('#tgPFN').textContent=`${tgPairList().length} pairs`},redo=()=>{body.innerHTML=fill();cnt();tgRefresh()};
  body.onclick=e=>{const b=e.target.closest('[data-tgpf]');if(!b)return;const k=b.dataset.tgpf,t=+b.dataset.t,a=f[k],i=a.indexOf(t);if(i>=0)a.splice(i,1);else{a.push(t);if(k==='inc'&&a.length>2)a.shift()}TG.pr.limit=60;redo()};
  $('#tgPFClear').onclick=()=>{for(const[k]of TG_PF)f[k].length=0;TG.pr.limit=60;redo()};$('#tgPFDone').onclick=closeModal;cnt()})}
function tgPairSort(){modal(`<div class="tgAdjSheet"><div class="sectionHead sheetHead"><h2>Sort type pairs</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="tgSortL">${TG_SORTS.map(([k,l])=>`<button type="button" data-tgsort="${k}" class="${TG.pr.sort===k?'on':''}" aria-pressed="${TG.pr.sort===k}">${l}</button>`).join('')}</div></div>`,()=>{
  $('#modalc').querySelectorAll('[data-tgsort]').forEach(b=>b.onclick=()=>{TG.pr.sort=b.dataset.tgsort;TG.pr.limit=60;closeModal();tgRefresh()})})}

// ----- Coverage -----
function tgCover(){const C=TG.cov,ts=C.t;if(!ts.length)return null;const o=TG.o;
 const T=C.tgt==='mons'?dex.filter(s=>spAllowed(s,tgHide())).map(s=>({s,ty:dxTypes(s),abs:C.abil?[...new Set(s.abs.map(tgAbKey))]:null})):tgPairs().map(p=>({ty:p.ty,n:p.mons.length}));
 const bestOf=(x,types)=>{const one=da=>Math.max(...types.map(t=>tgMult(t,x.ty,o,da)));return x.abs?Math.min(...x.abs.map(one)):one(o.ab)};
 for(const x of T)x.b=bestOf(x,ts);
 const bucket=m=>m===0?'ti':m<.999?'tr':m>1.001?'tse':'tn',cnt={tse:0,tn:0,tr:0,ti:0};for(const x of T)cnt[bucket(x.b)]++;
 const walls=T.filter(x=>x.b<.999).sort((a,b)=>a.b-b.b||(a.s?dxTotal(b.s)-dxTotal(a.s):b.n-a.n));
 // Which one type added next would help most: walls it breaks, then new super-effective hits.
 const sug=ts.length>=4?[]:TG_ALL.filter(t=>!ts.includes(t)).map(t=>{let fix=0,se=0;for(const x of T){const nb=Math.max(x.b,bestOf(x,[t]));if(x.b<.999&&nb>=.999)fix++;if(x.b<=1.001&&nb>1.001)se++}return{t,fix,se}}).sort((a,b)=>b.fix-a.fix||b.se-a.se).slice(0,3);
 return {T,cnt,walls,sug}}
function tgCoverHTML(){const C=TG.cov,ts=C.t;
 const slot=i=>{const t=ts[i];return t!=null?`<button type="button" class="tgSlot on" data-tgcslot="${i}" style="--type:${TC[t]}" aria-label="Remove ${TY[t]}"><b class="fitW">${TY[t]}</b><span class="tgSlotX" aria-hidden="true">×</span></button>`:`<span class="tgSlot">Move ${i+1}</span>`};
 const pick=`<section class="card tgPick"><div class="tgSlots four">${[0,1,2,3].map(slot).join('')}<div class="tgSlotTools"><button type="button" class="tIco quiet" id="tgCClear" aria-label="Clear" title="Clear" ${ts.length?'':'disabled'}>${icon('close')}</button></div></div>
  <div class="tgTypes">${TG_ALL.map(t=>tgTypeBtn(t,ts.includes(t),'data-tgct')).join('')}</div>${tgTeamRow('data-tgcteam')}</section>`;
 const seg=(k,v,l)=>`<button type="button" data-tgctgt="${v}" class="${C.tgt===v?'on':''}" aria-pressed="${C.tgt===v}">${l}</button>`;
 const tog=(k,l)=>`<button type="button" class="tgTog" data-tgcb="${k}" aria-pressed="${!!C[k]}"><i aria-hidden="true"></i>${l}</button>`;
 const target=`<section class="card tgTarget"><div class="dxSeg" role="group" aria-label="Check against">${seg('tgt','pairs','Every type pair')}${seg('tgt','mons','Every Pokémon')}</div>
  ${C.tgt==='mons'?`<div class="tgTogs"><button type="button" class="tgWhich" data-tgwhich="1">${icon('ball')}<span><b>${groupLeft(tgHide()).toLocaleString('en')}</b> Pokémon</span>${icon('arrow')}</button>${tog('abil','Their abilities (worst case)')}</div>`:''}</section>`;
 const R=tgCover();if(!R)return `<div class="tgMatch">${pick}<div class="tgRes">${target}<section class="card tgEmpty">Pick up to four move types to see what they hit.</section></div></div>`;
 const tot=R.T.length,bar=(k,l)=>{const n=R.cnt[k];return `<div class="tgBar ${k}"><span class="tgBarL">${l}</span><span class="tgBarT"><i style="width:${(n/tot*100).toFixed(1)}%"></i></span><b>${n}</b><small>${Math.round(n/tot*100)}%</small></div>`};
 const res=`<section class="card tgCard"><h3 class="tgH">${icon('swords')}Best hit on each ${C.tgt==='mons'?'Pokémon':'type pair'}<small>${tot}</small></h3>
  <div class="tgBars">${bar('tse','Super effective')}${bar('tn','Normal')}${bar('tr','Resisted')}${bar('ti','No effect')}</div>
  ${R.sug.length?`<div class="tgSug"><span>Add next</span>${R.sug.map(x=>`<button type="button" data-tgadd="${x.t}" style="--type:${TC[x.t]}"><b>+ ${TY[x.t]}</b><small>${x.fix?`breaks ${x.fix} wall${x.fix===1?'':'s'}`:`${x.se} more super effective`}</small></button>`).join('')}</div>`:''}</section>`;
 const W=R.walls,lim=C.limit;
 const wl=W.slice(0,lim).map(x=>x.s?`<button type="button" class="tgMon" data-tgmon="${x.s.id}" style="--type:${TC[x.s.ty[0]]}">${dxImg(x.s,96)}<b>${esc(dxBase(x.s))}</b><small>${dxForm(x.s)?esc(dxForm(x.s))+' · ':''}×${tgX(x.b)}</small></button>`
  :`<button type="button" class="tgWall" data-tgopen="${x.ty.join(',')}"><span>${tgChips(x.ty)}</span><b class="tgMulB ${tgCls(x.b)}">×${tgX(x.b)}</b><small>${x.n} Pokémon</small></button>`).join('');
 const walls=`<section class="card tgCard"><h3 class="tgH">${icon('shield')}Walls <small>${W.length}</small></h3>${W.length?`<div class="${C.tgt==='mons'?'tgMons':'tgWalls'}">${wl}</div>${W.length>lim?`<button type="button" class="tgMore" data-tgmore="cover">Show ${Math.min(24,W.length-lim)} more</button>`:''}`:'<p class="tgNone">Nothing resists all of these. Every target takes at least normal damage.</p>'}</section>`;
 return `<div class="tgMatch">${pick}<div class="tgRes">${target}${res}${walls}</div></div>`}

// ----- Adjust: abilities, item, weather, terrain, battle effects and special moves -----
function tgAdjust(){const fill=()=>{const o=TG.o;
  const seg=(key,arr,cls='')=>`<div class="tgOpts ${cls}" role="group">${arr.map(([k,l])=>`<button type="button" data-tgo="${key}" data-v="${k}" class="${o[key]===k?'on':''}" aria-pressed="${o[key]===k}">${esc(k&&key==='ab'?tgAbName(k):l)}</button>`).join('')}</div>`;
  const tog=arr=>`<div class="tgOpts tgTogs2" role="group">${arr.map(([k,l,n])=>`<button type="button" data-tgb="${k}" class="${o[k]?'on':''}" aria-pressed="${!!o[k]}"><b>${esc(l)}</b><small>${esc(n)}</small></button>`).join('')}</div>`;
  const note=(arr,k)=>{const x=tgOpt(arr,k);return k&&x?.[2]?`<p class="tgNote">${esc(x[2])}</p>`:''};
  return `<section class="tgSec"><h3>Target’s ability</h3>${seg('ab',TG_AB,'abs')}${note(TG_AB,o.ab)}</section>
  <section class="tgSec"><h3>Target’s item</h3>${tog([['balloon','Air Balloon','Ground moves miss']])}</section>
  <section class="tgSec"><h3>Attacker’s ability</h3>${seg('atk',TG_ATK)}${note(TG_ATK,o.atk)}</section>
  <section class="tgSec"><h3>Special moves</h3>${tog(TG_MV)}</section>
  <section class="tgSec"><h3>Weather</h3>${seg('wx',TG_WX)}${note(TG_WX,o.wx)}</section>
  <section class="tgSec"><h3>Terrain</h3>${seg('terr',TG_TR)}${note(TG_TR,o.terr)}</section>
  <section class="tgSec"><h3>Battle effects</h3>${tog(TG_FX)}</section>
  <section class="tgSec"><h3>Pokémon included</h3>${groupSwitches(tgHide(),'data-tgh',true)}<div class="allowFoot"><span class="sm"><b>${groupLeft(tgHide()).toLocaleString('en')}</b> of ${dex.length.toLocaleString('en')}</span><span class="row"><button type="button" data-tghall="1" ${tgHide().length?'':'disabled'}>All</button><button type="button" data-tghall="0">None</button></span></div></section>`};
 modal(`<div class="tgAdjSheet"><div class="sectionHead sheetHead"><h2>Adjust</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><div id="tgAdjBody">${fill()}</div>
 <div class="tgAdjFoot"><button type="button" class="quiet" id="tgAdjReset">${icon('undo')}Reset all</button><button type="button" class="pri" id="tgAdjDone">Done</button></div></div>`,()=>{
  const body=$('#tgAdjBody'),redo=()=>{const y=$('#modalc').scrollTop;body.innerHTML=fill();$('#modalc').scrollTop=y;tgRefresh()};
  body.onclick=e=>{const b=e.target.closest('[data-tgo],[data-tgb],[data-tgh],[data-tghall]');if(!b)return;if(b.dataset.tgh)TG.hide=toggleOff(tgHide(),b.dataset.tgh);else if(b.dataset.tghall)TG.hide=b.dataset.tghall==='1'?[]:groupList(1).map(g=>g[0]);else if(b.dataset.tgo)TG.o[b.dataset.tgo]=b.dataset.v;else TG.o[b.dataset.tgb]=!TG.o[b.dataset.tgb];redo()};
  $('#tgAdjReset').onclick=()=>{TG.o=TG_O0();TG.hide=[];redo()};$('#tgAdjDone').onclick=closeModal})}

// ----- taps -----
function bindTypes(){const p=$('#tgPage');if(!p)return;if(TG.tab==='chart')tgChartHi();if(typeof fitWords==='function')fitWords(p);
 p.onclick=e=>{const t=e.target.closest('button,[data-tc]');if(!t||!p.contains(t)||t.disabled)return;const d=t.dataset,num=s=>s.split(',').map(Number);
  if(d.tgtab){TG.tab=d.tgtab;tgRefresh();return}
  if(TG.tab==='quiz'&&quizClick(t)){tgRefresh();if(d.qznext||d.qzgo)tgTop();return}
  if(t.id==='tgAdj')return tgAdjust();
  if(d.tgwhich)return groupsModal('Pokémon included',tgHide,off=>{TG.hide=off;tgRefresh()});
  if(d.tgoff?.startsWith('h:')){TG.hide=tgHide().filter(k=>k!==d.tgoff.slice(2));tgRefresh();return}
  if(d.tgoff){if(d.tgoff==='*'){TG.o=TG_O0();TG.hide=[]}else TG.o[d.tgoff]=typeof TG.o[d.tgoff]==='boolean'?false:'';tgRefresh();return}
  // Matchups
  if(d.tgt!=null){const x=+d.tgt,P=TG.pick,i=P.indexOf(x);if(i>=0)P.splice(i,1);else if(P.length<2)P.push(x);else P[1]=x;tgRefresh();return}
  if(d.tgt1!=null){TG.pick=[+d.tgt1];tgRefresh();tgTop();return}
  if(d.tgslot!=null){TG.pick.splice(+d.tgslot,1);tgRefresh();return}
  if(t.id==='tgSwap'){TG.pick.reverse();tgRefresh();return}
  if(t.id==='tgClear'){TG.pick=[];tgRefresh();return}
  if(d.tgteam!=null){const b=team[+d.tgteam];if(!b)return;TG.pick=(b.ty&&b.ty.length?b.ty:dxTypes(SP[b.sp])).slice(0,2);TG.o.ab=tgAbKey(b.ab);TG.o.balloon=b.it==='balloon';tgRefresh();return}
  if(d.tgopen){TG.pick=num(d.tgopen);TG.tab='match';tgRefresh();window.scrollTo(0,0);return}
  if(d.tgmon!=null){dxOpenFrom(+d.tgmon,'Type dictionary');return}
  if(d.tgdex!=null){DX.f=DX_F0();DX.f.hide=[...tgHide()];DX.q='';DX.f.types=num(d.tgdex);DX.f.tcount=d.tgexact?DX.f.types.length:0;DX.open=false;go('dex');return}
  if(d.tgmoves!=null)return tgMovesWindow(+d.tgmoves);
  // Chart
  if(d.tc){const a=num(d.tc);TG.hi=TG.hi[0]===a[0]&&TG.hi[1]===a[1]?[-1,-1]:a;tgChartHi();return}
  if(d.tcr!=null){const r=+d.tcr;TG.hi=[TG.hi[0]===r&&TG.hi[1]<0?-1:r,-1];tgChartHi();return}
  if(d.tcc!=null){const c=+d.tcc;TG.hi=[-1,TG.hi[1]===c&&TG.hi[0]<0?-1:c];tgChartHi();return}
  if(d.tgc2!=null){TG.c2=+d.tgc2;tgRefresh();return}
  if(d.tgonly!=null){TG.only=d.tgonly;tgRefresh();return}
  // Type pairs
  if(t.id==='tgPF')return tgPairFilters();
  if(t.id==='tgPS')return tgPairSort();
  if(d.tgshow){TG.pr.show=d.tgshow;TG.pr.limit=60;tgRefresh();return}
  if(d.tgpfx){if(d.tgpfx==='*')TG.pr.f=TG_PF0();else{const[k,v]=d.tgpfx.split(':'),a=TG.pr.f[k],i=a.indexOf(+v);if(i>=0)a.splice(i,1)}tgRefresh();return}
  if(d.tgmore){if(d.tgmore==='pairs')TG.pr.limit+=60;else TG.cov.limit+=24;tgRefresh();return}
  // Coverage
  if(d.tgct!=null){const x=+d.tgct,a=TG.cov.t,i=a.indexOf(x);if(i>=0)a.splice(i,1);else if(a.length<4)a.push(x);else a[3]=x;TG.cov.limit=24;tgRefresh();return}
  if(d.tgcslot!=null){TG.cov.t.splice(+d.tgcslot,1);tgRefresh();return}
  if(t.id==='tgCClear'){TG.cov.t=[];tgRefresh();return}
  if(d.tgadd!=null){if(TG.cov.t.length<4)TG.cov.t.push(+d.tgadd);tgRefresh();return}
  if(d.tgctgt){TG.cov.tgt=d.tgctgt;TG.cov.limit=24;tgRefresh();return}
  if(d.tgcb){TG.cov[d.tgcb]=!TG.cov[d.tgcb];tgRefresh();return}
  if(d.tgcteam!=null){const b=team[+d.tgcteam];if(!b)return;const r=tgMoveTypes(b);TG.cov.t=r.types;TG.o.fd=r.keys.has('freezedry');TG.o.fp=r.keys.has('flyingpress');TG.o.ta=r.keys.has('thousandarrows');
   TG.o.atk=['scrappy','mindseye'].includes(r.ab)?'scrappy':r.ab==='tintedlens'?'tintedlens':'';TG.cov.limit=24;tgRefresh();return}
 }}
