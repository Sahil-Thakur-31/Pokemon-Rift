// ---------- hold for details ----------
// Tap and hold any card (a Pokémon, move, item, arena or type) to open its details; a normal tap still does what it always did.
// Cards say what they show with data-info="kind:id" (t team slot, b battle Pokémon, s species, m move, i held item, k bag item, a arena, y type),
// or through an attribute they already carry, listed in HOLD_ATTR.
const HOLD_ATTR=[['dx','s'],['tcmon','s'],['tgmon','s'],['pick','s'],['tcpick','s'],['tctry','s'],['learn','m'],['bag','k']];
const HOLD_SEL='[data-info],'+HOLD_ATTR.map(([a])=>`[data-${a}]`).join(',');
const holdEl=e=>e.target.closest?.(HOLD_SEL);
function holdKey(el){if(el.dataset.info)return el.dataset.info;for(const[a,k]of HOLD_ATTR){const v=el.dataset[a];if(v!=null&&v!=='')return k+':'+v}return ''}
// A picture that opens the details with a plain tap, a click or the keyboard, for cards that do nothing else.
const tapInfo=n=>` role="button" tabindex="0" data-tap aria-label="Details of ${esc(n)}"`;
if(document.addEventListener){const tap=e=>{const t=e.target.closest?.('[data-tap]'),el=t?.closest(HOLD_SEL);if(!el)return false;e.preventDefault();showInfo(holdKey(el));return true};
 document.addEventListener('click',tap);document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('[data-tap]:not(button)'))tap(e)})}
// The screen a details window can return to, for the Pokédex button.
const viewLabel=()=>({home:'Home',team:'Team',rules:'Rules',online:'Friends',profile:'Profile',account:'Profile',result:'Results',more:MORE.page==='team'?'Team coverage':MORE.page==='types'?'Type dictionary':'More'})[view]||'Back';
const infoHead=t=>`<div class="sectionHead sheetHead"><h2>${t}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>`;
const infoNum=(l,v)=>`<span><small>${l}</small><b>${v}</b></span>`;

function moveInfo(id){const m=MV[id];if(!m)return;
 const tg={F:'All foes',A:'Everyone around it',S:'Itself',P:'Itself or a partner',Y:'A partner',L:'Whole field',R:'A random foe',N:'Any Pokémon'}[m.tg]||'One foe';
 const learners=dex.filter(s=>s.learn?.includes(id)).length;
 modal(`${infoHead(esc(m.n))}<div class="infoCard" style="--type:${TC[m.t]}"><div class="infoTop">${tchip(m.t)}${catIcon(m.c)}<span class="infoKind">${m.c==='X'?'Status move':m.c==='P'?'Physical move':'Special move'}</span></div>
 <div class="infoNums">${infoNum('Power',m.p||'—')}${infoNum('Accuracy',m.a&&m.a!==true?m.a+'%':'Always hits')}${infoNum('PP',maxPP(id))}${infoNum('Priority',m.pr?(m.pr>0?'+':'')+m.pr:'0')}</div>
 ${moveHint(m)?`<p class="infoText">${esc(moveHint(m))}</p>`:''}<div class="infoFacts"><span>${icon('arena')}Hits: <b>${tg}</b></span>${learners?`<span>${icon('ball')}<b>${learners.toLocaleString('en')}</b> Pokémon can learn it</span>`:''}</div></div>`)}

function itemInfo(id){if(!id||id==='none')return;const name=itemName({it:id},id),d=IT[id]?.[1];
 modal(`${infoHead(esc(name))}<div class="infoCard"><div class="infoTop"><span class="infoIco">${itemIcon(id)||icon('shield')}</span><span class="infoKind">Held item</span></div>${d?`<p class="infoText">${esc(d)}</p>`:''}</div>`)}

function bagInfo(id){const x=BAG[id];if(!x)return;
 modal(`${infoHead(esc(x[0]))}<div class="infoCard"><div class="infoTop"><span class="infoIco"><img class="bagIco" src="art/items/bag/${id}.png" alt="" width="30" height="30"></span><span class="infoKind">Bag item</span></div><p class="infoText">${esc(x[1])}</p><div class="infoFacts"><span>${icon('clock')}Using it takes that Pokémon’s turn; items go before attacks.</span></div></div>`)}

// What each weather and terrain does here (the same rules the battle engine uses).
const WX_INFO={sun:'Fire moves hit 50% harder and Water moves 50% weaker.',rain:'Water moves hit 50% harder and Fire moves 50% weaker.',sand:'Hurts everyone but Rock, Ground and Steel types at the end of each turn. Rock types take less from special moves.',snow:'Ice types take less from physical moves.',wind:'Moves that would hit Flying types super effectively hit them normally.'};
const TR_INFO={grassy:'Pokémon on the ground heal a little each turn and their Grass moves hit 30% harder. Earthquake and Bulldoze do half.',electric:'Pokémon on the ground can’t fall asleep and their Electric moves hit 30% harder.',psychic:'Pokémon on the ground are safe from priority moves and their Psychic moves hit 30% harder.',misty:'Pokémon on the ground can’t get status conditions, and Dragon moves do half to them.'};
function arenaInfo(i){const f=FIELDS[i];if(!f)return;
 const rows=[f.w&&[WN[f.w],WX_INFO[f.w]],f.t&&[TN[f.t],TR_INFO[f.t]]].filter(Boolean);
 modal(`${infoHead(esc(f.n))}<div class="infoArena">${arenaPic(i)}</div><div class="infoList">${rows.length?rows.map(([n,d])=>`<div class="infoRow"><b>${esc(n)}</b><p>${esc(d)}</p></div>`).join(''):'<div class="infoRow"><b>Neutral</b><p>No weather or terrain: nothing changes the moves here.</p></div>'}</div>
 <div class="infoFacts">${cfg.start===i?`<span>${icon('flag')}Battles start here</span>`:''}<span>${icon('arena')}${cfg.pool.includes(i)?'Can come up when the arena changes':'Switched off for arena changes'}</span></div>`)}

function typeInfo(t){if(!TY[t])return;const o=TG_O0(),m=(a,d)=>tgMult(a,[d],o,'');
 const list=(l,cls)=>l.length?`<div class="chips">${l.map(tchip).join('')}</div>`:`<span class="sm mute">None</span>`;
 const row=(label,l)=>`<div class="infoRow"><b>${label}</b>${list(l)}</div>`;
 const atk=k=>TG_ALL.filter(d=>k(m(t,d))),def=k=>TG_ALL.filter(a=>k(m(a,t)));
 modal(`${infoHead(`<span class="chip type infoType" style="--type:${TC[t]}">${TY[t]}</span>`)}<div class="infoTwo"><section><h4>${icon('swords')}Attacking</h4>${row('Super effective on',atk(x=>x>1.001))}${row('Not very effective on',atk(x=>x>0&&x<.999))}${row('No effect on',atk(x=>x===0))}</section>
 <section><h4>${icon('shield')}Defending</h4>${row('Weak to',def(x=>x>1.001))}${row('Resists',def(x=>x>0&&x<.999))}${row('Immune to',def(x=>x===0))}</section></div>
 ${view!=='battle'?`<button type="button" class="infoGo" id="infoGo">${icon('grid')}Open in the type dictionary</button>`:''}`,()=>{const g=$('#infoGo');if(g)g.onclick=()=>{closeAllModals();TG.pick=[t];TG.tab='match';if(view==='more'){moreOpen('types')}else{MORE.page='types';go('more')}}})}
// Opens the details for a key; over an open window it stacks, so closing returns to that window.
function showInfo(key){const [k,a]=String(key).split(':');if(!k)return;MPEEK=true;
 try{if(k==='m')moveInfo(+a);else if(k==='i')itemInfo(a);else if(k==='k')bagInfo(a);else if(k==='a')arenaInfo(+a);else if(k==='y')typeInfo(+a);
  else{showMonInfo(key);const dxId=k==='s'?+a:k==='x'?INFO_B[+a]?.sp:null;if(dxId!=null&&SP[dxId]&&view!=='battle'&&$('#modal').classList.contains('on')){$('#modalc').insertAdjacentHTML('beforeend',`<button type="button" class="infoGo" id="infoDex">${icon('search')}Open in the Pokédex</button>`);
   $('#infoDex').onclick=()=>{const id=dxId;closeAllModals();if(view==='dex')dxPick(id);else dxOpenFrom(id,viewLabel())}}}}
 finally{MPEEK=false}}
