// Pokémon Rift: local state, screens, team builder, battle view and controller, results.
// Loaded as a classic script; the files share one global scope, in the order index.html lists them.
// ===================== STATE / UI =====================
// A local team from an older release does not override the guest lineup.
let cfg={...DEF_CFG,me:'Guest'};
const FMT={1:'single',2:'double',3:'triple'};
// Current saves use exported IDs. Only pre-export builds used positional indexes.
function restoreTeam(rows){
 const defaults=DEF_TEAM();
 if(!Array.isArray(rows)||rows.length!==6)return defaults;
 return rows.map((b,i)=>{
  if(b&&dexIndex.has(Number(b.pid)))return sanitizeBuild(b);
  if(b&&b.pid==null&&Number.isInteger(b.sp)&&b.sp>=30&&SP[b.sp-30]){
    return sanitizeBuild({...b,sp:b.sp-30,mv:Array.isArray(b.mv)?b.mv.map(id=>id-87):[]});
  }
  return defaults[i];
 });
}
let team=DEF_TEAM();
let view='home',sel=0,B=null;
// Team and rule changes are saved on this device, and players nearby see the new name and lead Pokémon.
let presenceTimer=0;const save=()=>{saveLocal();clearTimeout(presenceTimer);presenceTimer=setTimeout(lobbyPresence,800)};
// The More button always opens the tiles, not the tool that was open last.
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{if(b.dataset.go==='more'&&view!=='more')MORE.page=null;go(b.dataset.go)});
// ---------- Back: one step at a time ----------
// Each move to another screen remembers where it came from (and which More tool was open), so Back retraces the steps.
const NAV=[];
function navPush(){if(view==='battle'||view==='result')return;const e={v:view,m:view==='more'?MORE.page:null},t=NAV.at(-1);if(t&&t.v===e.v&&t.m===e.m)return;NAV.push(e);if(NAV.length>30)NAV.shift()}
function navBack(){while(NAV.length){const e=NAV.pop();if(e.v===view&&(e.v!=='more'||e.m===MORE.page))continue;if(e.v==='more')MORE.page=e.m;go(e.v,true);return true}return false}
function go(v,back=false){
 if(B?.busy&&v!=='battle'){B.skip=true;B.nextView=v;return}
 if(B?.live&&B.online&&v!=='battle'){
   modal('<h3>Battle in progress</h3><p>Finish this battle or forfeit before leaving it.</p><button id="mclose">Continue battle</button>');return
 }
 if(B&&!B.live&&B.online&&v!=='battle'&&v!=='result'&&NET.game)leaveGame();
 // Leaving a replay (or a live watch) stops it.
 if(B?.replay&&v!=='battle'){const R=B.replay;R.auto=false;clearInterval(R.poll);B=R.prev||null}
 // Tapping the Pokédex tab while on a Pokémon's page goes back to the list.
 if(v==='dex'&&view==='dex'&&(DX.open||DX.sheet)){if(history.state?.dx||history.state?.dxs)history.back();else{dxSheet(false,false);dxClose()}return}
 if(view==='dex'&&v!=='dex'){DX.sheet=false;DX.ret=null}
 // Tapping More while in one of its tools goes back to the tiles.
 if(!back&&v==='more'&&view==='more'&&MORE.page){moreOpen(null);return}
 if(!back&&v!==view)navPush();
 view=v;if(v==='home')soloBack();render();const a=$('#app');a.classList.remove('enter');void a.offsetWidth;a.classList.add('enter');window.scrollTo(0,0)
}
function navOn(){const v=view==='more'&&typeof MORE_MODES!=='undefined'&&MORE_MODES[MORE.page]&&!(MORE_TOOLS.has(MORE.page)&&NAV.at(-1)?.v==='more')?(typeof modeBackTo==='function'?modeBackTo():'home'):view;document.querySelectorAll('[data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===v))}

// Pictures: sharp artwork everywhere (art/hd front, art/hdb back view), the 96px pixel sprites only when a form has none,
// the shiny colours when the Pokémon is shiny. Your own Pokémon in battle is seen from behind.
function artSrc(b,back=false,hd=false){const pid=SP[b.sp].pid,pictures=POKE_DATA.art[pid],X=DEX_EXTRA_OK()?DEX_EXTRA:{},set=back?X.hdb:X.hd;
 if(hd&&set?.[pid])return 'art/'+(back?'hdb/':'hd/')+pid+(b.shiny&&set[pid]>1?'s':'')+'.webp';
 const sh=b.shiny&&X.shiny?.[pid];if(sh&&(!back||sh>1))return 'art/s/'+pid+(back?'b':'')+'.png';
 return 'art/'+(back&&pictures[1]||pictures[0])}
// fit: in the battle arena the artwork is drawn at the size and height of the old pixel sprites, which the arena layout was made for.
function sprite(b,face,back=false,hd=true,fit=false){
 const species=SP[b.sp],pictures=POKE_DATA.art[species.pid],src=artSrc(b,back,hd),sharp=/\/hdb?\//.test(src),box=sharp&&fit?'x="17" y="11" width="166" height="166"':'width="200" height="200"';
 return `<svg viewBox="0 0 200 200" class="pokeart${sharp?' hd':''}" aria-label="${esc(species.n)}${b.shiny?' (shiny)':''}" role="img"><image ${box} href="${src}" ${back&&!sharp&&!pictures[1]?'transform="translate(200 0) scale(-1 1)"':''}/></svg>`;
}
const itemIcon=k=>k&&k!=='none'?`<img class="itemIco" src="art/items/${k}.png" alt="" width="24" height="24">`:'';
const canShine=b=>DEX_EXTRA_OK()&&!!DEX_EXTRA.shiny[SP[b.sp].pid];
// The Pokédex card: category, size, description and the evolution line with how each step happens.
const evoHow=s=>String(s).replace(/^Level (\d+)/,'Lv. $1').replace(/^Use /,'').replace(/^High friendship/,'Friendship').replace(/ \((day|night)\)/,' · $1')
 .replace(/^Level up at a special place$/,'Special place').replace(/^Level up knowing a move of a type$/,'Knows a move type').replace(/^Level up knowing a move$/,'Knows a move').replace(/^Trade holding /,'Trade · ');
function dexCard(sp,attrs=''){if(!DEX_EXTRA_OK())return '';const X=DEX_EXTRA,g=X.g[sp.dex],f=X.f[sp.dex],h=X.h[sp.pid];
 let root=sp.dex;while(X.from[root])root=X.from[root];const stages=[[root]];while(stages.length<4){const nx=stages[stages.length-1].flatMap(d=>X.next[d]||[]);if(!nx.length)break;stages.push(nx)}
 const mon=(d,i)=>{const id=dexIndex.get(d);return id==null?'':`<span class="evoMon${d===sp.dex?' on':''}">${sprite({sp:id},false,false,true)}<b>${esc(X.names[d]||SP[id].n)}</b>${i&&X.how[d]?`<small>${esc(evoHow(X.how[d]))}</small>`:''}</span>`};
 const evo=stages.length>1?`<div class="dexEvo"><span class="dexSub">Evolution</span><div class="evoLine">${stages.map((st,i)=>`${i?'<i class="evoArrow" aria-hidden="true"></i>':''}<span class="evoStage${st.length>2?' many':''}">${st.map(d=>mon(d,i)).join('')}</span>`).join('')}</div></div>`:'';
 const fact=(k,v)=>`<span><small>${k}</small><b>${v}</b></span>`;
 return `<section class="card dexCard${stages.length>1?' hasEvo':''}" ${attrs} style="--type:${TC[sp.ty[0]]}"><div class="dexTop"><span class="dexSub">Pokédex · #${String(sp.dex).padStart(4,'0')}</span><b class="dexGenus">${esc(g||sp.n)}</b></div>
  <div class="dexFacts">${h?fact('Height',(+h).toFixed(1)+' m'):''}${fact('Weight',(Math.round(sp.w)/10).toFixed(1)+' kg')}${fact('Generation',sp.gen)}</div>
  ${f?`<p class="dexText">${esc(f)}</p>`:''}${evo}</section>`}
// ---------- Pokémon details: hold (or right-click) any Pokémon tile ----------
// key "t:i" is team slot i; "b:s:i" is Pokémon i of battle side s. In battle, the opponent's Pokémon show only
// what you have seen: its species, HP, status and the moves it has used.
// A long-press on a Pokémon with its own set (a Run reward, a rival's or ghost's team) shows that set: "x:n" points into this list.
const INFO_B=[],INFO_IDX=new Map();
function infoB(b){const j=JSON.stringify(b);let i=INFO_IDX.get(j);if(i==null){i=INFO_B.push(b)-1;INFO_IDX.set(j,i)}return 'x:'+i}
function showMonInfo(key){const [k,a,c]=key.split(':'),inBattle=k==='b'&&B?.S;let m,mine=true,lvl=cfg.lvl,hp=null,st=null,used=null,live=null;
 if(k==='t'){m=team[+a];if(!m)return}
 else if(k==='s'){if(!SP[+a])return;m=build(+a)}
 else if(k==='x'){const b=INFO_B[+a];if(!b)return;m=sanitizeBuild(b)}
 else if(inBattle){const S=B.S,V=B.V,s=+a,i=+c;m=S.sides[s]?.team[i];if(!m)return;mine=s===B.me;if(!mine&&!V.seen[s][i]&&!V.on[s].includes(i)&&S.phase!=='over')return;
  // A Zoroark in disguise shows as the Pokémon it copies, with the HP and moves the player has seen.
  if(!mine&&m.ill&&S.phase!=='over'){const d=S.sides[s].team.find(x=>x.sp===m.ill.sp);if(d)m={...d,ty:[...m.ill.ty],bo:m.bo,status:m.status,maxhp:m.maxhp}}
  lvl=S.cfg.lvl;hp=[V.hp[s][i],m.maxhp];st=V.st[s][i];used=B.used?.[s+'-'+i]||[];live=V.on[s].includes(i)&&V.hp[s][i]>0?m:null}
 else return;
 // In battle the ability can change (Trace, Skill Swap), so show the current one.
 const abk=m.ability&&AB['pk_'+m.ability]?'pk_'+m.ability:m.ab;
 const sp=SP[m.sp],ty=m.ty,X=DEX_EXTRA_OK()?DEX_EXTRA:null,pct=hp?(hp[0]>0?Math.max(1,Math.round(hp[0]*100/hp[1])):0):null;
 const name=m.nick||m.name||sp.n,stats=mine?(m.st||calcStats(m,lvl)):sp.bs;
 const moveRow=(mv,pp)=>`<div class="miMove" data-info="m:${mv.id}" style="--type:${TC[mv.t]}"><div class="miMoveTop"><b>${esc(mv.n)}</b>${tchip(mv.t)}${catIcon(mv.c)}</div>
  <div class="miMoveNums"><span>Power <b>${mv.p||'—'}</b></span><span>Acc. <b>${mv.a?mv.a+'%':'—'}</b></span><span>PP <b>${pp??mv.pp}</b></span></div>${moveHint(mv)?`<p>${esc(moveHint(mv))}</p>`:''}</div>`;
 const moves=mine?m.mv.map((id,j)=>moveRow(MV[id],m.pp?`${m.pp[j]} / ${maxPP(id)}`:maxPP(id))).join('')
  :(used.length?used.map(n=>MV.find(x=>x.n===n)).filter(Boolean).map(mv=>moveRow(mv,null)).join(''):'<p class="mute miNone">It has not used a move yet.</p>');
 const bo=live?.bo,boKey=['','atk','def','spa','spd','spe'];
 const statRows=SN.map((n,i)=>{const v=stats[i],cap=mine?lvl*5+40:180,b=bo&&i?bo[boKey[i]]:0,up=mine&&m.nat&&m.nat[0]!==m.nat[1]&&m.nat[0]===i,down=mine&&m.nat&&m.nat[0]!==m.nat[1]&&m.nat[1]===i;
  return `<div class="miStat${up?' up':down?' down':''}"><span>${n}${up?' ▲':down?' ▼':''}</span><span class="statTrack"><i style="width:${Math.min(100,v/cap*100)}%"></i></span><b>${v}</b>${b?`<em class="${b>0?'pos':'neg'}">${b>0?'+':''}${b}</em>`:'<em></em>'}</div>`}).join('');
 const g=X?.g[sp.dex],f=X?.f[sp.dex],h=X?.h[sp.pid];
 modal(`<div class="sectionHead sheetHead"><h2>${esc(name)}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="miGrid${mine?'':' foe'}${g||f?'':' nodex'}">
 <section class="miHero" style="--t1:${TC[ty[0]]};--t2:${TC[ty[1]??ty[0]]}"><div class="mhArt">${sprite(m,false)}</div>
  <div class="mhInfo"><span class="mhKicker">#${String(sp.dex).padStart(4,'0')} · Lv. ${lvl}${mine?'':' · Opponent'}</span><h3>${esc(sp.n)}${m.shiny?'<i class="shinyMark" title="Shiny">✦</i>':''}${m.g==='M'?' <span class="gender M">♂</span>':m.g==='F'?' <span class="gender F">♀</span>':''}</h3>
  <span class="chips">${ty.map(tchip).join('')}${st?`<span class="chip miStatus">${esc(SNAME[st]||st)}</span>`:''}</span>
  ${hp?`<div class="miHp"><span class="reserveBar"><i style="width:${pct}%;background:${hpCol(pct)}"></i></span><small>${pct?mine?`${hp[0]} / ${hp[1]} HP`:pct+'% HP':'Fainted'}</small></div>`:''}</div></section>

  <section class="miCard miMoves"><h4>${mine?'Moves':'Moves seen'}</h4>${moves}</section>
  ${mine?`<section class="miCard miAb"><h4>Ability and item</h4><div class="bInfo" style="--type:${TC[ty[0]]}">
   <div class="bTile"><span class="bIco">${icon('sparkle')}</span><span><small>Ability</small><b>${esc(AB[abk]?.[0]||'—')}</b><em>${esc(AB[abk]?.[1]||'')}</em></span></div>
   <div class="bTile"><span class="bIco">${itemIcon(m.it)||icon('shield')}</span><span><small>Held item</small><b>${esc(itemName(m))}</b><em>${esc(IT[m.it]?.[1]||'')}</em></span></div></div></section>`:''}
  <section class="miCard miStats"><h4>${mine?'Stats':'Base stats'}${mine&&m.nat?` <small>${esc(natureName(m)||'')}</small>`:''}</h4>${statRows}</section>
  ${g||f?`<section class="miCard miDex"><h4>Pokédex</h4><b class="miGenus">${esc(g||sp.n)}</b><div class="dexFacts">${h?`<span><small>Height</small><b>${(+h).toFixed(1)} m</b></span>`:''}<span><small>Weight</small><b>${(Math.round(sp.w)/10).toFixed(1)} kg</b></span><span><small>Generation</small><b>${sp.gen}</b></span></div>${f?`<p class="dexText" style="--type:${TC[ty[0]]}">${esc(f)}</p>`:''}</section>`:''}
 </div>`)}
// The hold gesture: 0.45 s on a card opens its details; the tap that ends the hold does nothing else, wherever it lands (the details window may now be under the finger).
// The menu key opens them too; no tap follows that one, so nothing is swallowed.
if(document.addEventListener)(()=>{let t=null,fired=false,down=false,sx=0,sy=0;const tile=e=>holdEl(e);const stop=()=>{clearTimeout(t);t=null};
 document.addEventListener('pointerdown',e=>{const el=tile(e);fired=false;down=true;if(!el||e.button>0)return;sx=e.clientX;sy=e.clientY;stop();
  t=setTimeout(()=>{t=null;fired=true;if(typeof feelBuzz==='function')feelBuzz(12);showInfo(holdKey(el))},450)});
 document.addEventListener('pointermove',e=>{if(t&&Math.hypot(e.clientX-sx,e.clientY-sy)>10)stop()});
 for(const k of['pointerup','pointercancel'])document.addEventListener(k,()=>{down=false;stop()});
 document.addEventListener('click',e=>{if(fired){e.preventDefault();e.stopImmediatePropagation()}fired=false},true);
 document.addEventListener('contextmenu',e=>{const el=tile(e);if(!el)return;e.preventDefault();if(fired)return;stop();fired=down;showInfo(holdKey(el))});
})();
const tchip=t=>`<span class="chip type" style="--type:${TC[t]}">${TY[t]}</span>`;

// Drawing a page again replaces every button, so the one that had the keyboard focus is found again by its id or data. On a new page
// the focus moves to the page itself: the next Tab starts at its top.
function focusKey(){const e=document.activeElement,a=$('#app');if(!e||e===a||!a?.contains?.(e))return null;const k=e.id?'#'+CSS.escape(e.id):e.dataset&&Object.keys(e.dataset).length?e.tagName.toLowerCase()+[...e.attributes].filter(x=>x.name.startsWith('data-')).map(x=>`[${x.name}="${CSS.escape(x.value)}"]`).join(''):'';let s=null;try{s=e.selectionStart}catch{}return{k,s}}
let focusPage='';
function focusBack(f){const page=view+(view==='more'?':'+MORE.page:''),same=page===focusPage;focusPage=page;if(!f)return;const a=$('#app'),e=same&&f.k?a.querySelector(f.k):null;
 if(e&&!e.disabled){e.focus({preventScroll:true});if(f.s!=null)try{e.setSelectionRange(f.s,f.s)}catch{}}else a.focus?.({preventScroll:true})}
function render(){const fk=focusKey();navOn();document.body.dataset.view=view;const a=$('#app');
 if(view==='account')a.innerHTML=accountView();else if(view==='home')a.innerHTML=homeV();else if(view==='team')a.innerHTML=teamV();else if(view==='rules')a.innerHTML=rulesV();else if(view==='online')a.innerHTML=onlineV();else if(view==='battle')a.innerHTML=battleV();else if(view==='result')a.innerHTML=resultV();else if(view==='profile')a.innerHTML=profileV();else if(view==='dex')a.innerHTML=dexV();else if(view==='more')a.innerHTML=moreV();

 bind();updateStatus();focusBack(fk);if(typeof musicSync==='function')musicSync()}

const FEATURE_ART='img/feature.png';
// The big picture on the home screen: the player's profile Pokémon.
function mascot(){const pid=typeof myLead==='function'?myLead():0,id=dexIndex.get(pid);
 if(id==null||!DEX_EXTRA_OK()||!DEX_EXTRA.hd?.[pid])return `<img class="mascot" alt="" src="${FEATURE_ART}">`;
 return `<img class="mascot hdMascot" alt="${esc(SP[id].n)}" src="${artSrc({sp:id,shiny:myLeadShiny()},false,true)}">`}
const iconPaths={
 gear:'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4M10.3 3h3.4l.5 2.6 1.9 1.1 2.5-.9 1.7 3-2 1.7v2.2l2 1.7-1.7 3-2.5-.9-1.9 1.1-.5 2.6h-3.4l-.5-2.6-1.9-1.1-2.5.9-1.7-3 2-1.7v-2.2l-2-1.7 1.7-3 2.5.9 1.9-1.1Z',down:'M12 4v11M7 11l5 5 5-5M5 20h14',
 flag:'M5 21V4M5 4h12l-2.5 4.5L17 13H5',trash:'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',swap:'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',warn:'M12 4 2.5 20h19L12 4zM12 10v4.5M12 17.5v.5',copy:'M9 9h11v11H9zM5 15H4V4h11v1',trophy:'M8 4h8v5a4 4 0 0 1-8 0ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M10 17h4v4h-4Z',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',ball:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h6M15 12h6M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',bag:'M5 9h14l-1.2 11H6.2L5 9zM9 9V7a3 3 0 0 1 6 0v2M9.5 13.5h5',arena:'M3 20l6-10 4.5 6.5L16 13l5 7H3zM17.5 8.5a2 2 0 1 0 0-.01',
 close:'M6 6l12 12M18 6 6 18',
 filter:'M4 5h16l-6.2 7.6V19l-3.6 2v-8.4Z',grid:'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',list:'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',sort:'M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5',plus:'M12 5v14M5 12h14',
 back:'M15 18l-6-6 6-6',
 play:'M7 4l13 8-13 8Z',friends:'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 4a4 4 0 0 1 0 7.5M22 21v-2a4 4 0 0 0-3-3.8',
 edit:'M15 5l4 4M4 20l4.5-1 12-12a2 2 0 0 0 0-3l-.5-.5a2 2 0 0 0-3 0l-12 12Z',
 sparkle:'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9ZM19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7Z',
 dice:'M3 7q0-4 4-4h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4ZM8 8h.01M12 12h.01M16 16h.01M8 16h.01M16 8h.01',
 rules:'M3 6h4m4 0h10M3 18h10m4 0h4M7 4v4h4V4ZM13 16v4h4v-4ZM3 12h8m4 0h6m-10-2v4h4v-4Z',
 arrow:'M5 12h14m-6-6 6 6-6 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6',undo:'M3 11h12a5 5 0 0 1 0 10h-5M9 5l-6 6 6 6',
 menu:'M4 6h16M4 12h16M4 18h16',
 home:'M4 11 12 4l8 7v8a1.5 1.5 0 0 1-1.5 1.5H15V15H9v5.5H5.5A1.5 1.5 0 0 1 4 19Z',
 shield:'M12 3 4 6v5c0 5 3 8 8 10 5-2 8-5 8-10V6ZM8 12l3 3 5-6',
 swords:'M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2',
 eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 userPlus:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M19 8v6M16 11h6',
 userMinus:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 11h6',
 wait:'M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4',
 ghost:'M5 21V10a7 7 0 0 1 14 0v11l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2ZM9.5 10h.01M14.5 10h.01',
 spiral:'M12 12m-1 0a1 1 0 1 0 2 0 2.5 2.5 0 1 0-5 0 4 4 0 1 0 8 0 5.5 5.5 0 1 0-11 0 7 7 0 1 0 14 0',
 puzzle:'M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3h7',
 qr:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2zM16 16h2v2h-2z',
 cup:'M8 4h8v6a4 4 0 0 1-8 0ZM8 6H5a3 3 0 0 0 3 5M16 6h3a3 3 0 0 1-3 5M12 14v4M8 21h8M10 18h4',
 quiz:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9.3 9.2a2.7 2.7 0 1 1 3.9 2.6c-.9.5-1.2 1-1.2 1.9M12 16.5h.01',
 tower:'M6 21V9l6-4 6 4v12M6 21h12M10 12v2.5M14 12v2.5M10.5 21v-3.5h3V21',
 star:'M12 3.5l2.6 5.3 5.9.86-4.25 4.14 1 5.87L12 17.9l-5.25 2.77 1-5.87L3.5 9.66l5.9-.86z',
 up:'M5 14l7-7 7 7',calc:'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',speed:'M4 18a9 9 0 1 1 16 0M12 14l4-5M12 14h.01',book:'M12 6.5C10 5 7 4.500 4 5v13c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.5-6 0-8 1.500ZM12 6.5v13',
};
function icon(name){return `<svg class="ico" width="19" height="19" viewBox="0 0 24 24" fill="${name==='play'?'currentColor':'none'}" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPaths[name]}"/></svg>`}
function sunset(){
 return `<svg class="sunset" width="1200" height="350" viewBox="0 0 1200 350" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs><linearGradient id="dusk" x2=".12" y2="1"><stop stop-color="#32276d"/><stop offset=".47" stop-color="#b64c74"/><stop offset=".8" stop-color="#ff9955"/><stop offset="1" stop-color="#ffdda2"/></linearGradient>
 <linearGradient id="shade"><stop stop-color="#11162f"/><stop offset=".35" stop-color="#191b40" stop-opacity=".98"/><stop offset=".72" stop-color="#261b47" stop-opacity="0"/></linearGradient>
 <linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ffebb4"/><stop offset="1" stop-color="#ff8851"/></linearGradient>
 <pattern id="halftone" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#ffe0c0" opacity=".11"/></pattern></defs>
 <path fill="url(#dusk)" d="M0 0h1200v350H0Z"/><circle cx="910" cy="206" r="186" fill="#ff9966" opacity=".19"/><circle cx="910" cy="206" r="160" fill="url(#sun)"/>
 <path d="M580 128 804 92l-42 17 112-5-97 14ZM956 72l176-23-64 20 132-7v13ZM612 218l224-41-58 23 161-13-149 21ZM957 151l243-48v19Z" fill="#ffd59e" opacity=".45"/>
 <path fill="#ac5064" d="M305 240 567 97l65 57 30-13 155 115 97-48 28 11 187-120 35 27 36-15v239H0Z"/>
 <path fill="#783d67" d="M590 283 780 184l44 21 86-52 147 104 143-63v156H0Z"/>
 <path fill="#442c58" d="M410 179 516 152l166 106 93-21 122 67 303-146v192H0Z"/>
 <path fill="#221e42" d="M438 143 682 290l91 32 171-16 256-83v127H0Z"/>
 <path fill="#11152c" d="m494 258 326 92H0Zm434 92 134-38 44-38 94-15v91Z"/>
 <path fill="url(#halftone)" d="M0 0h1200v350H0Z"/><path fill="url(#shade)" d="M0 0h1200v350H0Z"/>
 ${Array.from({length:44},(_,i)=>`<path d="M${460+(i*137)%746} ${(i*47)%350}l${i%3===0?13:5} -4 -3 4 -6 2Z" fill="#ffc989" opacity="${.18+.1*(i%6)}"/>`).join('')}
 </svg>`
}
function squadCard(b,i,editor=false){
 const s=SP[b.sp],off=!spAllowed(s,cfg.ban),bench=off||!battleTeam().includes(b);
 return `<button class="slot ${editor&&sel===i?'on':''} ${bench?'bench':''}" style="--type:${TC[b.ty[0]]}" data-info="t:${i}" ${editor?'data-slot':'data-edit'}="${i}" aria-label="Edit slot ${i+1}, ${esc(b.nick)}" ${editor?'aria-pressed="'+(sel===i)+'"':''}>
 <span class="dexNo">${off?'OFF':bench?'BENCH':'#'+String(s.dex).padStart(4,'0')}</span>
 ${b.it&&b.it!=='none'?`<span class="slotItem" title="${esc(itemName(b))}">${itemIcon(b.it)}</span>`:''}<span class="slotArt">${sprite(b,false,false,true)}</span><b>${b.shiny?'<i class="shinyMark" title="Shiny">✦</i>':''}${esc(b.nick)}</b>
 <span class="chips">${b.ty.map(tchip).join('')}</span></button>`
}
// Home: the arena card with your profile Pokémon, your record, the battle setup and your team.
function setupSelect(label,field,values){return `<label>${label}<select aria-label="${label}" data-quick="${field}">${values.map(([id,name])=>`<option value="${id}" ${String(cfg[field])===String(id)?'selected':''}>${esc(name)}</option>`).join('')}</select></label>`}
function segControl(label,field,values){return `<div class="setSeg"><span class="segLabel">${label}</span><div class="segBtns ${field}" role="radiogroup" aria-label="${label}">${values.map(([v,n])=>{const on=String(cfg[field])===String(v);return `<button type="button" role="radio" aria-checked="${on}" class="${on?'on':''}" data-seg="${field}" data-v="${v}">${n}</button>`}).join('')}</div></div>`}
// ---------- the game's own dropdown ----------
// Every <select> opens this list instead of the phone's or browser's: a sheet from the bottom on phones, a list under the box on wider screens.
// The <select> stays the source of truth: picking sets its value and fires input and change, as the browser would.
const CSEL={el:null,sel:null};
function cselClose(back=true){const s=CSEL.sel;CSEL.el?.remove();CSEL.el=CSEL.sel=null;if(back&&s?.isConnected)s.focus({preventScroll:true})}
function cselLabel(sel){const l=sel.getAttribute('aria-label');if(l)return l;const lab=sel.closest('label');if(!lab)return '';let t='';for(const n of lab.childNodes){if(n===sel)break;t+=n.textContent}return t.trim()}
function cselOpen(sel){
 if(!sel||sel.disabled||sel.multiple)return;if(CSEL.el)cselClose(false);
 const label=cselLabel(sel),many=sel.options.length>12,rows=[];
 for(const n of sel.children){if(n.tagName==='OPTGROUP'){rows.push({g:n.label});for(const o of n.children)rows.push({o})}else if(n.tagName==='OPTION')rows.push({o:n})}
 const w=document.createElement('div'),pop=innerWidth>=700;w.className='csel'+(pop?' pop':'');
 w.innerHTML=`<div class="cselBack"></div><div class="cselBox" role="dialog" aria-label="${esc(label||'Choose')}">${!pop&&label?`<div class="cselHead"><b>${esc(label)}</b><button type="button" class="iconBtn quiet cselX" aria-label="Close">${icon('close')}</button></div>`:''}
  ${many?`<label class="cselFind">${icon('search')}<input type="search" placeholder="Search" aria-label="Search ${esc(label)}" autocomplete="off"></label>`:''}
  <div class="cselList" role="listbox">${rows.map(r=>r.g!=null?`<div class="cselGroup" role="presentation">${esc(r.g)}</div>`:`<button type="button" role="option" class="cselOpt${r.o.selected?' on':''}" data-i="${r.o.index}" aria-selected="${r.o.selected}" ${r.o.disabled?'disabled':''}><span>${esc(r.o.textContent)}</span></button>`).join('')}</div></div>`;
 document.body.appendChild(w);CSEL.el=w;CSEL.sel=sel;
 const box=w.querySelector('.cselBox'),list=w.querySelector('.cselList');
 if(pop){const r=sel.getBoundingClientRect(),below=innerHeight-r.bottom-12,above=r.top-12,up=below<220&&above>below;
  box.style.minWidth=Math.max(r.width,180)+'px';box.style.maxWidth=Math.min(420,innerWidth-24)+'px';box.style.maxHeight=Math.min(420,up?above:below)+'px';
  box.style.left=Math.min(Math.max(12,r.left),innerWidth-Math.max(r.width,180)-12)+'px';if(up)box.style.bottom=(innerHeight-r.top+4)+'px';else box.style.top=(r.bottom+4)+'px'}
 const on=list.querySelector('.on');if(on)on.scrollIntoView({block:'center'});
 const pick=i=>{if(sel.selectedIndex!==i){sel.selectedIndex=i;sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}))}cselClose()};
 w.onclick=e=>{const o=e.target.closest('.cselOpt');if(o&&!o.disabled)return pick(+o.dataset.i);if(e.target.closest('.cselBack,.cselX'))cselClose()};
 const find=w.querySelector('.cselFind input');
 if(find){find.oninput=()=>{const q=find.value.trim().toLowerCase();let g=null,any=false;for(const el of list.children){if(el.classList.contains('cselGroup')){if(g)g.hidden=!any;g=el;any=false;continue}const hit=!q||el.textContent.toLowerCase().includes(q);el.hidden=!hit;if(hit)any=true}if(g)g.hidden=!any};if(pop)find.focus({preventScroll:true})}
 (find&&pop?null:(on||list.querySelector('.cselOpt:not([disabled])')))?.focus({preventScroll:true});
 w.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cselClose();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const opts=[...list.querySelectorAll('.cselOpt:not([hidden]):not([disabled])')],k=opts.indexOf(document.activeElement);opts[k<0?0:clamp(k+(e.key==='ArrowDown'?1:-1),0,opts.length-1)]?.focus()}
  if(e.key==='Tab'){e.preventDefault()}};
}
if(document.addEventListener)document.addEventListener('mousedown',e=>{const s=e.target.closest?.('select');if(!s||s.multiple||s.disabled)return;e.preventDefault();cselOpen(s)},true);
if(document.addEventListener)document.addEventListener('touchend',e=>{const s=e.target.closest?.('select');if(!s||s.multiple||s.disabled||!e.cancelable)return;e.preventDefault();cselOpen(s)},{capture:true,passive:false});
if(document.addEventListener)document.addEventListener('click',e=>{const l=e.target.closest?.('label');if(!l||e.target.closest('select,input,button,textarea'))return;const c=l.control||l.querySelector('select');if(c?.tagName==='SELECT'&&!c.disabled){e.preventDefault();cselOpen(c)}},true);
if(document.addEventListener)document.addEventListener('keydown',e=>{const s=e.target;if(s?.tagName!=='SELECT'||CSEL.el)return;if(e.key==='Enter'||e.key===' '||e.key==='F4'||e.altKey&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();cselOpen(s)}},true);
if(typeof addEventListener==='function')addEventListener('resize',()=>{if(CSEL.el&&CSEL.el.classList.contains('pop'))cselClose(false)});
function homeV(){
 const live=B?.live,s=typeof myStats==='function'?myStats():null,pr=s?.practice,rec=[];
 if(pr&&pr.w+pr.l+pr.d)rec.push(`<span title="Against the computer">${icon('swords')}<b>${pr.w}–${pr.l}</b></span>`);
 if(typeof myTitle==='function'&&myTitle())rec.unshift(`<span class="titleTag" title="Your title">${esc(titleOf(myTitle()))}</span>`);
 const real=Math.max(1,battleTeam().length),fmt=`${FMT[Math.min(cfg.fmt,real)]} · ${real}v${real} · ${{easy:'Easy',normal:'Normal',hard:'Hard'}[cfg.diff]||''}`;
 const where=live?`${esc(B.S.sides[B.me].name)} vs ${esc(B.S.sides[1-B.me].name)}`:esc(FIELDS[cfg.start].n);
 return `<div class="hm">
 <section class="hmHero">${sunset()}
  ${live?`<span class="hmChip live"><i></i>Battle in progress</span>`:`<button type="button" class="hmChip" id="hmSetup" aria-label="Battle setup: ${fmt}">${icon('rules')}<span>${fmt}</span></button>`}
  <div class="hmText">
   <h1>${live?'Turn '+B.S.turn:'Battle'}</h1>
   <p>${where}</p>
   ${rec.length&&!live?`<div class="hmRec">${rec.join('')}</div>`:''}
  </div>
  <div class="hmArt">${mascot()}</div>
  <div class="hmBtns">${live?`<button id="resume" class="pri">${icon('play')}<span>Resume battle</span></button>`
   :`<button id="playAI" class="pri">${icon('play')}<span>Play vs ${esc(cfg.rival||'Rival')}</span></button><button type="button" class="hmFriend" data-go2="online" aria-label="Battle a friend" title="Battle a friend">${icon('friends')}</button>`}</div>
 </section>
 <section class="hmModes" aria-label="Game modes">${homeModes()}</section>
 ${homeStats()}
 ${homeRecent()}
 </div>`
}
// Home's game modes: today's puzzle as the big card, then the other four with their progress.
function homeModes(){const run=typeof runGet==='function'?runGet():{},dy=typeof dailyMine==='function'?dailyMine():null,st=typeof dStreak==='function'?dStreak():0,
 cups=typeof cupsNearby==='function'&&NET.status!=='off'?cupsNearby().filter(c=>c.st==='open').length:0,inCup=typeof CUP!=='undefined'&&!!CUP.id,
 runOn=run.phase&&!['none','over','won'].includes(run.phase),stage=runOn?(run.stage|0):-1,
 df=typeof DRAFTM!=='undefined'&&DRAFTM.st&&DRAFTM.st.vs==='net'?DRAFTM.st:null,dfMe=!!df&&(dfBanned(df)?dfTurn(df)===df.me&&dfTotal(df)<df.n*2:!df.bans[df.me].length),
 cupReady=inCup&&typeof cupMatch==='function'&&!!cupMatch(cupMine()||{pl:[]}),
 mem=typeof rvMem==='function'?rvMem():{},beat=typeof RIVALS!=='undefined'?RIVALS.filter(r=>mem[r.id]?.w>0).length:0,nR=typeof RIVALS!=='undefined'?RIVALS.length:6,tro=typeof myTrophies==='function'?myTrophies().length:0,
 qz=typeof rqBest==='function'?rqBest():{best:0,plays:0};
 const pips=(n,on,cur=-1)=>`<span class="hmPips" aria-hidden="true">${Array.from({length:n},(_,i)=>`<i class="${i===cur?'cur':i<on?'on':''}"></i>`).join('')}</span>`;
 const tile=(k,ic,n,sub,extra='',cls='')=>`<button type="button" class="hmMode m-${k} ${cls}" data-mode="${k}"><span class="modeIco">${icon(ic)}</span><span class="hmModeT"><b>${n}</b><small>${sub}</small></span>${extra}</button>`;
 const dayLeft=()=>{const d=new Date(),m=new Date(d);m.setHours(24,0,0,0);const h=Math.floor((m-d)/36e5),mi=Math.floor((m-d)%36e5/6e4);return h?h+' h '+mi+' min':mi+' min'};
 return `<button type="button" class="hmDaily m-daily${dy?.ok?' done':''}" data-mode="daily"><span class="modeIco">${icon('puzzle')}</span><span class="hmModeT"><small class="micro">Daily Rift${st?` · 🔥 ${st}`:''}</small><b>${dy?.ok?'Solved today':'Win in 2 turns'}</b><small>${dy?.ok?'Next puzzle in '+dayLeft():dy?.n?dy.n+' tr'+(dy.n===1?'y':'ies')+' so far':'A new puzzle every day'}</small></span>${dy?.ok?`<span class="hmTick">${icon('shield')}</span>`:icon('arrow')}</button>
 <div class="hmGrid">
  ${tile('run','spiral','Rift Run',run.phase==='reward'?`Stage ${stage+1} cleared`:run.phase==='pick'?'Pick your team':runOn?`Stage ${stage+1} of 7`:run.best?`Best ${run.best}/7`:'7 battles',pips(7,runOn?stage+(run.phase==="reward"?1:0):(run.best|0),run.phase==="reward"?stage+1:stage),runOn?'on':'')}
  ${(()=>{const tw=typeof towerGet==='function'?towerGet():{},twOn=tw.phase==='ready'||tw.phase==='boon';return tile('tower','tower','Rift Tower',twOn?`On floor ${tw.floor|0}`:tw.best?`Best floor ${tw.best}`:'Endless climb','',twOn?'on':'');})()}
  ${tile('rivals','swords','Rivals',beat?`${beat} of ${nR} beaten`:`${nR} trainers`,pips(nR,beat))}
  ${tile('draft','grid','Draft',df?(dfMe?'Your pick!':'Drafting…'):'Ban & pick','',df?'on new':'')}
  ${tile('cup','cup','Rift Cup',inCup?(cupReady?'Match ready':'You’re in a cup'):cups?`${cups} open nearby`:tro?`${tro} troph${tro===1?'y':'ies'}`:'Wi-Fi bracket','',inCup||cups?'on':'')}
  ${tile('quiz','quiz','Rift Quiz',qz.plays?`Best ${qz.best}/10`:'Guess the Pokémon','',qz.best>=8?'on':'')}
 </div>`}
// Your numbers across every battle on this device, newest last.
function homeStats(){const l=typeof myBattles==='function'?myBattles():[];if(!l.length)return '';
 // Totals from the full record (the same numbers as the profile); the streak from the latest battles.
 const st=typeof myStats==='function'?myStats():null,w=st?st.wins+st.practice.w:l.filter(x=>x.result==='win').length,ls_=st?st.losses+st.practice.l:l.filter(x=>x.result==='loss').length,n=st?w+ls_+st.draws+st.practice.d:l.length,pct=w+ls_?Math.round(w*100/(w+ls_)):0;
 let run=0;for(let i=l.length-1;i>=0&&l[i].result==='win';i--)run++;
 const tro=typeof myTrophies==='function'?myTrophies().length:0;
 const box=(v,lab,cls='')=>`<div class="hmStat ${cls}"><b>${v}</b><small>${lab}</small></div>`;
 return `<section class="hmStats" aria-label="Your numbers">${box(pct+'%','Win rate',pct>=50?'good':'')}${box(n,'Battles')}${box(run,'Win streak',run>1?'hot':'')}${box(tro,'Trophies',tro?'gold':'')}</section>`}
// The last three battles: tap one for its details (and replay).
function homeRecent(){const h=typeof myHistory==='function'?myHistory(3):[];if(!h.length)return '';
 return `<section class="hmRecent"><div class="hmHead"><h3>Recent battles</h3><button type="button" class="quiet" data-go2="account">See all</button></div>
 <div class="hmRows">${h.map((x,i)=>{const r=x.result==='win'?'W':x.result==='loss'?'L':'D';return `<button type="button" class="hmRow ${x.result}" data-hmhi="${i}" aria-label="Battle details: ${x.result==='win'?'won':x.result==='loss'?'lost':'draw'} against ${esc(x.opp)}"><span class="hmRes">${r}</span><span class="hmRowT"><b>${esc(x.opp)}</b><small>${esc(x.md||(x.kind==='rival'?'Practice':'Nearby player'))} · ${ago(x.at)}</small></span><span class="hmRowTeam">${tinyTeam((x.mine||[]).slice(0,3))}</span>${icon('arrow')}</button>`}).join('')}</div></section>`}
// Battle setup from Home: format, difficulty, team size, level and playback, applied as they are tapped.
function quickSetup(){const lv=[...new Set([5,25,50,75,100,cfg.lvl])].sort((a,b)=>a-b).slice(-6);
 modal(`<div class="qsSheet"><h3 class="teamsH">Battle setup</h3>
  ${segControl('Format','fmt',[[1,'Single'],[2,'Double'],[3,'Triple']])}${segControl('Difficulty','diff',[['easy','Easy'],['normal','Normal'],['hard','Hard']])}
  ${segControl('Team size','size',[1,2,3,4,5,6].map(n=>[n,n]))}${segControl('Level','lvl',lv.map(n=>[n,n]))}${segControl('Playback','speed',[[1.6,'Slow'],[1,'Normal'],[.5,'Fast'],[.15,'Instant']])}
  <div class="teamListTools"><button type="button" data-qsgo="rules">${icon('rules')}<span>All rules</span></button><button type="button" class="pri" id="mclose">Done</button></div></div>`,()=>{
  $('#modalc').querySelector('.qsSheet').onclick=e=>{const b=e.target.closest('[data-seg]');if(b){const k=b.dataset.seg;cfg[k]=['diff','narr'].includes(k)?b.dataset.v:+b.dataset.v;const f0=cfg.fmt,z0=cfg.size;fmtFit(k);save();render();
    if(f0!==cfg.fmt||z0!==cfg.size)for(const [kk,vv] of [['fmt',cfg.fmt],['size',cfg.size]])$('#modalc').querySelectorAll(`[data-seg="${kk}"]`).forEach(x=>{const on=+x.dataset.v===vv;x.classList.toggle('on',on);x.setAttribute('aria-checked',on)});
    b.parentElement.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-checked',on)});return}
   if(e.target.closest('[data-qsgo]')){closeAllModals();go('rules')}}})}
// One tile per type. Defence shows a mark for each active Pokémon, attack shows which of your move types hit it hard.
function coverage(tab='def'){
 // The Pokémon that will battle; abilities (Levitate, Flash Fire…) and an Air Balloon count, as in More → Team coverage.
 const active=battleTeam(),hit=(t,b)=>typeof tcDef==='function'?tcDef(t,b):eff(t,b.ty);
 const attacks=new Set(active.flatMap(b=>b.mv.map(i=>MV[i]).filter(m=>m.c!=='X'&&!m.e.fixed&&!m.e.counter).map(m=>m.t)));
 const rows=TY.map((_,t)=>{const marks=active.map(b=>({b,x:hit(t,b)}));
  return {t,marks,weak:marks.filter(m=>m.x>1).length,resist:marks.filter(m=>m.x<1).length,hits:[...attacks].filter(k=>eff(k,[t])>1)}});
 const danger=rows.filter(r=>r.weak>1&&r.weak>=r.resist).sort((a,b)=>b.weak-a.weak||a.resist-b.resist),gaps=rows.filter(r=>!r.hits.length);
 const summary=(label,list,none)=>`<div class="covLine"><span class="micro">${label}</span><span class="chips">${list.map(r=>tchip(r.t)).join('')||`<span class="sm">${none}</span>`}</span></div>`;
 const order=r=>r.marks.map(m=>m.x).sort((a,b)=>b-a);
 const def=r=>`<div class="cov${r.weak>1&&r.weak>=r.resist?' risk':''}" title="${r.weak} weak, ${r.resist} resist">${tchip(r.t)}<span class="marks" role="img" aria-label="${r.weak} weak, ${r.resist} resist">${order(r).map(x=>`<i class="${x>1?'bad':x<1?'good':''}"></i>`).join('')}</span></div>`;
 const atk=r=>`<div class="cov${r.hits.length?'':' risk'}">${tchip(r.t)}<small>${r.hits.length?r.hits.map(k=>TY[k]).join(', '):'No strong attack'}</small></div>`;
 modal(`<div class="sectionHead sheetHead"><h2>Type coverage</h2><button id="mclose">Close</button></div>
 ${tab==='def'?summary('Watch out for',danger,'No shared weakness. Well balanced!'):summary('No strong attack against',gaps,'You can hit every type hard.')}
 <div class="seg" role="tablist">${[['def','Defending'],['atk','Attacking']].map(([k,n])=>`<button role="tab" data-cov="${k}" aria-selected="${k===tab}" class="${k===tab?'on':''}">${n}</button>`).join('')}</div>
 <p class="sm mute covHelp">${tab==='def'?'One mark per active Pokémon: <span class="nb"><i class="key bad"></i> weak</span> <span class="nb"><i class="key"></i> normal</span> <span class="nb"><i class="key good"></i> resists</span>':'Your move types that hit each type hard.'}</p>
 <div class="covGrid ${tab}">${rows.map(tab==='def'?def:atk).join('')}</div>`,()=>document.querySelectorAll('[data-cov]').forEach(b=>b.onclick=()=>coverage(b.dataset.cov)))
}
function bindHome(){const q=$('#hmSetup');if(q)q.onclick=quickSetup;const h=typeof myHistory==='function'?myHistory(3):[];document.querySelectorAll('[data-hmhi]').forEach(b=>b.onclick=()=>battleSheet(h[+b.dataset.hmhi],null))}


// Undo keeps the last 30 changes, so Default or Random twice in a row can still go back to the team as built.
let teamHist=[],teamTab='build';
function rememberTeam(){teamHist.push({team:JSON.parse(JSON.stringify(team)),sel});if(teamHist.length>30)teamHist.shift()}
function commitTeam(){save();render()}
// The official one-line description of a move, or a summary built from its effects if there is none.
function moveHint(m){
 if(m.d)return m.d;const e=m.e,details=[];
 if(m.pr)details.push('Priority '+(m.pr>0?'+':'')+m.pr);
 if(e.st)details.push(e.st[1]+'% '+({brn:'burn',par:'paralysis',slp:'sleep',frz:'freeze',psn:'poison',tox:'bad poison'})[e.st[0]]);
 if(e.fl)details.push(e.fl+'% flinch');
 if(e.hc)details.push('High critical-hit rate');
 for(const [changes,who,chance] of [[e.sb,'Self',e.sc],[e.tb,'Foe',e.tc]]){
  if(changes)details.push((chance&&chance<100?chance+'% ':'')+who+' '+Object.entries(changes).map(([k,v])=>k.toUpperCase()+' '+(v>0?'+':'')+v).join(', '));
 }
 if(e.dr)details.push('Drains '+Math.round(e.dr*100)+'%');
 if(e.rc)details.push(Math.round(e.rc*100)+'% recoil');
 if(e.hl)details.push('Restores '+Math.round(e.hl*100)+'% HP');
 if(e.hz)details.push('Entry hazard');
 if(e.piv)details.push('User switches out');
 if(e.pro)details.push('Blocks incoming attacks');
 if(e.two)details.push('Two turns');
 if(e.rest)details.push('Recharge');
 if(e.multi)details.push((Array.isArray(e.multi)?e.multi.join('–'):e.multi)+' hits');
 if(e.wx)details.push(WN[e.wx]);if(e.tr)details.push(TN[e.tr]);
 if(e.tw)details.push('Boosts team speed');
 if(e.room)details.push('Slower Pokémon act first');
 if(e.scr)details.push('Reduces incoming damage');
 if(e.explode)details.push('User faints');
 if(e.copy)details.push('Copies the opponent');
 return details.join(' · ');
}
const moveLine=m=>(m.c==='X'?'Status':(m.c==='P'?'Physical':'Special')+' · '+(m.p||'—')+' power')+' · '+(m.a?m.a+'% acc.':'Always hits')+' · '+m.pp+' PP';
// A phone's keyboard would cover the list, so only a mouse user starts in the search box.
const searchFocus=q=>{if(!globalThis.matchMedia?.('(pointer:coarse)').matches)$(q).focus()};
// Change a move. Filters are tap chips, like the Pokémon picker: the types this Pokémon can learn, the move class and the order.
// The order is remembered between windows; type and class start fresh for each Pokémon.
let MVF_ORDER='name';
function pickMove(index){
 const b=team[sel],s=SP[b.sp],old=MV[b.mv[index]],F={t:-1,c:''};
 const types=[...new Set(s.learn.map(i=>MV[i].t).filter(t=>t>=0))].sort((x,y)=>x-y);
 modal(`<div class="sectionHead sheetHead"><h2>Change move <small>${esc(old.n)}</small></h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <input type="search" id="moveq" placeholder="Search moves" aria-label="Search moves">
 <div class="mvFilt"><div class="pkRow" id="mvTypes" role="group" aria-label="Move type"></div>
 <div class="mvSegs"><div class="segBtns mvCls" role="radiogroup" aria-label="Move class" id="mvCls"></div><div class="segBtns mvOrd" role="radiogroup" aria-label="Sort moves" id="mvOrd"></div></div></div>
 <p class="sm mute" id="movecount" aria-live="polite"></p><div id="movelist"></div>`);
 function update(){
  const q=$('#moveq').value.toLowerCase().replace(/[^a-z0-9]/g,''),t=F.t,c=F.c,order=MVF_ORDER;
  const r=$('#mvTypes'),x=r.scrollLeft,chip=(v,on,label,style='')=>`<button type="button" data-mvt="${v}" class="${on?'on':''}" aria-pressed="${on}" ${style}>${label}</button>`;
  r.innerHTML=chip(-1,t<0,'All types')+types.map(i=>chip(i,t===i,TY[i],`style="--type:${TC[i]}" data-info="y:${i}"`)).join('');r.scrollLeft=x;
  const seg=(attr,v,on,html,label)=>`<button type="button" role="radio" ${attr}="${v}" class="${on?'on':''}" aria-checked="${on}"${label?` aria-label="${label}" title="${label}"`:''}>${html}</button>`;
  $('#mvCls').innerHTML=seg('data-mvc','',!c,'All')+[['P','Physical'],['S','Special'],['X','Status']].map(([k,n])=>seg('data-mvc',k,c===k,`${catIcon(k)}<span>${n}</span>`,n)).join('');
  $('#mvOrd').innerHTML=[['name','A–Z'],['power','Power'],['pp','PP']].map(([k,n])=>seg('data-mvo',k,order===k,n)).join('');
  const moves=s.learn.map(i=>MV[i]).filter(m=>m.key.includes(q)&&(t<0||m.t===t)&&(!c||m.c===c));
  if(order!=='name'){const k=order==='pp'?'pp':'p';moves.sort((a,b)=>b[k]-a[k])}
  $('#movecount').textContent=moves.length+' moves';
  $('#movelist').innerHTML=moves.map(m=>`<button data-learn="${m.id}" ${b.mv.includes(m.id)?'disabled':''}><span>${tchip(m.t)}</span><span><b>${esc(m.n)}${b.mv.includes(m.id)?' · Equipped':''}</b><small>${moveLine(m)}</small><small>${esc(moveHint(m))}</small></span></button>`).join('')||'<p>Try another search or filter.</p>';
  $('#movelist').scrollTop=0;
 }
 $('#moveq').oninput=update;
 $('#modalc .mvFilt').onclick=e=>{const k=e.target.closest('[data-mvt],[data-mvc],[data-mvo]');if(!k)return;if(k.dataset.mvt!=null)F.t=+k.dataset.mvt;else if(k.dataset.mvc!=null)F.c=k.dataset.mvc;else MVF_ORDER=k.dataset.mvo;update()};
 $('#movelist').onclick=e=>{const button=e.target.closest('[data-learn]');if(!button||button.disabled)return;rememberTeam();b.mv[index]=+button.dataset.learn;closeModal();commitTeam()};
 update();searchFocus('#moveq');
}
function teamV(){
 const b=team[sel],sp=SP[b.sp],st=calcStats(b,cfg.lvl);
 const opt=(arr,val)=>arr.map(([k,n])=>`<option value="${k}" ${k===val?'selected':''}>${esc(n)}</option>`).join('');
 const nature=Object.entries(NATURES).map(([name,[a,b]])=>[name,name+(a===b?' · Neutral':' +'+SN[a]+' −'+SN[b])]);
 return `<div class="sectionHead topHead"><h2>Team builder</h2><div class="row">
 <button id="tUndo" class="iconBtn" aria-label="Undo" title="Undo" ${teamHist.length?'':'disabled'}>${icon('undo')}</button><button id="tReset" class="iconBtn" aria-label="Default team" title="Default team">${icon('ball')}</button><button id="tRand" class="iconBtn" aria-label="Random team" title="Random team">${icon('dice')}</button></div></div>
 ${teamBarV()}
 <div class="slots editing">${team.map((x,i)=>squadCard(x,i,true)).join('')}</div>
 <section class="monHero" style="--t1:${TC[b.ty[0]]};--t2:${TC[b.ty[1]??b.ty[0]]}">
  <div class="mhArt">${sprite(b,false,false,true)}</div>
  <div class="mhInfo"><span class="mhKicker">Slot ${sel+1} · #${String(sp.dex).padStart(4,'0')}</span>
   <h2>${esc(sp.n)}${b.shiny?'<i class="shinyMark" title="Shiny">✦</i>':''}</h2>
   <span class="chips">${b.ty.map(tchip).join('')}</span><span class="mhRole" id="roleText">${esc(roleOf(b))}</span></div>
  <div class="mhActions">
   <button class="pri" id="browseDex">${icon('search')}<span>Change<span class="long"> Pokémon</span></span></button>
   ${canShine(b)?`<button id="tShiny" class="mhShiny${b.shiny?' on':''}" aria-pressed="${!!b.shiny}">${icon('sparkle')}<span>Shiny</span></button>`:''}
   <label class="mhSlot"><span>Move to</span><select id="swap" aria-label="Move to team slot">${opt(team.map((x,i)=>[i,'Slot '+(i+1)]),sel)}</select></label>
  </div>
 </section>
 <div class="teamTabs" role="tablist" aria-label="Sections" style="--type:${TC[b.ty[0]]}">${[['build','Build'],['moves','Moves'],['stats','Stats'],['dex','Pokédex']].map(([k,n])=>`<button type="button" role="tab" data-ttab="${k}" aria-selected="${teamTab===k}">${n}</button>`).join('')}</div>
 <div class="teamBody" data-tab="${teamTab}">
 ${dexCard(sp,'data-tsec="dex"')}
 <div class="grid g2 editGrid" style="--type:${TC[b.ty[0]]}"><div class="buildCol">
 <section class="card bCard" data-tsec="build"><div class="bHead"><h3>Build</h3></div><div class="form">
 <label>Nickname<input data-f="nick" maxlength="40" value="${esc(b.nick)}"></label>
 ${sp.gr>0&&sp.gr<8?`<label>Gender<select data-f="g">${opt([['M','Male ♂'],['F','Female ♀']],b.g||'M')}</select></label>`:`<label>Gender<select disabled><option>${sp.gr<0?'Genderless':sp.gr>=8?'Female only':'Male only'}</option></select></label>`}
 <label>Held item<select data-f="it"><option value="none" ${b.it==='none'?'selected':''}>None</option>${ITEM_GROUPS.map(([g,ks])=>`<optgroup label="${g}">${ks.map(k=>`<option value="${k}" ${k===b.it?'selected':''}>${itemIcon(k)}<span>${esc(itemName(b,k))}</span></option>`).join('')}</optgroup>`).join('')}</select></label>
 <label>Ability<select data-f="ab">${opt(sp.abs.map(k=>[k,AB[k][0]+(k==='pk_'+sp.hidden?' (hidden)':'')+(allyOnly.has(k.slice(3))?' · Doubles/Triples':noBattle.has(k.slice(3))?' · No battle effect':!working.has(k.slice(3))?' · No effect':'')]),b.ab)}</select></label></div>
 <div class="bInfo">
  <div class="bTile" id="abilityText"><span class="bIco">${icon('sparkle')}</span><span><small>Ability</small><b>${esc(AB[b.ab][0])}</b><em>${esc(AB[b.ab][1])}</em></span></div>
  <div class="bTile itemNote" data-info="i:${b.it}"><span class="bIco">${itemIcon(b.it)||icon('shield')}</span><span><small>Held item</small><b>${esc(itemName(b))}</b><em>${esc(IT[b.it][1])}</em></span></div>
 </div></section>
 <section class="card bCard" data-tsec="moves"><div class="bHead"><h3>Moves</h3><small class="mvCan">${sp.learn.length} it can learn</small><button id="coverage" class="quiet">${icon('shield')}Type coverage</button><button id="tCalc" class="quiet">${icon('calc')}Damage</button></div>
 <div class="moveEdit">${b.mv.map((id,i)=>{const m=MV[id];return `<button class="mvb" style="--type:${TC[m.t]}" data-mv="${i}" data-info="m:${id}" aria-label="Change ${esc(m.n)}"><span class="attackTitle"><b>${esc(m.n)}</b>${icon('edit')}</span>
 <span class="attackMeta">${tchip(m.t)}${catIcon(m.c)}<small class="pp">${m.pp} PP</small></span><small class="attackNums"><span>Power ${m.p||'—'}</span><span>Acc. ${m.a?m.a+'%':'—'}</span></small>${moveHint(m)?`<small class="reach">${esc(moveHint(m))}</small>`:''}</button>`}).join('')}</div>
 </section></div>
 <section class="card bCard" data-tsec="stats"><div class="bHead"><h3>Stats</h3><small>Lv. ${cfg.lvl}</small><button id="restoreBuild" class="quiet" title="Restores this Pokémon’s preset, including its moves and training">${icon('undo')}Reset build</button></div>
 <div class="form"><label>Nature<select data-f="nature">${opt(nature,natureName(b))}</select></label>
 <div class="fieldBox evBox"><span>EVs used</span><b id="evUsed" role="status">${b.ev.reduce((a,c)=>a+c,0)} / 510</b><i class="evBar"><i id="evBar" style="width:${b.ev.reduce((a,c)=>a+c,0)/5.1}%"></i></i><button id="clearEV">Clear</button></div></div>
 <div class="evQuick"><span>Quick training</span><button type="button" class="quiet" id="tSpeed">${icon('speed')}Speed list</button><div>${TRAIN_SETS.map(([k,n])=>`<button type="button" data-train="${k}" class="${trainIs(b,k)?'on':''}" aria-pressed="${trainIs(b,k)}">${n}</button>`).join('')}</div></div>
 <div class="stHead" aria-hidden="true"><span></span><span>Base</span><span>EV</span><span>IV</span><span>Total</span></div>
 ${SN.map((n,i)=>{const up=b.nat[0]!==b.nat[1]&&b.nat[0]===i,down=b.nat[0]!==b.nat[1]&&b.nat[1]===i;return `<div class="stRow${up?' up':down?' down':''}"><b class="stName">${n}${up?'<i title="Raised by nature">▲</i>':down?'<i title="Lowered by nature">▼</i>':''}</b>${['bs','ev','iv'].map((k,j)=>`<input type="number" inputmode="numeric" aria-label="${n} ${['base','EV','IV'][j]}" min="${j===0?1:0}" max="${[255,252,31][j]}" data-${k}="${i}" value="${b[k][i]}">`).join('')}<b class="stTotal" data-total="${i}">${st[i]}</b><span class="statTrack"><i style="width:${Math.min(100,st[i]/(cfg.lvl*5+40)*100)}%" data-meter="${i}"></i></span></div>`}).join('')}
 <div class="form"><label>Primary type<select data-f="ty0">${opt(TY.map((t,i)=>[i,t]),b.ty[0])}</select></label>
 <label>Secondary type<select data-f="ty1">${opt([[-1,'None'],...TY.map((t,i)=>[i,t]).filter(([i])=>i!==b.ty[0])],b.ty[1]??-1)}</select></label></div>
</section></div></div>`
}
function bindTeam(){
 const b=team[sel];
 // Phone tabs: one section at a time. The choice stays while you switch Pokémon.
 document.querySelectorAll('[data-ttab]').forEach(e=>e.onclick=()=>{teamTab=e.dataset.ttab;const body=$('.teamBody');if(body)body.dataset.tab=teamTab;document.querySelectorAll('[data-ttab]').forEach(x=>x.setAttribute('aria-selected',x===e));const t=$('.teamTabs');if(t&&t.getBoundingClientRect().top<20)t.scrollIntoView({block:'start'})});
 document.querySelectorAll('[data-slot]').forEach(e=>e.onclick=()=>{sel=+e.dataset.slot;render()});
 document.querySelectorAll('[data-mv]').forEach(e=>e.onclick=()=>pickMove(+e.dataset.mv));
 $('#swap').onchange=e=>{rememberTeam();const i=+e.target.value;[team[sel],team[i]]=[team[i],team[sel]];sel=i;commitTeam()};
 $('#browseDex').onclick=showDex;if($('#tShiny'))$('#tShiny').onclick=()=>{rememberTeam();b.shiny=!b.shiny;commitTeam()};$('#coverage').onclick=()=>{if(typeof TCV!=='undefined'){TCV.src='mine';TCV.out=null}openMode('team')};
 $('#tCalc').onclick=()=>openCalc(b,0,sel);$('#tSpeed').onclick=()=>{SPD.i=sel;SPD.aim=null;openMode('speed')};
 document.querySelectorAll('[data-train]').forEach(e=>e.onclick=()=>{rememberTeam();const t=trainFor(e.dataset.train,b);b.ev=[...t.ev];b.nat=[...t.nat];commitTeam()});
 bindTeamBar();$('#tUndo').onclick=()=>{const h=teamHist.pop();if(!h)return;team=h.team;sel=h.sel;commitTeam()};
 $('#tReset').onclick=()=>{rememberTeam();team=DEF_TEAM();commitTeam()};
 $('#tRand').onclick=()=>{rememberTeam();team=randomParty([]);commitTeam()};
 $('#restoreBuild').onclick=()=>{rememberTeam();team[sel]=presetFor(b)?guestBuild(presetFor(b)):build(b.sp);commitTeam()};
 $('#clearEV').onclick=()=>{rememberTeam();b.ev.fill(0);commitTeam()};
 document.querySelectorAll('select[data-f]').forEach(e=>e.onchange=()=>{
   rememberTeam();const f=e.dataset.f,v=e.value;
   if(f==='ty0'){b.ty[0]=+v;if(b.ty[1]===+v)b.ty.pop()}
   else if(f==='ty1')b.ty=+v<0?[b.ty[0]]:[b.ty[0],+v];
   else if(f==='nature')b.nat=[...NATURES[v]];else b[f]=v;
   commitTeam();
 });
 const nick=$('[data-f="nick"]');
 nick.onchange=()=>{rememberTeam();b.nick=nick.value.trim().slice(0,40)||SP[b.sp].n;nick.value=b.nick;{const sl=$('.slot.on');if(sl){sl.querySelector('b').innerHTML=(b.shiny?'<i class="shinyMark" title="Shiny">✦</i>':'')+esc(b.nick);sl.setAttribute('aria-label','Edit slot '+(sel+1)+', '+b.nick)}}save();$('#tUndo').disabled=false};
 for(const [k,max] of [['bs',255],['ev',252],['iv',31]])document.querySelectorAll('[data-'+k+']').forEach(e=>{
  e.onchange=()=>{
   rememberTeam();const i=+e.dataset[k],maxHere=k==='ev'?Math.min(max,510-b.ev.reduce((v,x,j)=>v+(j===i?0:x),0)):max;
   const capped=k==='ev'&&+e.value>maxHere;
   b[k][i]=clamp(Math.floor(Number(e.value)||0),k==='bs'?1:0,maxHere);e.value=b[k][i];
   const total=calcStats(b,cfg.lvl)[i];
   $('[data-total="'+i+'"]').textContent=total;$('[data-meter="'+i+'"]').style.width=Math.min(100,total/(cfg.lvl*5+40)*100)+'%';
   $('#roleText').textContent=roleOf(b);$('#evUsed').textContent=b.ev.reduce((a,x)=>a+x,0)+' / 510'+(capped?' max':'');$('#evBar').style.width=b.ev.reduce((a,x)=>a+x,0)/5.1+'%';
   $('#tUndo').disabled=false;save();
  };
 });
}


let kitOpen=false,rTab='battle';
// Rule switches and boxes. The advanced rules live in a window, so the same pieces are used there.
const ruleSw=(k,l,hint='')=>`<label class="ruleRow"><span><b>${l}</b>${hint?`<small>${hint}</small>`:''}</span><input type="checkbox" class="switch" data-c="${k}" ${cfg[k]?'checked':''}></label>`;
const ruleSel=(k,l,arr)=>`<label>${l}<select data-c="${k}">${arr.map(([v,n])=>`<option value="${v}" ${String(cfg[k])===String(v)?'selected':''}>${n}</option>`).join('')}</select></label>`;
const ADV_KEYS=['reveal','revealHard','leadFirst','crit','rolls','swRule','swCD','std'];
// Whether the rival announces its move under these rules: on Hard only when that was asked for.
const revealOn=c=>!!c.reveal&&(c.diff!=='hard'||!!c.revealHard);
// A short summary of the advanced rules for the card that opens them.
function advChips(){const c=(on,t)=>`<span class="advChip${on?' on':''}">${on?'':'<i>Off</i> '}${t}</span>`,sw=cfg.swRule==='none'||!cfg.swCD?'No switch limit':`Switch lock ${cfg.swCD} turn${cfg.swCD>1?'s':''} · ${cfg.swRule==='both'?'both trainers':'rival only'}`;
 return c(revealOn(cfg),'Rival announces moves')+(cfg.std?c(true,'Official stats'):'')+c(cfg.leadFirst,'Rival lead shown first')+c(cfg.crit,'Critical hits')+c(cfg.rolls,'Damage rolls')+`<span class="advChip on">${sw}</span>`}
function advRules(){const changed=ADV_KEYS.some(k=>cfg[k]!==DEF_CFG[k]);
 modal(`<div class="sectionHead sheetHead"><h2>Advanced rules</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="advBody"><div class="ruleGroup"><span class="segLabel">What you see</span>${ruleSw('reveal','Rival announces its move','Easy and Normal: shown under the battlefield before you choose')}${ruleSw('revealHard','Announce on Hard too','Off: a Hard rival keeps its plans to itself')}${ruleSw('leadFirst','Rival reveals its lead first','Singles: you see its first Pokémon before picking yours')}</div>
  <div class="ruleGroup"><span class="segLabel">Fair play</span>${ruleSw('std','Official stats only','Base stats and types changed in Team don’t count, for both trainers. Also in Wi-Fi battles you start')}</div>
  <div class="ruleGroup"><span class="segLabel">Damage</span>${ruleSw('crit','Critical hits','Some hits do 1.5× damage')}${ruleSw('rolls','Random damage rolls','Damage varies between 85% and 100%')}</div>
  <div class="ruleGroup"><span class="segLabel">Switching</span><p class="advHint">After switching in, a Pokémon must stay for this many turns before it can switch out again.</p><div class="form rForm two">${ruleSel('swRule','Switch limit for',[['rival','Rival only'],['both','Both trainers'],['none','Nobody']])}<label>Locked in for (turns)<input type="number" min="0" max="10" data-c="swCD" value="${cfg.swCD}" ${cfg.swRule==='none'?'disabled':''}></label></div></div></div>
 <div class="advFoot"><button type="button" id="advReset"${changed?'':' disabled'}>${icon('undo')}Defaults</button><button type="button" class="pri" id="advDone">Done</button></div>`,()=>{
  bindRuleInputs($('#modalc'),()=>{const r=$('#advReset');if(r)r.disabled=!ADV_KEYS.some(k=>cfg[k]!==DEF_CFG[k]);const cd=$('#modalc [data-c="swCD"]');if(cd)cd.disabled=cfg.swRule==='none'});$('#advDone').onclick=closeModal;
  $('#advReset').onclick=()=>{for(const k of ADV_KEYS)cfg[k]=DEF_CFG[k];save();advSumFill();rulesResetOn();advRules()}})}
function advSumFill(){const el=$('#rAdvSum');if(el)el.innerHTML=advChips()}
// Every rule box: save the new value straight away.
const kitText=k=>Object.entries(cleanBag(k||BAG_KIT,cfg.bag)).sort().join();
const rulesDefault=()=>Object.keys(DEF_CFG).every(k=>k==='me'||k==='rival'||JSON.stringify(cfg[k]??null)===JSON.stringify(DEF_CFG[k]??null))&&kitText(cfg.kit)===kitText();
// "Restore default rules" can be used as soon as a rule differs, without drawing the page again.
function rulesResetOn(){const b=$('#rReset');if(b)b.disabled=rulesDefault()}
function fmtFit(k){if(cfg.size<cfg.fmt){if(k==='size')cfg.fmt=Math.max(1,cfg.size);else cfg.size=cfg.fmt}}
function bindRuleInputs(root,after){root.querySelectorAll('[data-c]').forEach(e=>e.onchange=()=>{const k=e.dataset.c;let v=e.type==='checkbox'?e.checked:e.value;
  if(['lvl','every','swCD'].includes(k)&&String(e.value).trim()==='')v=cfg[k];
  if(['lvl','size','every','start','swCD','speed','fmt','bag'].includes(k))v=+v;if(k==='lvl')v=clamp(v|0,1,100);if(k==='every')v=clamp(v|0,1,20);if(k==='swCD')v=clamp(v|0,0,10);if(k==='me'||k==='rival')v=String(v).trim().slice(0,16)||DEF_CFG[k];
  if(e.type!=='checkbox'&&e.tagName!=='SELECT'&&String(e.value)!==String(v)&&!(k==='me'&&v===DEF_CFG.me))e.value=v;cfg[k]=v;fmtFit(k);save();if(k==='me')lobbyPresence();if(['fmt','size','rotate'].includes(k))render();
  if(ADV_KEYS.includes(k))advSumFill();if(k==='bag'){if(v&&!Object.keys(cfg.kit||{}).length){cfg.kit=null;save()}render()}rulesResetOn();after?.()})}
// Rules for the next battle: switches for on/off rules, button groups for small choices, dropdowns for the rest.
// ---------- groups and forms switches (rules and filters) ----------
// On means allowed (rules) or shown (filters). Filters also get "Regular Pokémon", the ones in no group.
const GROUP_N={};const groupCount=k=>GROUP_N[k]??=dex.filter(s=>k==='regular'?!spTags(s).length:spTags(s).includes(k)).length;
const groupList=reg=>(reg?[['regular','Regular Pokémon']]:[]).concat(SP_GROUPS);
const groupName=k=>groupList(1).find(g=>g[0]===k)?.[1]||k;
const toggleOff=(off,k)=>off.includes(k)?off.filter(x=>x!==k):[...off,k];
function groupSwitches(off,attr,reg=false){return `<div class="allowGrid">${groupList(reg).map(([k,l])=>{const on=!off.includes(k);return `<button type="button" class="allowChip${on?' on':''}" ${attr}="${k}" aria-pressed="${on}"><i aria-hidden="true"></i><span><b>${l}</b><small>${groupCount(k).toLocaleString('en')}</small></span></button>`}).join('')}</div>`}
// How many Pokémon (species and forms) the switches leave in.
const groupLeft=off=>off.length?dex.filter(s=>spAllowed(s,off)).length:dex.length;
// A window of the switches for a filter: get() and set(off) read and change its list; changes show at once.
function groupsModal(title,get,set,reg=true){const draw=()=>{const off=get(),n=groupLeft(off);$('#gmBody').innerHTML=`${groupSwitches(off,'data-gm',reg)}<div class="allowFoot"><span class="sm"><b>${n.toLocaleString('en')}</b> of ${dex.length.toLocaleString('en')} Pokémon</span><span class="row"><button type="button" data-gmall="1" ${off.length?'':'disabled'}>All</button><button type="button" data-gmall="0">None</button></span></div>`};
 modal(`<div class="sectionHead sheetHead"><h2>${title}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><div id="gmBody" class="gmBody"></div><button class="pri" id="gmDone" style="margin-top:12px;width:100%">Done</button>`,()=>{draw();
  $('#gmBody').onclick=e=>{const b=e.target.closest('[data-gm],[data-gmall]');if(!b)return;if(b.dataset.gm)set(toggleOff(get(),b.dataset.gm));else set(b.dataset.gmall==='1'?[]:groupList(reg).map(g=>g[0]));draw()};$('#gmDone').onclick=closeModal})}
const poolHint=()=>cfg.pool.length<2?'Pick 2 or more':cfg.pool.length+' of '+FIELDS.length;
function rulesV(){
 const sw=ruleSw,sel_=ruleSel,lv=[...new Set([5,25,50,75,100,cfg.lvl])].sort((a,b)=>a-b).slice(-6),rtab=(k,ic,l)=>`<button type="button" role="tab" data-rtab="${k}" aria-selected="${rTab===k}">${icon(ic)}<span>${l}</span></button>`;
 const head=(ic,t,sub='')=>`<div class="rHead"><span class="rIco">${icon(ic)}</span><div><h3>${t}</h3>${sub?`<small>${sub}</small>`:''}</div></div>`;
 const kit=cleanBag(cfg.kit||BAG_KIT,cfg.bag),packed=Object.values(kit).reduce((a,v)=>a+v,0);
 const bagIco=id=>`<img class="bagIco" src="art/items/bag/${id}.png" alt="" width="30" height="30">`;
 const groups=[['Medicine',id=>BAG[id][2]!=='x'&&!/Berry/.test(BAG[id][0])],['Berries',id=>/Berry/.test(BAG[id][0])],['Battle items',id=>BAG[id][2]==='x']];
 const bagList=()=>`<div class="bagEdit"><p class="sm mute">Up to 3 of each item.</p>${groups.map(([g,ok])=>`<span class="segLabel">${g}</span><div class="bagList">${Object.keys(BAG).filter(ok).map(id=>{const [name,desc]=BAG[id],c=kit[id]||0;
  return `<div class="bagItem${c?' has':''}" data-info="k:${id}">${bagIco(id)}<span><b>${esc(name)}</b><small>${esc(desc)}</small></span><div class="stepper"><button data-kit="${id}" data-n="${c-1}" aria-label="One less ${esc(name)}" ${c?'':'disabled'}>−</button><b aria-label="${c} packed">${c}</b><button data-kit="${id}" data-n="${c+1}" aria-label="One more ${esc(name)}" ${c<3&&packed<cfg.bag?'':'disabled'}>+</button></div></div>`}).join('')}</div>`).join('')}</div>`;
 return `<div class="pageHead pageHeadRow"><h2>Rules</h2><p class="mute">Wi-Fi battles use the challenger’s rules</p></div>
 <div class="rTabs" role="tablist" aria-label="Rule sections">${rtab('battle','swords','Battle')}${rtab('bag','bag','Bag')}${rtab('arena','arena','Arena')}</div>
 <div class="rulesLayout" id="rulesLayout" data-tab="${rTab}"><div class="rulesCol">
 <section class="card rCard rBattle">${head('swords','Battle')}
  <div class="rSegs">${segControl('Format','fmt',[[1,'Single'],[2,'Double'],[3,'Triple']])}${segControl('Difficulty','diff',[['easy','Easy'],['normal','Normal'],['hard','Hard']])}${segControl('Team size','size',[1,2,3,4,5,6].map(n=>[n,n]))}${segControl('Level','lvl',lv.map(n=>[n,n]))}${segControl('Playback','speed',[[1.6,'Slow'],[1,'Normal'],[.5,'Fast'],[.15,'Instant']])}${segControl('Commentary','narr',[['full','Full'],['short','Facts'],['off','Off']])}</div>
  <div class="ruleGroup feelRules"><span class="segLabel">This device</span><label class="ruleRow"><span><b>Hit sounds</b></span><input type="checkbox" class="switch" data-feel="sound" ${FEEL.sound?'checked':''}></label><label class="ruleRow"><span><b>Vibration</b><small>Critical hits &amp; knockouts</small></span><input type="checkbox" class="switch" data-feel="buzz" ${FEEL.buzz?'checked':''}></label><button type="button" class="setLink" id="rSettings">${icon('gear')} Volume, music and text size</button></div></section>
 <section class="card rCard rAllow">${head('ball','Allowed Pokémon','Off ones sit out')}${groupSwitches(cfg.ban,'data-ban')}${cfg.ban.length?`<div class="allowFoot"><span class="sm"><b>${cfg.ban.length}</b> switched off</span><button type="button" id="banAll">Allow all</button></div>`:''}</section>
 <section class="card rCard rNames">${head('friends','Trainers')}
  <div class="form rForm two"><label>Your trainer name<input data-c="me" maxlength="16" value="${cfg.me===DEF_CFG.me?'':esc(cfg.me)}" placeholder="${esc(typeof guestLabel==='function'?guestLabel():cfg.me)}"></label><label>Rival's name<input data-c="rival" maxlength="16" value="${esc(cfg.rival)}"></label></div></section>
 <button type="button" class="card rCard rAdv" id="rAdvOpen" aria-haspopup="dialog"><span class="rAdvTop"><span class="rHead"><span class="rIco">${icon('rules')}</span><span class="rAdvT"><b>Advanced rules</b><small>Move previews, damage and switching</small></span></span><span class="rAdvGo" aria-hidden="true">${icon('arrow')}</span></span><span class="advChips" id="rAdvSum">${advChips()}</span></button>
 </div><div class="rulesCol">
 <section class="card rCard rBag">${head('bag','Bag','Uses your turn')}
  ${segControl('Items per battle','bag',[[0,'None'],[4,'4'],[6,'6'],[8,'8']])}
  ${cfg.bag?`<button class="bagSum" id="kitFold" aria-expanded="${kitOpen}"><span class="bagChips">${Object.entries(kit).filter(([,c])=>c).map(([id,c])=>`<span class="bagChip" data-info="k:${id}" title="${esc(BAG[id][0])}">${bagIco(id)}${c>1?`<b>×${c}</b>`:''}</span>`).join('')||'<span class="mute sm">Nothing packed yet</span>'}</span><span class="bagCount"><b>${packed} / ${cfg.bag}</b><small>${kitOpen?'Done':'Edit'}</small></span></button>${kitOpen?bagList():''}`:''}</section>
 <section class="card rCard rArena">${head('arena','Shifting battlefield','Weather &amp; terrain')}
  ${sw('rotate','Change the arena automatically')}
  <div class="form rForm two"><label class="rDep" ${cfg.rotate?'':'inert'}>Turns between changes<input type="number" min="1" max="20" data-c="every" value="${cfg.every}"></label>${sel_('start',cfg.rotate?'Starting arena':'Arena',FIELDS.map((f,i)=>[i,f.n]))}</div>
  <div class="rDep" ${cfg.rotate?'':'inert'}>
  <div class="ruleGroup"><span class="segLabel">When the arena changes</span>${sw('clearHz','Clear entry hazards')}${sw('keepScreens','Keep screens, Tailwind and Trick Room')}</div>
  <div class="ruleGroup"><span class="segLabel">Rift</span>${sw('surge','Rift Surges','2-turn twists every few turns')}${sw('clock','Arenas follow the clock','Night &amp; seasons')}</div>
  <details class="fold rFold"><summary>Arenas that can appear <span class="mute">${poolHint()}</span></summary><p class="sm mute">Each is used once before the list refills, and never twice in a row.</p>
  <div class="arenaGrid">${FIELDS.map((f,i)=>`<label class="arenaChip" data-info="a:${i}" style="--a:${f.bg[0]};--b:${f.bg[2]}"><input type="checkbox" data-pool="${i}" ${cfg.pool.includes(i)?'checked':''}><span class="arenaThumb">${arenaPic(i)}</span><span><b>${esc(f.n)}</b><small>${[f.w&&WN[f.w],f.t&&TN[f.t]].filter(Boolean).join(' + ')||'Neutral'}</small></span></label>`).join('')}</div></details></div></section>
 </div></div>
 <div class="rulesFoot"><button id="rReset" ${rulesDefault()?'disabled':''}>${icon('undo')}Restore default rules</button></div>`}

// ---------- battle view ----------
function battleV(){
 if(!B)return '<p>No battle.</p>';
 return `<div class="bgrid"><section class="stage">
 <div class="turnHead">${B.replay?`<button class="quiet" id="bMenu" aria-label="Battle log">${icon('clock')}</button>`:`<button class="quiet" id="bMenu" aria-label="Battle menu">${icon('menu')}</button>`}<div class="turnName"><div class="turnLine"><h2 id="bTurn"></h2>${B.S.n>1?'<div class="sideBalls" id="sideBalls"></div>':''}</div><div id="bField" class="chips"></div></div><button class="quiet paceBtn" id="pace">${paceInner()}</button></div>
 <div class="arena n${B.S.n}" id="arena"><div class="sky" id="sky"></div>${arenaSlots()}<div class="banner" id="banner"></div></div>
 <div class="netNote" id="netNote" role="status" hidden></div><div class="caption" id="caption" aria-live="polite"></div><div id="announce"></div><div id="controls"></div></section>
 <aside class="battleAside" data-show="log"><div class="asideTabs"><button data-aside="log" aria-pressed="true">Turn by turn</button><button data-aside="dash" aria-pressed="false">Teams</button></div><div class="card storyCard"><div class="sectionHead"><h3>Turn by turn</h3><span class="micro">NEWEST FIRST</span></div><div class="story" id="story">${storyHTML()}</div></div><div class="card" id="dash"></div></aside></div>`
}
function paceName(){return ({'1.6':'Slow','1':'Normal','0.5':'Fast','0.15':'Instant'})[B.S.cfg.speed]||'Instant'}
// The speed button is a small pill: ½×, 1×, 2× or Max. The full name stays in its label and tooltip.
function paceInner(){const n=paceName();return `${icon('play')}<b>${({Slow:'½×',Normal:'1×',Fast:'2×',Instant:'Max'})[n]}</b>`}
function paceSet(el){if(!el)return;el.innerHTML=paceInner();el.setAttribute('aria-label','Playback speed: '+paceName());el.title='Playback speed: '+paceName()}
function fieldSurface(f){
 return `<svg viewBox="0 0 720 400" preserveAspectRatio="none" aria-hidden="true" class="fieldSurface">
 <defs>
 <radialGradient id="turf" cx="50%" cy="0%" r="95%"><stop stop-color="${f.bg[0]}"/><stop offset="1" stop-color="${f.bg[1]}"/></radialGradient>
 <pattern id="stands" width="23" height="13" patternUnits="userSpaceOnUse"><path d="M0 0h23v13H0Z" fill="#10152b"/><circle cx="4" cy="4" r="1.8" fill="${f.bg[2]}"/><circle cx="14" cy="8" r="1.5" fill="#d4e6ff"/><circle cx="20" cy="2" r="1.4" fill="#ffc28b"/></pattern>
 <linearGradient id="beam" x2=".2" y2="1"><stop stop-color="#edf7ff" stop-opacity=".42"/><stop offset="1" stop-color="#d4edff" stop-opacity="0"/></linearGradient>
 </defs>
 <path d="M0 100Q360 210 720 100v110H0Z" fill="url(#stands)" opacity=".64"/>
 <path d="M0 99Q360 209 720 99" stroke="#ecfaff" stroke-width="3" opacity=".5" fill="none"/>
 <path d="M0 170Q360 218 720 170v230H0Z" fill="url(#turf)" stroke="#f7f6ff" stroke-opacity=".38" stroke-width="4"/>
 <path d="M-40 339Q360 110 760 339M587 189 142 400" stroke="white" stroke-width="2" opacity=".22" fill="none"/>
 <g transform="translate(346 271) scale(1 .34) rotate(-26)" stroke="white" stroke-width="5" opacity=".25" fill="none"><circle r="104"/><circle r="32"/><path d="M-104 0h72M32 0h72"/></g>
 ${[[0,0],[720,1]].map(([x,flip])=>`<g transform="translate(${x} 0) scale(${flip?-1:1} 1)"><path d="M20 43 95 38 351 260 56 265Z" fill="url(#beam)"/><path d="M55 42V144" stroke="#0d1b30" stroke-width="7"/><rect x="12" y="23" width="88" height="26" rx="3" fill="#192139"/>${Array.from({length:16},(_,i)=>`<rect x="${16+i%8*10.3}" y="${27+Math.floor(i/8)*11}" width="8" height="8" fill="#fffce0" rx="1"/>`).join('')}</g>`).join('')}</svg>`
}
// The three marks every player knows: a burst for physical, rings for special, a half circle for status.
const catIcon=c=>`<svg class="cat ${c}" viewBox="0 0 26 18" role="img" aria-label="${c==='P'?'Physical':c==='S'?'Special':'Status'}"><rect width="26" height="18" rx="4"/>${c==='P'?'<path d="m13 2 1.8 4.2L19 4.500l-1.300 3.700L22 9l-4.300 1.500L19 14l-4.200-1.700L13 16l-1.800-3.700L7 14l1.300-3.500L4 9l4.300-.8L7 4.500l4.200 1.700Z"/>':c==='S'?'<circle cx="13" cy="9" r="5.800" fill="none" stroke-width="1.700"/><circle cx="13" cy="9" r="2.300"/>':'<circle cx="13" cy="9" r="5.500" fill="none" stroke-width="1.500"/><path d="M13 3.500a5.500 5.500 0 0 1 0 11Z"/>'}</svg>`;
// A foe under Illusion, as the player sees it: its disguise's types and ability.
function seenMon(S,q){const m=act(S,q);if(!m?.ill||isMe(q))return m;const d=S.sides[sideOf(q)].team.find(x=>x.sp===m.ill.sp);return{...m,ty:[...m.ill.ty],ability:d?.ability??m.ability,name:m.ill.name,sp:m.ill.sp}}
function asSeen(S,q,fn){const m=act(S,q);if(!m?.ill||isMe(q))return fn();const v=seenMon(S,q),t0=m.ty,a0=m.ability;m.ty=v.ty;m.ability=v.ability;try{return fn()}finally{m.ty=t0;m.ability=a0}}
function attackBtn(S,p,m,x,i,allowed){
 const mv=MV[x],f=foeOf(S,p),why=allowed?null:moveBlock(S,p,i);
 const result=mv.c!=='X'&&f>=0?asSeen(S,f,()=>calc(S,p,f,mv,{roll:100})):null;
 const all=S.n>1&&mv.c!=='X'?[...new Set(foes(S,p).map(q=>asSeen(S,q,()=>calc(S,p,q,mv,{roll:100}))?.e).filter(v=>v!=null))].sort((a,b)=>b-a):[];
 const mult=all.length>1?all[0]:result?.e;
 // Some modes (the Daily puzzle) hide how effective a move is, so the matchup is yours to work out.
 const hideEff=S.cfg.hideEff;
 const fx=v=>v===.5?'½':v===.25?'¼':v,tag=hideEff||mult==null?'':all.length>1?all.map(fx).join('/')+'×':fx(mult)+'×';
 const type=result?.type??moveType(S,m,mv).type;
 const reach=S.n>1?{F:'All foes',A:'Everyone around it',S:'Itself',P:'Itself or a partner',Y:'A partner',L:'Whole field',R:'Random foe',N:'Any target'}[mv.tg]||'One target':'';
 return `<button class="mvb" style="--type:${TC[type]}" data-mvi="${i}" data-info="m:${x}" ${allowed?'':'disabled'} title="${esc(moveHint(mv)||moveLine(mv))}">
 <span class="attackTitle"><b class="fitW">${esc(mv.n)}</b><em class="${tag&&mult>1?'plus':tag&&mult<1?'minus':''}">${tag}</em></span>
 <span class="attackMeta">${tchip(type)}${catIcon(mv.c)}<small class="pp${m.pp[i]<=maxPP(m.mv[i])/4?' low':''}">${m.pp[i]}/${maxPP(m.mv[i])}<span class="ppW"> PP</span></small></span>
 ${why?`<small class="attackNums why">${esc(why)}</small>`:`<small class="attackNums"><span>Power ${mv.p||(mv.c!=='X'?'varies':'—')}</span><span>Acc. ${mv.a?mv.a+'%':'—'}</span>${mv.pr>0?`<span>Priority +${mv.pr}</span>`:''}</small>`}${reach?`<small class="reach">${reach}</small>`:''}</button>`
}
// can: team indices that may be picked now. skip: the ones another slot already took this turn.
// Switch help for the Pokémon list: who takes the opponent's attack better than the one out now, and who hits it super effectively.
// It uses only what the player has seen: the attack the rival announced, else the one it just used, else its moves seen so far, else its types.
function switchHelp(S,s,p){
 if(S.cfg.hideEff)return null;
 const sd=S.sides[s];let list;
 if(S.phase==='lead'){if(!(B.ai&&S.cfg.leadFirst&&B.pending?.k==='switch'&&s===B.me))return null;list=[{f:S.sides[1-s].team[B.pending.to],fp:null,mv:[]}]}
 else{if(p==null)return null;const hits=x=>x!=null&&x>=0&&MV[x]&&MV[x].c!=='X';
  const plan=B.ai&&B.pending&&B.pending.k!=='pass'&&S.cfg.reveal&&S.phase==='choose'?slotActs(S,B.pending):null;
  list=foes(S,p,false).map(fp=>{const f=seenMon(S,fp),fi=S.sides[sideOf(fp)].on[slotOf(fp)],seen=B.used?.[sideOf(fp)+'-'+fi]||[],pa=plan?.[slotOf(fp)],pm=pa?.k==='move'?actMove(f,pa)?.id:null;
   return{f,fp,mv:hits(pm)?[pm]:hits(f.lastId)?[f.lastId]:f.mv.filter(x=>hits(x)&&seen.includes(MV[x].n))}})}
 list=list.filter(o=>o.f&&!o.f.fainted);if(!list.length)return null;
 const known=list.some(o=>o.fp!=null&&o.mv.length),foeTypes=[...new Set(list.flatMap(o=>o.f.ty.filter(t=>t>=0)))].map(t=>TY[t]).join(' & ');
 const curI=p!=null&&S.phase!=='lead'?sd.on[slotOf(p)]:-1,cur=curI>=0&&!sd.team[curI].fainted?sd.team[curI]:null;
 // The hardest known hit, as a share of max HP; with no attack seen yet, the worst type match-up.
 const worst=(m,i)=>{let w=null;for(const o of list){
  if(known){if(o.fp==null)continue;for(const x of o.mv){const fr=i===curI?estDmg(S,o.fp,p,x):withActive(S,p,i,()=>estDmg(S,o.fp,p,x));if(!w||fr>w.fr)w={fr,x,e:effNow(S,MV[x].t,m.ty)}}}
  else for(const t of o.f.ty)if(t>=0){const e=effNow(S,t,m.ty);if(!w||e>w.e)w={e,t}}}return w};
 const now=cur?worst(cur,curI):null;
 return i=>{const m=sd.team[i];if(!m||m.fainted||i===curI)return null;
  const tags=[],w=worst(m,i);let def=false,risk=false;
  if(w&&known){const n=esc(MV[w.x].n),better=!now||w.fr<now.fr*.85;
   if(w.fr===0||w.e===0){if(better){def=true;tags.push(['def',`Immune to ${n}`])}}
   else if(w.e<1&&better){def=true;tags.push(['def',`Resists ${n}`])}
   else if(now&&w.fr<=now.fr*.6){def=true;tags.push(['def',`Takes less from ${n}`])}
   else if(w.e>1){risk=true;tags.push(['risk',`Weak to ${n}`])}
   else if(w.fr*m.maxhp>=m.hp){risk=true;tags.push(['risk',`${n} could knock it out`])}}
  else if(w){if(w.e<1&&(!now||w.e<now.e)){def=true;tags.push(['def',`${w.e===0?'Immune to':'Resists'} ${foeTypes}`])}
   else if(w.e>1){risk=true;tags.push(['risk',`Weak to ${TY[w.t]}`])}}
  let off=null;for(const o of list)m.mv.forEach((x,j)=>{const mv=MV[x];if(!mv||mv.c==='X'||mv.e.fixed||mv.e.counter||m.pp?.[j]<=0)return;let e;try{e=effOf(S,m,o.f,mv,mv.t)}catch(_){e=eff(mv.t,o.f.ty)}
   // Abilities count too: Levitate dodges Earthquake, Water Absorb drinks Surf.
   if(e>=2&&o.fp!=null&&(i===curI?estDmg(S,p,o.fp,x):withActive(S,p,i,()=>estDmg(S,p,o.fp,x)))===0)return;
   const sc=e*(mv.p||60);if(e>=2&&(!off||sc>off.sc))off={x,e,sc,f:o.f}});
  if(off)tags.push(['off',`${esc(MV[off.x].n)} is ${off.e>=4?'4× ':''}super effective${list.length>1?' on '+esc(off.f.name):''}`]);
  const cls=def&&off?'best':risk?'risky':def||off?'good':'';return tags.length?{cls,tags}:null}
}
function partyBtns(S,s,can,skip=[],at=null){
 const sd=S.sides[s];let help=null;try{help=s===B?.me&&can.length?switchHelp(S,s,at):null}catch(e){console.warn(e)}
 return sd.team.map((m,i)=>{
 const p=m.hp>0?Math.max(1,Math.round(m.hp*100/m.maxhp)):0,lead=S.phase==='lead',active=sd.on.includes(i)&&!m.fainted&&!lead,picked=skip.includes(i),adv=help&&can.includes(i)&&!picked?help(i):null;
 const tip=adv&&adv.tags.length?adv.tags.map(t=>String(t[1]).replace(/<[^>]+>/g,'')).join(' · '):'';
 return `<button class="partyChoice${adv?.cls?' adv-'+adv.cls:''}" data-sw="${i}" data-info="b:${s}:${i}" ${tip?`data-tip="${esc(tip)}" title="${esc(m.name+': '+tip)}"`:''} ${can.includes(i)&&!picked?'':'disabled'}>
 ${sprite(m,false)}<span><b class="fitW">${esc(m.name)}</b><small>${picked?'Chosen':m.fainted?'Fainted':lead?m.ty.map(t=>TY[t]).join(' / '):(active?'On the field':p+'% HP')+(m.status?' · '+m.status.toUpperCase():'')}</small>
 ${lead?'':`<span class="reserveBar"><i style="width:${p}%;background:${hpCol(p)}"></i></span>`}${adv?`<span class="advTags">${adv.cls==='best'?'<em class="best">★ Best pick</em>':''}${adv.tags.map(([c,x])=>`<em class="${c}">${icon(c==='off'?'swords':c==='def'?'shield':'warn')}${x}</em>`).join('')}</span>`:''}</span></button>`
 }).join('');
}
function drawLead(S){
 if(!B.ai||!S.cfg.leadFirst||S.n>1||B.pending?.k!=='switch')return;
 const lead=S.sides[1].team[B.pending.to],target=$('#mon1');
 if(!target||B.busy)return;
 // The rival's lead is already on the field while you choose yours: remember it so turn 1 does not send it out a second time.
 const key='1-'+B.pending.to+'-'+lead.sp,seen=(B.drawn||={})[1]===key;B.drawn[1]=key;
 target.innerHTML=sprite(lead,false,false,true,true);delete target.dataset.k;if(!seen){target.classList.remove('arrive');void target.offsetWidth;target.classList.add('arrive')}
 $('#pl1')._html=$('#pl0')._html=null;$('#pl1').innerHTML=`<div class="nm"><span>${esc(lead.name)}</span><span>Lv.${S.cfg.lvl}</span></div><div class="chips">${lead.ty.map(tchip).join('')}</div>`;
 $('#pl0').innerHTML='';$('#pl0').classList.add('empty');
}

function hpCol(p){return p>50?'#36d46b':p>20?'#f0c419':'#ef3b3b'}
// Full type names when the chip row fits, else three-letter names; if it still does not fit (status and stat changes too), the row wraps.
function plateFit(pl){const row=pl.querySelector('.plateRow>.chips');if(!row)return;pl.classList.remove('tyShort','tyWrap');const over=()=>row.scrollWidth>row.clientWidth+1;if(over()){pl.classList.add('tyShort');if(over())pl.classList.add('tyWrap')}}
if(typeof addEventListener==='function')addEventListener('resize',()=>{clearTimeout(plateFit.t);plateFit.t=setTimeout(()=>document.querySelectorAll('.arena .plate.n2,.arena .plate.n3').forEach(plateFit),150)});
// Double and triple plates are narrow: the type chip shows the full name, or its first three letters when the plate is too small for it.
const plateType=t=>`<span class="chip type pty" style="--type:${TC[t]}" data-s="${TY[t].slice(0,3)}" title="${TY[t]}"><i>${TY[t]}</i></span>`;
const vIt=(V,p,m)=>B.busy&&V.it&&p in V.it?V.it[p]:m.it;
function bo(m){return Object.entries(m.bo).filter(([k,v])=>v).map(([k,v])=>`<span class="chip">${k.toUpperCase()} ${v>0?'+':''}${v}</span>`).join('')}
// Each position on the field has its own picture (#mon<p>) and name plate (#pl<p>).
function arenaSlots(){const S=B.S;return positions(S).map(p=>{const mine=isMe(p),k=mine?slotOf(p):S.n-1-slotOf(p);
 return `<div class="mon m${mine?0:1} n${S.n} k${k}" id="mon${p}"></div><div class="plate p${mine?0:1} n${S.n} k${k}" id="pl${p}"></div>`}).join('')}
function drawSide(p,V){const S=B.S,s=sideOf(p),mine=isMe(p),sd=S.sides[s],i=V.on[s][slotOf(p)],m=sd.team[i];const el=$('#mon'+p),pl=$('#pl'+p);if(!el)return;
 if(!m||i<0){el.innerHTML='';delete el.dataset.k;delete el.dataset.info;pl._html=null;pl.innerHTML=S.n>1?'':`<div class="nm">${esc(sd.name)}</div>`;pl.classList.toggle('empty',S.n>1);return}
 pl.classList.remove('empty');
 const look=V.look[p]||{sp:m.sp,name:m.name,ty:m.ty},hp=V.hp[s][i],p100=hp>0?clamp(Math.round(hp*100/m.maxhp),1,100):0,key=p+'-'+i+'-'+look.sp;
 const fresh=el.dataset.k!==key;el.dataset.info='b:'+s+':'+i;
 // B.drawn remembers what each spot last showed, so a Pokémon already on the field does not play its send-out animation again when the arena is rebuilt (after you pick your lead, for example).
 if(fresh){const seen=(B.drawn||={})[p]===key;B.drawn[p]=key;el.innerHTML=sprite({sp:look.sp,shiny:look.sp===m.sp&&!!m.shiny},mine,mine,true,true);el.dataset.k=key;el.classList.remove('arrive');if(hp>0&&!seen){void el.offsetWidth;el.classList.add('arrive')}}
 const gone=V.semi[p]||V.hide[p];el.classList.toggle('ko',hp<=0);el.classList.toggle('gone',!!gone&&hp>0);
 const st=V.st[s][i],small=S.n>1,fx=V.fx[p]||[];drawDoll(el,V.sub[p]&&!gone&&hp>0);
 const html=`<div class="nm"><span>${esc(look.name)}${m.g&&m.g!=='N'&&!small?` <span class="gender ${m.g}">${m.g==='M'?'♂':'♀'}</span>`:''}</span><span${small?' data-hp':''}>${small?'':'Lv.'+S.cfg.lvl}</span></div><div class="hpb"><u></u><i></i></div>
 <div class="plateRow"><span class="chips">${mine&&!small&&vIt(V,p,m)!=='none'?`<span class="heldIco" title="${esc(itemName({...m,it:vIt(V,p,m)}))}">${itemIcon(vIt(V,p,m))}</span>`:''}${small?look.ty.map(plateType).join(''):look.ty.map(tchip).join('')}${st?`<span class="chip cond ${st}">${st.toUpperCase()}</span>`:''}${bo(B.busy&&V.bo?.[p]?{bo:V.bo[p]}:m)}${fx.slice(0,small?2:4).map(x=>`<span class="chip fxc">${esc(x)}</span>`).join('')}</span>${small?'':'<span class="hpTxt" data-hp></span>'}</div>
 ${small?'':`<div class="balls">${sd.team.map((x,j)=>`<span class="ball ${V.hp[s][j]>0?'':'out'}" title="${esc(mine||V.seen[s][j]?x.name:'Unrevealed')}"></span>`).join('')}</div>`}`;
 const bar=w=>{for(const x of pl.querySelectorAll('.hpb u,.hpb i'))x.style.width=w+'%'};
 if(pl._html!==html){pl.innerHTML=html;pl._html=html;bar(fresh?p100:pl._hp??p100);void pl.offsetWidth;if(small)plateFit(pl)}
 pl._hp=p100;bar(p100);const fill=pl.querySelector('.hpb i'),num=pl.querySelector('[data-hp]');if(fill)fill.style.background=hpCol(p100);pl.classList.toggle('low',p100>0&&p100<=20);
 if(num){num.textContent=mine&&!small?`${hp}/${m.maxhp}`:p100+'%';num.title=p100+'% HP'}}
// The doll that stands in front of a Pokémon with a Substitute.
const DOLL='<svg class="doll" viewBox="0 0 60 64" aria-label="Substitute"><path d="M14 26c-9-2-12-12-8-20 6 0 12 5 14 11 6-3 14-3 20 0 2-6 8-11 14-11 4 8 1 18-8 20 2 5 2 9 0 13 5 3 8 10 6 17-5 6-39 6-44 0-2-7 1-14 6-17-2-4-2-8 0-13Z" fill="#a9cf8a" stroke="#3f5f3a" stroke-width="2.5" stroke-linejoin="round"/><path d="M19 41c7 4 15 4 22 0 5 5 6 12 4 15-6 3-24 3-30 0-2-3-1-10 4-15Z" fill="#f0e3b4"/><circle cx="22" cy="27" r="2.800" fill="#2b3a2a"/><circle cx="38" cy="27" r="2.800" fill="#2b3a2a"/><path d="M26 34q4 3 8 0" stroke="#2b3a2a" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
function drawDoll(el,on){const d=el.querySelector('.doll');el.classList.toggle('behind',!!on);if(on&&!d)el.insertAdjacentHTML('beforeend',DOLL);else if(!on&&d)d.remove()}
// Lasting effects on a Pokémon, the most important first.
function effects(m){const v=m.v,o=[];const add=(on,t)=>{if(on)o.push(t)};
 add(m.perish,'Perish '+m.perish);add(v.curse,'Cursed');add(v.seed,'Leech Seed');add(v.bound,v.bound?.n);add(v.yawn,'Drowsy');add(m.conf,'Confused');add(m.att,'Infatuated');add(v.night,'Nightmare');add(v.salt,'Salt Cure');add(v.syrup,'Syrup');
 add(v.enc,'Encore');add(v.taunt,'Taunt');add(m.dis,'Disable');add(v.torm,'Torment');add(v.healb,'Heal Block');add(v.emb,'Embargo');add(v.throat,'Throat Chop');add(v.trap&&stillOut(B.S,v.trap)||v.octo||v.noret,'Trapped');add(v.ingrain,'Ingrain');add(v.aqua,'Aqua Ring');
 add(v.magnet,'Magnet Rise');add(v.tele,'Telekinesis');add(v.smack,'Grounded');add(v.focus,'Focus Energy');add(v.tar,'Tar Shot');add(v.stock?.n,'Stockpile '+v.stock?.n);add(v.bide,'Bide');add(v.lk||v.roll||v.upr,'Locked in');return o}
// What is still on its way: [long text, short text] for the side it will hit.
const inTurns=n=>n<=0?'this turn':n===1?'next turn':`in ${n} turns`;
function coming(S,s){const x=S.sides[s],o=[];for(const f of x.fut)if(f)o.push([MV[f.id].n,'hits',inTurns(f.t-S.turn)]);for(const w of x.wish)if(w)o.push(['Wish','comes true',inTurns(w.t-S.turn)]);return o}
const SHORT={sun:'Sun',rain:'Rain',sand:'Sandstorm',snow:'Snow',wind:'Strong winds'};
function drawField(V){const S=B.S,f=FIELDS[V.field];const ar=$('#arena'),sky=$('#sky');if(!ar)return;const key=[V.field,V.weather,V.terrain].join('/'),note=JSON.stringify([key,V.notes]);if(ar.dataset.note!==note){ar.dataset.note=note;drawConditions(V,f)}if(ar.dataset.scene===key)return;ar.dataset.scene=key;
 sky.style.background=`radial-gradient(ellipse at 50% 0,${f.bg[2]}88,transparent 60%),linear-gradient(180deg,${f.bg[1]} 0%,${f.bg[0]} 55%,${f.bg[1]} 100%)`;
 sky.innerHTML=`<svg viewBox="0 0 160 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><ellipse cx="80" cy="96" rx="110" ry="34" fill="${f.bg[0]}"/>${fieldArt(V.field,f)}${V.weather==='rain'?Array.from({length:40},(_,i)=>`<line x1="${(i*37)%160}" y1="${(i*23)%100}" x2="${(i*37)%160-3}" y2="${(i*23)%100+8}" stroke="#bfe0ff" stroke-width=".5" opacity=".6"/>`).join(''):''}${V.weather==='snow'?Array.from({length:40},(_,i)=>`<circle cx="${(i*41)%160}" cy="${(i*29)%100}" r=".9" fill="#fff" opacity=".8"/>`).join(''):''}${V.weather==='sand'?`<rect width="160" height="100" fill="#c9a060" opacity=".25"/>`:''}${V.weather==='sun'?`<circle cx="140" cy="10" r="14" fill="#ffd34a" opacity=".7"/>`:''}</svg>`;
 sky.insertAdjacentHTML('beforeend',fieldSurface(f)+clockFx(S.cfg,V.weather))}
// Arenas that follow the clock: the time of day and season when the battle started (kept in the rules, so both players see the same).
function rtClock(d=new Date()){if(!cfg.clock)return{tod:'',season:''};const h=d.getHours(),m=d.getMonth();
 return{tod:h<5||h>=20?'night':h<7?'dawn':h<18?'day':'dusk',season:[11,0,1].includes(m)?'winter':m<5?'spring':m<8?'summer':'autumn'}}
const TOD_N={night:['🌙','Night'],dusk:['🌇','Dusk'],dawn:['🌅','Dawn']},SEASON_N={winter:['❄️','Winter'],spring:['🌸','Spring'],summer:['☀️','Summer'],autumn:['🍂','Autumn']};
function clockFx(c,wx){if(!c?.clock||!c.tod)return '';const n=c.tod==='night',bits=[];
 if(n)bits.push(`<i class="moon"></i>`,...Array.from({length:22},(_,i)=>`<i class="star" style="left:${(i*41+7)%100}%;top:${(i*23+3)%46}%;--d:${(i%5)*.6}s"></i>`));
 const fall=c.season==='winter'&&wx!=='snow'?'flake':c.season==='spring'?'petal':c.season==='autumn'?'leaf':c.season==='summer'&&(n||c.tod==='dusk')?'fly':'';
 if(fall)bits.push(...Array.from({length:fall==='fly'?10:14},(_,i)=>`<i class="${fall}" style="left:${(i*29+5)%100}%;--d:${(i*.83)%6}s;--t:${6+(i%4)*1.5}s;--x:${(i%2?1:-1)*(8+i%3*6)}px"></i>`));
 return `<div class="clockFx tod-${c.tod} ssn-${c.season}" aria-hidden="true">${bits.join('')}</div>`}
const clockChip=c=>c?.clock&&TOD_N[c.tod]?`<span class="chip todChip" title="${TOD_N[c.tod][1]}${c.season?' · '+SEASON_N[c.season][1]:''}">${TOD_N[c.tod][0]}<span class="long"> ${TOD_N[c.tod][1]}</span></span>`:'';
// The chips next to the turn number: arena, weather, terrain, rooms and attacks on their way.
function drawConditions(V,f){$('#bField').classList.toggle('many',V.notes.length+!!V.weather+!!V.terrain>2);const two=(long,short)=>`<span class="chip"><span class="long">${esc(long)}</span><span class="short">${esc(short)}</span></span>`;
 $('#bField').innerHTML=`<span class="chip arenaChip" data-info="a:${V.field}" style="background:${f.bg[0]}">${esc(f.n)}</span>${clockChip(B.S.cfg)}${V.weather?two(WN[V.weather],SHORT[V.weather]||WN[V.weather]):''}${V.terrain?two(TN[V.terrain],TN[V.terrain].replace(/ Terrain$/,'')):''}${V.notes.map(x=>two(x[0],x[1])).join('')}`}
function fieldArt(i,f){const c=f.bg[2];switch(i){case 1:return `<path d="M0 60 L20 30 L32 44 L44 22 L60 60Z" fill="#3a0d06"/><path d="M40 24 L44 18 L48 24Z" fill="#ff7a2e"/>`;case 2:return `<path d="M0 62 Q20 56 40 62 T80 62 T120 62 T160 62 V100 H0Z" fill="#2a7ab8" opacity=".6"/>`;case 3:case 12:return `<rect x="10" y="28" width="8" height="34" fill="#7a5a30"/><rect x="24" y="36" width="8" height="26" fill="#7a5a30"/><rect x="134" y="30" width="8" height="32" fill="#7a5a30"/>`;case 4:case 11:return `<path d="M0 60 L30 18 L50 40 L76 10 L110 48 L136 22 L160 50 V60Z" fill="#e8f4fa" opacity=".8"/>`;case 5:case 10:return `<g fill="#1a3a10">${[8,28,132,150].map(x=>`<path d="M${x} 62 L${x+8} 20 L${x+16} 62Z"/>`).join('')}</g>`;case 6:case 9:return `<path d="M100 0 L94 18 L102 18 L92 40" stroke="${c}" stroke-width="1.5" fill="none"/>`;case 7:return `<circle cx="30" cy="20" r="10" fill="none" stroke="${c}" opacity=".6"/><circle cx="130" cy="30" r="16" fill="none" stroke="${c}" opacity=".5"/>`;case 8:return `<rect width="160" height="100" fill="#fff" opacity=".18"/>`;case 13:return `<path d="M0 0 L20 0 L80 100Z M160 0 L140 0 L80 100Z" fill="#f0b429" opacity=".15"/>`;default:return `<path d="M0 56 H160" stroke="#fff" stroke-opacity=".15"/><g fill="#fff" opacity=".06">${[0,1,2,3,4,5].map(k=>`<path d="M${k*32} 0 L${k*32+10} 0 L80 70Z"/>`).join('')}</g>`}}
// ---------- turn-by-turn story ----------
// Each turn becomes one card of short rows: who acted and what happened, then end-of-turn effects.
// Row kinds: act (a move with its results), swap, faint, note, field. Flavour commentary only appears in the caption.
const isMe=s=>!!B&&s!=null&&sideOf(s)===B.me;
function whoName(s,name){if(s==null||!B)return esc(name);return isMe(s)?`Your ${esc(name)}`:`${esc(B.S.sides[sideOf(s)].name)}’s ${esc(name)}`}
function sideName(s){return isMe(s)?'You':esc(B.S.sides[sideOf(s)].name)}
const EFF=e=>e===0?['none','No effect']:e>=4?['super','Extremely effective']:e>1?['super','Super effective']:e<1?['weak','Not very effective']:null;
function storyTurn(n){const st=(B.story??=[]);let t=st[st.length-1];if(!t||(n!=null&&t.n!==n)){t={n:n??0,rows:[]};st.push(t);if(st.length>80)st.shift()}return t}
function storyAdd(row){if(!B)return;storyTurn().rows.push(row);B.attach=row.k==='act'?row:row.k==='faint'?B.attach:null;drawStory()}
function storyResult(r){if(!B||!B.attach)return false;B.attach.res.push(r);drawStory();return true}
function drawStory(){const el=$('#story');if(el)el.innerHTML=storyHTML();const now=$('#live');if(now){now.innerHTML=liveHTML();now.scrollTop=1e6}}
const liveHTML=()=>{const st=B?.story||[];if(!st.length)return '';const c=liveCtx();return st[st.length-1].rows.map(r=>rowHTML(r,c)).join('')};
// The log in one shape for the live battle and saved battles (online.js keeps it with each battle):
// k: a (a move and its results), w (sent out or swapped), f (fainted), r (arena changed), n (note). y: 1 your side, 0 theirs, missing for the arena.
const normRes=x=>x.k==='dmg'?{k:'d',nm:x.name,p:x.pct,e:x.e,c:x.crit?1:0}:x.k==='miss'?{k:'m',nm:x.name}:x.k==='st'?{k:'s',nm:x.name,st:x.st}:x.k==='heal'?{k:'h',g:x.gain}:null;
function normRow(r,me){const y=r.s==null?undefined:sideOf(r.s)===me?1:0;switch(r.k){
 case 'act':return{k:'a',y,nm:r.name,mv:r.mv,t:r.t,l:r.lands?1:0,res:(r.res||[]).map(normRes).filter(Boolean)};
 case 'swap':return{k:'w',y,nm:r.name,fr:r.from||''};
 case 'faint':return{k:'f',y,nm:r.name};
 case 'field':return{k:'r',nm:r.name,dt:r.detail||''};
 default:return{k:'n',y,ic:r.icon||'',html:r.html,tx:r.text}}}
function logRes(x){
 if(x.k==='d'){const f=EFF(x.e);return `<span class="res dmg">${esc(x.nm)} −${x.p}%</span>${f?`<span class="res ${f[0]}">${f[1]}</span>`:''}${x.c?'<span class="res crit">Critical hit</span>':''}`}
 if(x.k==='m')return `<span class="res weak">Missed ${esc(x.nm)}</span>`;
 if(x.k==='s')return `<span class="res st">${esc(x.nm)} is ${esc(SNAME[x.st]||x.st)}</span>`;
 if(x.k==='h')return `<span class="res heal">+${x.g}% HP</span>`;
 return ''}
// c: who(y,name,lower) "Your Charizard" / "Rival’s Charizard", side(y) "You" / "Rival", pic(y,name) its picture.
function logRow(r,c){const sd=r.y==null?'':r.y?' you':' foe',lead=(p,g)=>p||`<span class="lgPic lgGlyph">${g}</span>`;
 switch(r.k){
  case 'a':return `<div class="lgRow lgAct${sd}">${lead(c.pic(r.y,r.nm),'•')}<div class="lgBody"><div class="lgMain">${r.l?`<b>${esc(r.mv)}</b> reached ${c.who(r.y,r.nm,true)}`:`${c.who(r.y,r.nm)} used <b>${esc(r.mv)}</b>`}${r.t>=0?' '+tchip(r.t):''}</div>${r.res?.length?`<div class="sRes">${r.res.map(logRes).join('')}</div>`:''}</div></div>`;
  case 'w':return `<div class="lgRow lgSwap${sd}">${lead(c.pic(r.y,r.nm),'⇄')}<div class="lgBody"><div class="lgMain">${r.fr?`${c.side(r.y)} swapped ${esc(r.fr)} for <b>${esc(r.nm)}</b>`:`${c.side(r.y)} sent out <b>${esc(r.nm)}</b>`}</div></div></div>`;
  case 'f':return `<div class="lgRow lgFaint${sd}">${lead(c.pic(r.y,r.nm),'✖')}<div class="lgBody"><div class="lgMain">${c.who(r.y,r.nm)} fainted</div></div></div>`;
  case 'r':return `<div class="lgRow lgField"><span class="lgPic lgGlyph">🌀</span><div class="lgBody"><div class="lgMain">Arena changed to <b>${esc(r.nm)}</b></div>${r.dt?`<small>${esc(r.dt)}</small>`:''}</div></div>`;
  default:return `<div class="lgRow lgNote${sd}"><span class="lgPic lgGlyph">${r.ic?esc(r.ic):'·'}</span><div class="lgBody"><div class="lgMain">${r.html??esc(r.tx)}</div></div></div>`}}
// A turn card. now: the newest turn of a live battle.
const turnHTML=(n,rows,now)=>`<section class="lgTurn${now?' now':''}"><header><span class="lgN">${n?`Turn ${n}`:'Battle start'}</span>${now?'<span class="lgNow">Latest</span>':''}</header><div class="lgRows">${rows}</div></section>`;
function liveCtx(){const S=B.S,me=B.me,op=esc(S.sides[1-me].name),mon=(y,n)=>S.sides[y?me:1-me].team.find(m=>m.name===n);
 return{who:(y,n,low)=>y==null?esc(n):y?`${low?'your':'Your'} ${esc(n)}`:`${op}’s ${esc(n)}`,side:y=>y?'You':op,
  pic:(y,n)=>{if(y==null)return '';const m=mon(y,n);return m?`<span class="lgPic">${sprite(m,true)}</span>`:''}}}
function rowHTML(r,c=liveCtx()){return logRow(normRow(r,B.me),c)}
function storyHTML(){const st=B?.story||[];if(!st.length)return '<p class="sm mute">Each turn appears here as a card: who moved, what it did and the damage.</p>';
 const c=liveCtx();return st.slice().reverse().map((t,i)=>turnHTML(t.n,t.rows.map(r=>rowHTML(r,c)).join(''),!i&&B.live)).join('')}
// Kept for other callers (forfeit, online notices): adds a plain line to the current turn.
function feed(s,c){storyAdd({k:'note',text:s,icon:c==='t'?'📣':'',s:c==='b'?0:c==='r'?1:null})}
// The caption under the field shows what is happening right now, in large text.
function caption(main,sub='',s=null){const el=$('#caption');if(!el)return;el.className='caption'+(s==null?'':isMe(s)?' you':' foe');el.innerHTML=`<div class="capMain">${main}</div>${sub?`<div class="capSub">${esc(sub)}</div>`:''}`}
// Floating numbers over a Pokémon: damage, healing, misses.
function pop(s,text,kind){const ar=$('#arena');if(!ar||!B||B.skip||B.S.cfg.speed===.15)return;const d=document.createElement('div');d.className='pop '+kind;const el=$('#mon'+s);if(el){d.style.left=(el.offsetLeft+el.offsetWidth/2)+'px';d.style.top=(el.offsetTop+el.offsetHeight*.3)+'px'}d.textContent=text;ar.appendChild(d);setTimeout(()=>d.remove(),1400)}
function banner(s,kind=''){const b=$('#banner');if(!b||!B||B.skip||B.S.cfg.speed===.15)return;b.textContent=s;b.className='banner on '+kind;clearTimeout(banner.t);banner.t=setTimeout(()=>b.classList.remove('on'),1400*B.S.cfg.speed+300)}
// A burst in the move's colour over the Pokémon that was hit. Strong hits also shake the arena.
function burst(p,type,strong){const ar=$('#arena'),el=$('#mon'+p);if(!ar||!el||B.skip||B.S.cfg.speed===.15)return;
 const d=document.createElement('div');d.className='fx'+(strong?' strong':'');d.style.cssText=`--type:${TC[type]||'#fff'};left:${el.offsetLeft+el.offsetWidth/2}px;top:${el.offsetTop+el.offsetHeight*.55}px`;
 d.innerHTML=Array.from({length:10},(_,i)=>`<i style="--a:${i*36+(i%2)*14}deg"></i>`).join('');ar.appendChild(d);setTimeout(()=>d.remove(),750);
 if(strong){ar.classList.remove('quake');void ar.offsetWidth;ar.classList.add('quake')}}
// The two sides face off before the first turn. It never blocks the controls.
function versus(){const ar=$('#arena');if(!ar||!B||B.S.cfg.speed===.15)return;const S=B.S,me=B.me,d=document.createElement('div');d.className='versus';
 const half=(s,side)=>`<div class="vsSide ${side}"><b>${esc(S.sides[s].name)}</b><span class="balls">${S.sides[s].team.map(()=>'<span class="ball"></span>').join('')}</span></div>`;
 d.innerHTML=half(1-me,'foe')+'<strong>VS</strong>'+half(me,'you');ar.appendChild(d);setTimeout(()=>d.remove(),1900)}
function dash(){const el=$('#dash');if(el)el.innerHTML=dashHTML()}
// Field conditions and each side's screens, hazards and effects, as of the last finished turn while a turn plays (the view catches up as it happens).
function dashConds(S){const me=B.me,op=1-me;
 const hz=s=>{const h=S.sides[s].hz;return [h.rocks&&'Stealth Rock',h.spikes&&`Spikes ×${h.spikes}`,h.tspikes&&`Toxic Spikes ×${h.tspikes}`,h.web&&'Sticky Web']};
 const T=(n,v)=>v&&`${n} · ${v} turn${v===1?'':'s'}`;
 const scr=s=>{const x=S.sides[s];return [...coming(S,s).map(c=>c.join(' ')),T('Reflect',x.scr.reflect),T('Light Screen',x.scr.light),T('Aurora Veil',x.scr.veil),T('Tailwind',x.tw),T('Safeguard',x.safe),T('Mist',x.mist),T('Lucky Chant',x.lucky),T('Sea of fire',x.fire),T('Swamp',x.swamp),T('Rainbow',x.rainbow),
  ...S.sides[s].on.flatMap(i=>{const m=S.sides[s].team[i];if(!m||m.fainted)return[];const e=[m.v.sub&&'Substitute',...effects(m)].filter(Boolean);return e.length?[`${N(m)}: ${e.join(', ')}`]:[]})]};
 return [T('Trick Room',S.room),T('Gravity',S.grav),T('Magic Room',S.magic),T('Wonder Room',S.wonder),T('Mud Sport',S.mud),T('Water Sport',S.wsp),T('Fairy Lock',S.flock),
  ...[...hz(me),...scr(me)].filter(Boolean).map(x=>'Your side: '+x),...[...hz(op),...scr(op)].filter(Boolean).map(x=>'Their side: '+x)].filter(Boolean)}
function dashHTML(){const S=B.S,V=B.V,me=B.me,op=1-me,f=FIELDS[V.field];
 const team=s=>S.sides[s].team.map((m,i)=>{const known=s===me||V.seen[s][i],hp=V.hp[s][i],out=hp<=0;
  return `<span class="mini${out?' out':''}${V.on[s].includes(i)&&hp>0?' active':''}" ${known?`data-info="b:${s}:${i}"`:''} title="${known?esc(m.name)+(out?' · fainted':` · ${Math.max(1,Math.round(hp*100/m.maxhp))}% HP`):'Not seen yet'}">${known?sprite(m,false):'<span class="unk">?</span>'}</span>`}).join('');
 const left=s=>V.hp[s].filter(h=>h>0).length;
 const chips=[V.weather&&`🌦 ${WN[V.weather]}${S.weather.left?` · ${S.weather.left} turns`:''}`,V.terrain&&`🌱 ${TN[V.terrain]}${S.terrain.left?` · ${S.terrain.left} turns`:''}`,...(B.busy&&V.conds?V.conds:dashConds(S))].filter(Boolean);
 const nxt=S.cfg.rotate?`changes after turn ${Math.ceil(S.turn/S.cfg.every)*S.cfg.every}`:'does not change';
 return `<h3>Battle status</h3>
 <div class="teamLine you"><span class="tl">You · ${left(me)} left</span><div class="minis">${team(me)}</div></div>
 <div class="teamLine foe"><span class="tl">${esc(S.sides[op].name)} · ${left(op)} left</span><div class="minis">${team(op)}</div></div>
 <p class="arenaNext">Arena: <b>${esc(f.n)}</b> · ${nxt}</p>
 <div class="chips conds">${chips.length?chips.map(c=>`<span class="chip">${esc(c)}</span>`).join(''):'<span class="sm mute">No special effects right now.</span>'}</div>`}
// The battle log window: every turn so far, newest first, and the battle status (teams, arena, field effects) behind a second tab.
let logTab='log';
function battleLog(){const turns=(B.story||[]).filter(t=>t.n).length;
 modal(`<div class="sectionHead sheetHead"><h2>Battle log</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="lgSheet" id="lgSheet" data-tab="${logTab}"><div class="bdTabs lgTabs" role="tablist" aria-label="Battle log"><button type="button" role="tab" data-lgt="log" aria-selected="${logTab==='log'}">Turn by turn${turns?`<b class="fTabN">${turns}</b>`:''}</button><button type="button" role="tab" data-lgt="dash" aria-selected="${logTab==='dash'}">Battle status</button></div>
 <div class="lgPane story lgStory" data-p="log">${storyHTML()}</div><div class="lgPane dashBox" data-p="dash">${dashHTML()}</div></div>`,
 ()=>{stickTabs('.lgTabs');document.querySelectorAll('[data-lgt]').forEach(b=>b.onclick=()=>{logTab=b.dataset.lgt;$('#lgSheet').dataset.tab=logTab;document.querySelectorAll('[data-lgt]').forEach(o=>o.setAttribute('aria-selected',o===b));$('#modalc').scrollTop=0})})}
// Tabs in a window stay just under its pinned title while the window scrolls.
function stickTabs(sel){const hd=$('#modalc .sheetHead'),tb=$(sel);if(hd&&tb&&getComputedStyle(hd).position==='sticky')tb.style.top=Math.round(hd.offsetHeight+(parseFloat(getComputedStyle(hd).top)||0)-1)+'px'}
// Phones hide the site menu during a battle, so leaving and forfeiting live here.
function battleMenu(){const ai=B.ai,live=B.live;modal(`<h2>${!live?'Battle over':B.online?'Battle menu':'Paused'}</h2><div class="menuList"><button class="pri" id="mclose">${live?'Keep battling':'Close'}</button>
 ${ai||!live?`<button id="mHome">Go to Home${live?'<small>Your battle waits for you there</small>':''}</button>`:''}<button id="mLog">Battle log</button>${live?'<button id="mFF" class="danger">Forfeit</button>':''}</div>
 <div class="feelRow"><button type="button" class="feelBtn${FEEL.sound?' on':''}" id="mSnd" aria-pressed="${FEEL.sound}">${FEEL.sound?'🔊':'🔇'}<span>Sound</span></button><button type="button" class="feelBtn${MUSIC.on?' on':''}" id="mMus" aria-pressed="${MUSIC.on}">🎵<span>Music</span></button><button type="button" class="feelBtn${FEEL.buzz?' on':''}" id="mBuzz" aria-pressed="${FEEL.buzz}">📳<span>Vibration</span></button></div>`,()=>{
 const fb=(id,k)=>{const b=$(id);b.onclick=()=>{feelSet(k,!FEEL[k]);b.classList.toggle('on',FEEL[k]);b.setAttribute('aria-pressed',FEEL[k]);if(k==='sound')b.firstChild.textContent=FEEL.sound?'🔊':'🔇';else if(FEEL.buzz)feelBuzz(40)}};fb('#mSnd','sound');fb('#mBuzz','buzz');$('#mMus').onclick=()=>{musicSet(!MUSIC.on);$('#mMus').classList.toggle('on',MUSIC.on);$('#mMus').setAttribute('aria-pressed',MUSIC.on)};
 $('#mLog').onclick=battleLog;if($('#mHome'))$('#mHome').onclick=()=>{closeModal();go('home')};if($('#mFF'))$('#mFF').onclick=askForfeit})}
function syncView(){const S=B.S,old=B.V;B.V={on:S.sides.map(x=>[...x.on]),hp:S.sides.map(x=>x.team.map(m=>m.hp)),st:S.sides.map(x=>x.team.map(m=>m.status)),field:S.field,weather:S.weather.k,terrain:S.terrain.k,seen:old?old.seen:[[],[]],
 rift:S.surge?.k||'',semi:{},hide:{},look:{},sub:{},fx:{},notes:[[S.surge?.left,RIFTS[S.surge?.k]?.[0]],[S.room,'Trick Room'],[S.grav,'Gravity'],[S.magic,'Magic Room'],[S.wonder,'Wonder Room']].filter(x=>x[0]).map(([n,t])=>[`${t} · ${n}`,t]).concat([B.me,1-B.me].flatMap(s=>coming(S,s).map(([n,v,t])=>[`${n} ${v} ${s===B.me?'your':'their'} side ${t}`.replace('true your','true on your').replace('true their','true on their'),`${n} → ${s===B.me?'you':'foe'}: ${t}`])))};
 for(const p of positions(S)){const m=act(S,p);if(!m)continue;B.V.semi[p]=!!m.semi;B.V.hide[p]=!!m.cmd;B.V.sub[p]=!!m.v.sub;B.V.fx[p]=m.fainted?[]:effects(m);B.V.look[p]={sp:m.ill?m.ill.sp:m.sp,name:N(m),ty:m.ill?m.ill.ty:m.ty}}
 B.V.on.forEach((on,s)=>on.forEach(i=>{if(i>=0&&(s===B.me||!S.sides[s].team[i].ill))B.V.seen[s][i]=1}));
 B.V.bo={};B.V.it={};for(const p of positions(S)){const m=act(S,p);if(m){B.V.bo[p]={...m.bo};B.V.it[p]=m.it}}B.V.conds=dashConds(S)}
function drawAll(){const S=B.S;$('#bTurn')&&($('#bTurn').textContent=B.busy&&B.playTurn?`Turn ${B.playTurn}`:S.phase==='over'?'Battle over':`Turn ${S.turn}`);drawField(B.V);const ar=$('#arena');if(ar&&ar.dataset.rift!==(B.V.rift||''))ar.dataset.rift=B.V.rift||'';for(const p of positions(S))drawSide(p,B.V);drawBalls(B.V);dash()}
// Double and triple plates have no room for the Poké Balls, so the line after “Turn N” shows how many of each team can still battle: the rival first (red), then you (blue).
function drawBalls(V){const el=$('#sideBalls');if(!el)return;const S=B.S,row=s=>{const t=S.sides[s].team,left=t.filter((_,j)=>V.hp[s][j]>0).length;return [left,t.length,`<span class="ballRow ${s===B.me?'me':'foe'}">${t.map((x,j)=>`<span class="ball ${V.hp[s][j]>0?'':'out'}"></span>`).join('')}</span>`]};
 const f=row(1-B.me),m=row(B.me),html=f[2]+m[2];if(el._h!==html){el._h=html;el.innerHTML=html}el.setAttribute('aria-label',`${S.sides[1-B.me].name}: ${f[0]} of ${f[1]} left. You: ${m[0]} of ${m[1]} left`);el.title=`${S.sides[1-B.me].name}: ${f[0]} of ${f[1]} left · You: ${m[0]} of ${m[1]} left`}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Plays a turn's events one at a time: the field animates, the caption says what is happening, the story keeps the record.
const CHARGE={ground:'burrowed underground',air:'flew high into the sky',water:'dived underwater',gone:'vanished instantly'};
const vIdx=(V,p)=>V.on[sideOf(p)][slotOf(p)];
// The speed is read at every step, so the speed button works mid-turn.
async function play(ev){const S=B.S,V=B.V,full=S.cfg.narr==='full',b0=B;B.busy=true;B.skip=false;controls();
 for(const e of ev){let w=600;const side=e.s!=null?sideOf(e.s):null;
  switch(e.k){
   case 'turn':B.playTurn=e.n;storyTurn(e.n);drawStory();w=150;break;
   case 'recall':B.recalled=[e.s,e.name];if(B.drawn)delete B.drawn[e.s];V.on[side][slotOf(e.s)]=-1;V.semi[e.s]=V.sub[e.s]=false;V.fx[e.s]=[];caption(`${sideName(e.s)}: “${esc(e.name)}, come back!”`,'',e.s);w=500;break;
   case 'switch':{const already=B.drawn?.[e.s]===e.s+'-'+e.i+'-'+e.sp;V.on[side][slotOf(e.s)]=e.i;V.hp[side][e.i]=e.hp;if(V.bo)V.bo[e.s]={};if(V.it)delete V.it[e.s];V.semi[e.s]=V.hide[e.s]=V.sub[e.s]=false;V.fx[e.s]=[];V.look[e.s]={sp:e.sp,name:e.name,ty:e.ty};if(!e.ill||isMe(e.s))V.seen[side][e.i]=1;const from=B.recalled&&B.recalled[0]===e.s?B.recalled[1]:null;B.recalled=null;
    storyAdd({k:'swap',s:e.s,name:e.name,from});if(already){w=150;break}caption(`${isMe(e.s)?'You send out':sideName(e.s)+' sends out'} <b>${esc(e.name)}</b>!`,full?flair(e,S):'',e.s);w=900;break}
   case 'form':{V.look[e.s]={sp:e.sp,name:e.name,ty:e.ty};V.hide[e.s]=!!e.hide;const i=vIdx(V,e.s);if(i>=0){V.hp[side][i]=e.hp;V.seen[side][i]=1}w=500;break}
   case 'move':{const el=$('#mon'+e.s);
    // B.used: the moves each Pokémon has been seen using, for its details window.
    if(!e.lands){const vi=V.on[side][slotOf(e.s)];if(vi>=0){const u=((B.used||={})[side+'-'+vi]??=[]);if(!u.includes(e.mv))u.push(e.mv)}}
    if(e.lands){storyAdd({k:'act',s:e.s,name:e.name,mv:e.mv,t:e.t,res:[],lands:true});caption(`<b>${esc(e.mv)}</b> reaches ${whoName(e.s,e.name).replace(/^Your/,'your')}!`,'',e.s);w=1000;break}
    if(e.charge){const html=`${whoName(e.s,e.name)} ${esc(CHARGE[e.charge]||'is charging '+e.mv)}`;storyAdd({k:'note',s:e.s,icon:'⏳',html});caption(html,'',e.s);if(e.charge!=='charge')V.semi[e.s]=true;w=900;break}
    V.semi[e.s]=false;storyAdd({k:'act',s:e.s,name:e.name,mv:e.mv,t:e.t,res:[]});
    caption(`${whoName(e.s,e.name)} used <b>${esc(e.mv)}</b>`,full&&e.t>=0&&!e.none?pick(TFX[e.t]).replace(/^./,c=>c.toUpperCase())+'!':'',e.s);if(e.none){w=600;break}
    if(el){el.classList.add('lunge'+(isMe(e.s)?0:1));setTimeout(()=>el.classList.remove('lunge0','lunge1'),260)}w=950;break}
   case 'hit':{const el=$('#mon'+e.s);if(el){el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}
    if(S.cfg.speed!==.15&&!B.skip){feelHit(B.attach?.t,e.crit,e.e);if(e.crit)feelBuzz(35)}
    const last=B.attach?.res.at(-1);if(e.n>1&&last?.k==='dmg'&&last.s===e.s){last.pct=Math.round((last.pct+e.pct)*10)/10;last.crit=last.crit||e.crit;drawStory()}
    else if(!storyResult({k:'dmg',s:e.s,name:e.name,pct:e.pct,e:e.e,crit:e.crit}))storyAdd({k:'note',s:e.s,html:`${whoName(e.s,e.name)} lost ${e.pct}% HP`});
    const f=EFF(e.e);pop(e.s,`−${e.pct}%`,'dmg'+(e.crit||e.e>=2?' big':''));burst(e.s,B.attach?.t,e.crit||e.e>=2||e.pct>=50);
    caption(`${whoName(e.s,e.name)} lost <b>${e.pct}%</b> HP${f?` <span class="eff ${f[0]}">${f[1]}</span>`:''}${e.crit?' <span class="eff crit">Critical hit</span>':''}`,full&&(e.crit||e.e>=2||e.pct>=60)?pick(CROWD):'',e.s);
    if(e.e>=2||e.crit)banner(e.crit?'Critical hit!':'Super effective!','gold');w=e.n>1?480:950;break}
   case 'sub':{const el=$('#mon'+e.s);V.sub[e.s]=e.on;if(e.hit&&el){el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}w=e.hit?350:150;break}
   case 'land':V.semi[e.s]=false;w=150;break;
   case 'hp':{const i=vIdx(V,e.s);if(i>=0)V.hp[side][i]=e.hp;w=250;break}
   case 'heal':{const i=vIdx(V,e.s),m=S.sides[side].team[i],before=V.hp[side][i];V.hp[side][i]=e.hp;const gain=Math.max(0,Math.round((e.hp-before)*100/e.max)),nm=V.look[e.s]?.name||m.name;
    const why=e.why==='drain'?'by draining its foe':e.why?'with '+e.why:'';if(gain)pop(e.s,`+${gain}%`,'heal');
    if(!(e.why==='drain'&&storyResult({k:'heal',gain})))storyAdd({k:'note',s:e.s,icon:'💚',html:`${whoName(e.s,nm)} healed${gain?' '+gain+'%':''} ${esc(why)}`});
    caption(`${whoName(e.s,nm)} healed${gain?` <b>${gain}%</b>`:''} ${esc(why)}`,'',e.s);w=650;break}
   case 'bag':{V.hp[e.side][e.i]=e.hp;V.st[e.side][e.i]=e.st;const gain=Math.round(e.gain*100/e.max);if(e.move){const t=`${whoName(e.s,e.name)} was revived with <b>${esc(e.item)}</b>`;storyAdd({k:'note',s:e.s,icon:'✨',html:t});caption(t,'',e.s);w=900;break}
    storyAdd({k:'note',s:e.s,icon:'🎒',html:`${sideName(e.s)} used <b>${esc(e.item)}</b> on ${esc(e.name)}${gain>0?` · +${gain}% HP`:''}`});caption(`${sideName(e.s)} used <b>${esc(e.item)}</b> on ${esc(e.name)}`,'',e.s);w=800;break}
   case 'status':{const i=vIdx(V,e.s);if(i>=0)V.st[side][i]=e.st;if(!e.st){w=200;break}if(!storyResult({k:'st',name:e.name,st:e.st}))storyAdd({k:'note',s:e.s,icon:'⚠️',html:`${whoName(e.s,e.name)} is ${esc(SNAME[e.st])}`});
    caption(`${whoName(e.s,e.name)} is <b>${esc(SNAME[e.st])}</b>`,'',e.s);w=750;break}
   case 'faint':{const i=vIdx(V,e.s);if(i>=0){V.hp[side][i]=0;V.seen[side][i]=1}feelKO(isMe(e.s));B.mode?.faint?.(isMe(e.s),e);V.semi[e.s]=V.sub[e.s]=false;V.fx[e.s]=[];storyAdd({k:'faint',s:e.s,name:e.name});
    caption(`${whoName(e.s,e.name)} fainted!`,full?pick(['It gave everything it had.','It sways... and crashes to the ground!']):'',e.s);w=1300;break}
   case 'miss':{const why=e.why?{air:'is high in the sky',ground:'is underground',water:'is underwater'}[e.why]||'is out of reach':'avoided the attack';
    if(!storyResult({k:'miss',name:e.name}))storyAdd({k:'note',s:e.s,html:`${whoName(e.s,e.name)} ${why}`});pop(e.s,'Miss','miss');caption(`Missed! ${whoName(e.s,e.name)} ${esc(why)}`,'',e.s);w=800;break}
   case 'msg':{if(e.bp!=null&&V.bo)(V.bo[e.bp]??={})[e.bk]=e.bv;const s=e.c==='b'?0:e.c==='r'?1:null;storyAdd({k:'note',s,text:e.s});caption(esc(e.s),'',s);w=700;break}
   case 'wx':{V.weather=e.w;if(!e.w){w=100;break}const t={sun:'The sunlight turned harsh',rain:'It started to rain',sand:'A sandstorm kicked up',snow:'It started to snow',wind:'Mysterious strong winds are protecting Flying-type Pokémon'}[e.w]||'The weather changed';storyAdd({k:'note',icon:'🌦',text:t});caption(esc(t)+'!');w=800;break}
   case 'tr':V.terrain=e.t;if(!e.t){w=100;break}storyAdd({k:'note',icon:'🌱',text:`${TN[e.t]} covers the battlefield`});caption(`${esc(TN[e.t])} covers the battlefield!`);w=800;break;
   case 'field':{const f=FIELDS[e.f];V.field=e.f;V.weather=S.weather.k===f.w||!S.weather.strong?f.w:V.weather;V.terrain=f.t;banner(f.n);const detail=([f.w&&WN[f.w],f.t&&TN[f.t]].filter(Boolean).join(' + ')||'Neutral conditions')+(S.cfg.clearHz?' · hazards cleared':'');
    storyAdd({k:'field',name:f.n,detail});caption(`Arena changed to <b>${esc(f.n)}</b> · ${esc(detail)}`,full?'The stadium rumbles as the floor splits and rises!':'');w=1800;break}
   case 'surge':{V.rift=e.on?e.r:'';const R=RIFTS[e.r];if(e.on){banner('🌀 '+R[0],'rift');if(typeof feelRift==='function')feelRift();w=1100}else w=300;break}
   case 'end':break}
  drawAll();if(!B.skip)await sleep(w*(S.cfg.speed===.15?0:S.cfg.speed));if(B!==b0){b0.busy=false;return}
  while((B.ai||B.replay)&&!B.skip&&B===b0&&$('#modal')?.classList.contains('on'))await sleep(120);if(B!==b0){b0.busy=false;return}}
 B.skipped=B.skip||S.cfg.speed===.15;B.busy=false;syncView();drawAll();if(!B.ai)controls();if(B.nextView){const next=B.nextView;B.nextView=null;setTimeout(()=>go(next),0)}}
// What one planned action says in words.
function actText(S,p,a){const m=act(S,p),sd=S.sides[sideOf(p)];if(!m)return '';
 if(a.k==='switch')return `swap ${esc(N(m))} for <b>${esc(sd.team[a.to].name)}</b>`;
 if(a.k==='item')return `use <b>${esc(BAG[a.id][0])}</b> on ${esc(sd.team[a.on].name)}`;
 if(a.k!=='move')return '';const mv=m.recharging?{n:'Recharge'}:actMove(m,forced(m)||a);const t=a.t!=null&&S.n>1&&act(S,a.t)?` on ${esc(N(act(S,a.t)))}`:'';
 return `${esc(N(m))} will use <b>${esc(mv.n)}</b>${t}`}
// When nobody is acting, the caption shows the rival's declared move or what to do next.
function announceAI(){const S=B.S,me=B.me;const el=$('#announce');if(el)el.innerHTML='';if(B.busy)return;
 if(S.phase==='over')return caption('Battle over');
 if(B.ai&&B.pending&&B.pending.k!=='pass'&&S.cfg.reveal&&S.phase==='choose'){const o=1-me,list=slotActs(S,B.pending).map((a,k)=>actText(S,posOf(o,k),a)).filter(Boolean);
  return caption(list.length>1?`<span class="plans">${list.map(x=>`<span>${x}</span>`).join('')}</span>`:`${sideName(posOf(o,0))}: ${list[0]||''}`,list.length>1?`${esc(S.sides[o].name)}'s plan. Pick your answer.`:'Locked in. Pick your answer below.',posOf(o,0))}
 if(!S.need[me]||B.sent)return caption('Waiting for your opponent…');
 if(B.skipped&&S.phase==='choose'){const last=(B.story?.at(-1)?.rows||[]).filter(r=>r.k==='act'||r.k==='faint').slice(-2).map(r=>r.k==='faint'?`${whoName(r.s,r.name)} fainted`:`${whoName(r.s,r.name)} used <b>${esc(r.mv)}</b>`).join(' · ');if(last)return caption(last,'Choose your move below')}
 // At the start the panel below already asks for the leads, so the caption sets the scene instead.
 caption(S.phase==='lead'?`${FMT[S.n].replace(/^./,c=>c.toUpperCase())} battle · ${S.sides[me].team.length} vs ${S.sides[1-me].team.length} · <b>${esc(FIELDS[S.field]?.n||'')}</b>`:S.phase==='replace'?(S.wait?.kind==='revive'?'Choose who comes back to battle below':'Choose your next Pokémon below'):S.turn<=2&&myBattles().length<3?'Choose your move below. Hold a move to read what it does':'Choose your move below')}
// The trainer's choices for this turn, one slot at a time in double and triple battles.
function draft(){const S=B.S;if(!B.draft||B.draft.d!==S.d)B.draft={d:S.d,a:[],k:0};return B.draft}
function draftSlots(){const S=B.S,me=B.me;
 if(S.phase==='replace')return openSlots(S,me);
 if(S.phase==='lead')return Array.from({length:S.n},(_,k)=>k);
 return Array.from({length:S.n},(_,k)=>k).filter(k=>{const m=act(S,posOf(me,k));return m&&!m.fainted&&!m.cmd})}
function pickSlot(a){B.tab='fight';const S=B.S,D=draft(),slots=draftSlots(),k=slots[D.k];if(S.n===1)return submit(a);
 D.a[k]=a;D.k++;if(D.k>=slots.length){const out=Array.from({length:S.n},(_,j)=>D.a[j]||{k:'pass'});B.draft=null;return submit({k:'multi',a:out})}controls()}
function draftBack(){const D=draft();if(D.k>0){D.k--;D.a[draftSlots()[D.k]]=undefined}controls()}
const chosenMons=()=>(B.draft?.a||[]).filter(Boolean).flatMap(a=>a.k==='switch'?[a.to]:[]);
// What the trainer is asked when a slot has to be filled.
function replaceAsk(S){const w=S.wait,n=w&&esc(N(act(S,w.p)));return!w?'Send in your next Pokémon':w.kind==='revive'?'Who should be revived?':w.kind==='pass'?`Who takes over from ${n}?`:w.kind==='shed'?`Who gets ${n}'s substitute?`:`${n} comes back. Who goes in?`}
// A move that runs over several turns leaves no choice.
function forcedText(S,m,a){const w=forced(m)?.why,n=esc(m.name),mv=esc(actMove(m,a).n);return w==='recharge'?`${n} must recharge this turn.`:w==='charge'?`${n} is ready to finish <b>${mv}</b>.`:m.v.bide?`${n} is storing energy for <b>${mv}</b>.`:`${n} can't stop using <b>${mv}</b>.`}
function controls(){const el=$('#controls');if(!el||!B)return;if(B.replay){el.innerHTML=replayControls();bindReplay();const s=B.S;if(!B.busy)caption(`${esc(s.sides[0].name)} <span class="mute">vs</span> ${esc(s.sides[1].name)}`,s.phase==='over'?'Battle over':'Play, step or drag to any turn');return}const S=B.S,me=B.me;announceAI();if(B.online)netNote();
 document.querySelectorAll('.arena .cmd').forEach(e=>e.classList.remove('cmd'));
 if(B.busy){el.innerHTML=`<div class="playing"><div class="playHead"><span>Turn in progress…</span><button id="skipTurn">Skip ››</button></div><div class="live" id="live" aria-hidden="true">${liveHTML()}</div></div>`;const skip=$('#skipTurn');if(skip)skip.onclick=()=>{B.skip=true;skip.disabled=true};return}
 if(S.phase==='over'){el.innerHTML=`<div class="card overCard ${S.winner===-1?'draw':S.winner===me?'win':'loss'}"><h2>${S.winner===-1?'Draw!':S.winner===me?'You win!':'You lost!'}</h2><button class="pri" id="toRes">See results</button></div>`;$('#toRes').onclick=()=>{view='result';render()};return}
 if(!S.need[me]||B.sent){el.innerHTML=`<div class="card"><p class="waiting"><i></i>${B.online?'Waiting for your opponent…':'Waiting…'}</p></div>`;return}
 const D=draft(),slots=draftSlots(),k=slots[D.k],multi=S.n>1,back=multi&&D.k>0?`<button id="dBack" class="tIco" aria-label="Back to the previous Pokémon" title="Back">${icon('back')}</button>`:'';
 const step_=multi?`<span class="micro">${S.phase==='choose'?'Pokémon':S.phase==='lead'?'Lead':'Pick'} ${D.k+1} of ${slots.length}</span>`:'';
 // In double and triple battles the step ("Pokémon 2 of 3") sits above the heading and Back is a small icon, so the heading keeps its row. Forfeit is in the battle menu.
 if(S.phase==='lead'){drawLead(S);
  el.innerHTML=`<div class="card"><div class="ask">${step_}<h3>${multi?'Choose your leads':'Choose your lead'}</h3>${back?`<div class="ctlTools">${back}</div>`:''}</div><div class="party">${partyBtns(S,me,S.sides[me].team.map((_,i)=>i),chosenMons())}</div></div>`;
  bindSw();bindFF();bindBack();fitWords(el);return}
 if(S.phase==='replace'){el.innerHTML=`<div class="card"><div class="ask">${step_}<h3>${replaceAsk(S)}</h3>${back?`<div class="ctlTools">${back}</div>`:''}</div><div class="party">${partyBtns(S,me,choices(S,me),chosenMons(),S.wait?.p??posOf(me,k))}</div></div>`;bindSw();bindFF();bindBack();fitWords(el);return}
 const p=posOf(me,k),m=act(S,p),lm=legalMoves(S,p);
 if(lm[0].forced){el.innerHTML=`<div class="card">${step_}<p>${forcedText(S,m,lm[0])}</p><div class="row">${back}<button class="pri" id="cont">Continue</button></div></div>`;$('#cont').onclick=()=>pickSlot({k:'move',i:lm[0].i});bindBack();return}
 const ok=new Set(lm.map(x=>x.i));const lock=swLocked(S,me,p),sw=legalSwitches(S,p).length>0,kit=S.sides[me].kit,bagN=S.cfg.bag?Object.values(kit).reduce((a,v)=>a+v,0):0;
 // A phone shows one panel at a time behind the Fight and Pokémon tabs. A wide screen shows both.
 const tab='fight',locked=lock||!sw,nSw=locked?0:legalSwitches(S,p).length;
 if(multi){$('#mon'+p)?.classList.add('cmd');$('#pl'+p)?.classList.add('cmd')}
 el.innerHTML=`<div class="card ctl" data-tab="${tab}">
 <div class="ask">${step_}<h3>What will ${esc(m.name)} do?</h3><div class="ctlTools">${back}<button id="swBtn" class="tIco phoneOnly" ${locked?'disabled':''} aria-label="Switch Pokémon, ${locked?'locked':nSw+' can come in'}" title="Switch">${icon('swap')}<b>${locked?'':nSw}</b></button>${S.cfg.bag?`<button id="bagBtn" class="tIco toolOnly" ${bagN?'':'disabled'} aria-label="Bag, ${bagN} item${bagN===1?'':'s'}" title="Bag">${icon('bag')}<b>${bagN}</b></button>`:''}<button id="logBtn" class="tIco toolOnly" aria-label="Battle log" title="Battle log">${icon('clock')}</button></div></div>
 <div class="pane fight"><div class="moves">${m.mv.map((x,i)=>attackBtn(S,p,m,x,i,ok.has(i))).join('')}
 ${ok.has(-1)?'<button class="mvb" style="--type:#8c9cb0" data-mvi="-1"><b>Struggle</b><small>Out of PP</small></button>':''}</div></div>
 <div class="pane team"><h3>Switch${locked?` <span class="sm mute">${lock?'Temporarily locked':'Can\'t switch right now'}</span>`:''}</h3><div class="party">${partyBtns(S,me,locked?[]:legalSwitches(S,p),chosenMons(),p)}</div><p class="swHint" id="swHint" aria-live="polite"></p></div></div>`;
 el.querySelectorAll('[data-pane]').forEach(b=>b.onclick=()=>{B.tab=b.dataset.pane;b.closest('.ctl').dataset.tab=B.tab;el.querySelectorAll('[data-pane]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
 const swb=$('#swBtn');if(swb)swb.onclick=()=>switchPick(p);
 el.querySelectorAll('[data-mvi]').forEach(b=>b.onclick=()=>{const i=+b.dataset.mvi;const mv=i<0?STRUGGLE:MV[m.mv[i]];
  const then=t=>pickSlot({k:'move',i,...(t!=null?{t}:{})});
  const aims=multi&&i>=0?aimable(S,p,mv):[];if(aims.length>1)targetPick(p,mv,aims,then);else then(aims[0])});
 bindSw();bindFF();bindBack();const bb=$('#bagBtn');if(bb)bb.onclick=()=>bagPick(p);const lb=$('#logBtn');if(lb)lb.onclick=battleLog;swHint(el);fitWords(el)}
// The line under the switch tiles: the best pick and why, or the reasons for the tile under the pointer.
function swHint(el){const h=el.querySelector?.('#swHint');if(!h)return;const tiles=[...el.querySelectorAll('.pane.team [data-tip]')];if(!tiles.length)return;
 const line=(b,lead='')=>`${lead}<b>${esc(b.querySelector('b')?.textContent||'')}</b>: ${esc(b.dataset.tip)}`,best=tiles.find(b=>b.classList.contains('adv-best'));
 const rest=()=>{h.className='swHint '+(best?'best':'');h.innerHTML=best?line(best,'★ Best pick · '):matchMedia('(hover:hover)').matches?'Hover a Pokémon to see why it is marked.':''};rest();
 tiles.forEach(b=>{const show=()=>{h.className='swHint '+([...b.classList].find(c=>c.startsWith('adv-'))||'').slice(4);h.innerHTML=line(b)};b.addEventListener('mouseenter',show);b.addEventListener('focus',show);b.addEventListener('mouseleave',rest);b.addEventListener('blur',rest)})}
// On a phone the Pokémon tab opens this window: the Pokémon that can come in, each with its types, HP, status and the coach's advice; the rest are listed small at the bottom.
function switchPick(p){const S=B.S,me=B.me,sd=S.sides[me],m=act(S,p),lock=swLocked(S,me,p),can=lock?[]:legalSwitches(S,p),skip=chosenMons();
 let help=null;try{help=can.length?switchHelp(S,me,p):null}catch(e){console.warn(e)}
 const ok=sd.team.map((x,i)=>i).filter(i=>can.includes(i)&&!skip.includes(i)),adv=Object.fromEntries(ok.map(i=>[i,help?help(i):null]));
 const rank={best:0,good:1,'':2,risky:3};ok.sort((a,b)=>(rank[adv[a]?.cls||'']??2)-(rank[adv[b]?.cls||'']??2));
 const pct=x=>x.hp>0?Math.max(1,Math.round(x.hp*100/x.maxhp)):0;
 const row=i=>{const x=sd.team[i],a=adv[i],h=pct(x);return `<button class="swRow${a?.cls?' adv-'+a.cls:''}" data-sw="${i}" data-info="b:${me}:${i}"><span class="swPic">${sprite(x,false)}</span><span class="swMain"><span class="swTop"><b class="fitW">${esc(x.name)}</b>${a?.cls==='best'?'<em class="swBest">★ Best pick</em>':''}</span><span class="swTy">${x.ty.map(tchip).join('')}${x.status?`<span class="chip cond ${x.status}">${x.status.toUpperCase()}</span>`:''}</span><span class="swHp"><span class="reserveBar"><i style="width:${h}%;background:${hpCol(h)}"></i></span><small>${h}%</small></span>${a?.tags.length?`<span class="advTags">${a.tags.map(([c,t])=>`<em class="${c}">${icon(c==='off'?'swords':c==='def'?'shield':'warn')}${t}</em>`).join('')}</span>`:''}</span></button>`};
 const gone=i=>sd.team[i].fainted||sd.team[i].hp<=0,rest=sd.team.map((x,i)=>i).filter(i=>!ok.includes(i)).sort((a,b)=>gone(a)-gone(b)).map(i=>{const x=sd.team[i],why=skip.includes(i)?'Chosen':x.fainted||x.hp<=0?'Fainted':sd.on.includes(i)?'On the field':'Can\'t switch in';return `<span class="swMini${why==='Fainted'?' out':''}" data-info="b:${me}:${i}">${sprite(x,false)}<span><b>${esc(x.name)}</b><small>${why}${why==='On the field'?' · '+pct(x)+'%':''}</small></span></span>`}).join('');
 const note=lock?`${esc(m.name)} can't be switched out right now.`:!ok.length?'Nobody can come in right now.':'';
 modal(`<div class="sectionHead sheetHead"><h2>Switch out ${esc(m.name)}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><div class="swSheet">${note?`<p class="swNote">${note}</p>`:''}${ok.length?`<div class="swList">${ok.map(row).join('')}</div>`:''}${rest?`<div class="swRest">${rest}</div>`:''}</div>`,()=>{document.querySelectorAll('#modalc [data-sw]').forEach(b=>b.onclick=()=>{closeModal();pickSlot({k:'switch',to:+b.dataset.sw})});fitWords($('#modalc'))})}
// Long single words (Flamethrower, Crabominable) get a little smaller until they fit, instead of breaking in the middle.
function fitWords(root=document){for(const e of root.querySelectorAll('.fitW')){e.style.removeProperty('font-size');if(!e.clientWidth)continue;let fs=parseFloat(getComputedStyle(e).fontSize),n=0;while(e.scrollWidth>e.clientWidth+1&&fs>10.5&&n++<14){fs-=.5;e.style.setProperty('font-size',fs+'px','important')}}}
if(typeof addEventListener==='function')addEventListener('resize',()=>{clearTimeout(fitWords.t);fitWords.t=setTimeout(()=>fitWords(),120)});
function bindBack(){const b=$('#dBack');if(b)b.onclick=draftBack}
function bindSw(){document.querySelectorAll('[data-sw]').forEach(b=>b.onclick=()=>pickSlot({k:'switch',to:+b.dataset.sw}))}
function bindFF(){const f=$('#ff');if(f)f.onclick=askForfeit}
// What a forfeit costs, said before it happens.
function quitText(){return B?.mode?.k==='run'?'Your Rift Run ends, and every Pokémon in it is lost.':B?.mode?.k==='tower'?'Your climb ends on this floor.':B?.online&&NET.game?.cup?'You drop out of the Rift Cup.':'Your opponent will be declared the winner.'}
// Starting something while a battle is going: the same one carries on; another one asks to forfeit first.
function leaveLive(same,go_){if(!B?.live)return go_();if(same){view='battle';render();return}
 askYesNo('Battle in progress',`Forfeit the battle you are in and start this one? ${quitText()}`,'Forfeit and start','danger').then(ok=>{if(!ok)return;if(B?.live){forfeit(B.me);battleDone()}go_()})}
function askForfeit(){modal(`<h3>Forfeit this battle?</h3><p>${quitText()}</p><div class="row"><button class="danger" id="ffy">Forfeit</button><button id="mclose">Keep fighting</button></div>`,()=>{$('#ffy').onclick=async()=>{closeModal();B.skip=true;while(B?.busy)await sleep(50);if(B?.live)forfeit(B.me)}})}
function targetPick(p,mv,aims,then){const S=B.S;aims=[...aims].sort((a,b)=>isMe(a)-isMe(b));const hd=t=>`<div class="sectionHead sheetHead"><h2>${t}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>`;
 modal(`${hd(mv.c==='X'?`Use ${esc(mv.n)} on…`:`Who should ${esc(mv.n)} hit?`)}<div class="party">${aims.map(q=>{const x=act(S,q),e=mv.c!=='X'&&!isMe(q)&&!S.cfg.hideEff?asSeen(S,q,()=>calc(S,p,q,mv,{roll:100}))?.e:null;return `<button class="partyChoice" data-tg="${q}">${sprite({sp:B.V.look[q]?.sp??x.sp},false)}<span><b>${esc(N(x))}${e!=null&&e!==1?` <em class="tgEff ${e>1?'plus':'minus'}">${e===.5?'½':e===.25?'¼':e}×</em>`:''}</b><small>${q===p?'This Pokémon':isMe(q)?'Your partner':esc(S.sides[sideOf(q)].name)+"'s"} · ${Math.max(1,Math.round(x.hp*100/x.maxhp))}% HP</small></span></button>`}).join('')}</div>`,
 ()=>document.querySelectorAll('[data-tg]').forEach(b=>b.onclick=()=>{closeModal();then(+b.dataset.tg)}))}
// The bag: pick an item, then who it is for. Using an item takes this Pokémon's turn.
function bagPick(p){const S=B.S,me=B.me,sd=S.sides[me],used=(B.draft?.a||[]).filter(a=>a&&a.k==='item').reduce((o,a)=>(o[a.id]=(o[a.id]||0)+1,o),{});
 const items=Object.entries(sd.kit).filter(([id,n])=>n-(used[id]||0)>0);
 modal(`<div class="sectionHead sheetHead"><h2>Bag</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><p class="sm mute">Using an item takes ${esc(act(S,p).name)}'s turn. Items run first, before any attack.</p><div class="party">${items.map(([id,n])=>{const ok=sd.team.some((_,i)=>itemOK(S,me,id,i));return `<button class="partyChoice" data-bag="${id}" ${ok?'':'disabled'}><span><b>${esc(BAG[id][0])} ×${n-(used[id]||0)}</b><small>${esc(BAG[id][1])}${ok?'':' · Nobody needs this now'}</small></span></button>`}).join('')}</div>`,
 ()=>document.querySelectorAll('[data-bag]').forEach(b=>b.onclick=()=>{const id=b.dataset.bag,who=sd.team.map((_,i)=>i).filter(i=>itemOK(S,me,id,i));
  MPEEK=true;try{modal(`<div class="sectionHead sheetHead"><button type="button" class="iconBtn quiet" id="mclose" data-sheetback aria-label="Back to the bag">${icon('back')}</button><h2>Use ${esc(BAG[id][0])} on…</h2></div><div class="party">${who.map(i=>{const x=sd.team[i];return `<button class="partyChoice" data-on="${i}">${sprite(x,false)}<span><b>${esc(x.name)}</b><small>${x.fainted?'Fainted':Math.max(1,Math.round(x.hp*100/x.maxhp))+'% HP'+(x.status?' · '+x.status.toUpperCase():'')+(x.conf?' · Confused':'')}</small></span></button>`}).join('')}</div>`,
   ()=>document.querySelectorAll('[data-on]').forEach(c=>c.onclick=()=>{closeAllModals();pickSlot({k:'item',id,on:+c.dataset.on})}))}finally{MPEEK=false}}))}
// A details window opened from a hold over another window (MPEEK) keeps that window underneath: closing it brings the first one back as it was.
const MSTACK=[];let MPEEK=false;
function modal(h,after){const mc=$('#modalc');if(MPEEK&&$('#modal')?.classList.contains('on')&&mc.firstChild){const fr=document.createDocumentFragment();while(mc.firstChild)fr.append(mc.firstChild);MSTACK.push({fr,key:mc.onkeydown,top:mc.scrollTop,label:mc.getAttribute('aria-label')});mc.onkeydown=null}else if(!MPEEK)MSTACK.length=0;mc.innerHTML=h;delete mc.dataset.rate;mc.setAttribute('aria-label',mc.querySelector('h2,h3')?.textContent.trim()||'Window');if(!$('#modal').classList.contains('on'))MRET={e:document.activeElement,k:focusKey()};$('#modal').classList.add('on');modalInert(true);$('#modalc').scrollTop=0;const c=$('#mclose');if(c)c.onclick=closeModal;after&&after();if(mc.contains&&!mc.contains(document.activeElement))mc.focus({preventScroll:true})}
// While a window is open the page behind it can't be reached with Tab or a screen reader. Closing it gives the focus back to what opened it.
let MRET=null;
function modalInert(on){for(const e of[$('#app'),document.querySelector('nav')])if(e)e.inert=on}
function modalRefocus(){const r=MRET;MRET=null;if(!r?.e||typeof document.contains!=='function')return;const e=document.contains(r.e)&&r.e!==document.body?r.e:r.k?.k?$('#app').querySelector(r.k.k):null;if(e)e.focus({preventScroll:true})}
function closeAllModals(){MSTACK.length=0;closeModal()}
function closeModal(){const prev=MSTACK.pop(),mc=$('#modalc'),offer=!!mc.querySelector('#rjoin');if(prev){mc.innerHTML='';mc.append(prev.fr);mc.onkeydown=prev.key;mc.setAttribute('aria-label',prev.label);mc.scrollTop=prev.top;return}$('#modal').classList.remove('on');$('#modalc').innerHTML='';$('#modalc').onkeydown=null;modalInert(false);modalRefocus();
 // However the "Unfinished battle" window is closed, the battle against the computer that waited behind it is back.
 if(offer&&soloBack())render()}
// A yes/no question in the game's own dialog. Closing the dialog any other way counts as no.
function askYesNo(title,text,yes='OK',yesClass='pri'){
 return new Promise(res=>{let done=false;const end=v=>{if(done)return;done=true;res(v)};
  modal(`<h3>${esc(title)}</h3>${text?`<p class="mute">${esc(text)}</p>`:''}<div class="row askRow"><button id="askNo">Cancel</button><button class="${yesClass}" id="askYes">${esc(yes)}</button></div>`,()=>{
   $('#askYes').onclick=()=>{end(true);closeModal()};$('#askNo').onclick=()=>{end(false);closeModal()};$(yesClass==='danger'?'#askNo':'#askYes').focus();
   const m=$('#modal'),watch=new MutationObserver(()=>{if(!m.classList.contains('on')||!$('#askYes')){watch.disconnect();end(false)}});watch.observe(m,{attributes:true,childList:true,subtree:true});
  });
 });
}
// The phone's Back button: close a window, then open the battle menu, step back inside the Pokédex, or return Home. False lets the app step aside.
globalThis.riftBack=()=>{if(CSEL.el){cselClose();return true}if($('#modal')?.classList.contains('on')){const sb=$('#modalc [data-sheetback]');if(sb){sb.click();return true}closeModal();return true}if(view==='battle'&&B?.replay&&typeof rpExit==='function'){rpExit();return true}if(view==='battle'&&B&&B.live&&!B.busy&&B.draft?.k>0&&B.draft.d===B.S.d){draftBack();return true}if(view==='battle'&&B){battleMenu();return true}if(view==='more'&&MORE_MODES[MORE.page]){modeLeave();return true}if(view==='profile'){profileBack();return true}if(view==='dex'&&DX.ret&&!DX.sheet){dxReturn();return true}if(view==='dex'&&(DX.sheet||DX.open)){if(history.state?.dx||history.state?.dxs)history.back();else if(DX.sheet)dxSheet(false,false);else dxClose();return true}if(navBack())return true;if(view==='more'&&MORE.page){moreOpen(null,true);return true}if(view!=='home'){go('home',true);return true}return false};
function forfeit(s){const S=B.S;if(B.online&&s===B.me)B.net.ff();B.live=false;if(B.rec)B.rec.ff=s;for(const m of S.sides[s].team){if(!m.fainted){m.ffd=true;m.ffHp=Math.max(0,m.hp)/m.maxhp}else m.ffHp=0;m.hp=0;m.fainted=true}S.phase='over';S.winner=1-s;S.forfeit=s;feed(S.timedOut?`${S.sides[s].name} left or ran out of time.`:`${S.sides[s].name} forfeits the battle!`,'t');battleDone();syncView();drawAll();controls()}

// ---------- battle controller ----------
// Held items for a computer trainer's Pokémon: each gets one that suits its stats, types, ability and moves, and no two on a team are the same.
function itemIdeas(b){const s=SP[b.sp],bs=b.bs,ab=b.ab.replace(/^pk_/,''),mv=b.mv.map(i=>MV[i]),att=mv.filter(m=>m.c!=='X'),all=att.length===mv.length&&mv.length>1,ph=att.filter(m=>m.c==='P').length,sp=att.length-ph,fast=bs[5]>=85,frail=bs[0]+bs[2]+bs[4]<225,bulky=bs[0]+bs[2]+bs[4]>=275,has=k=>mv.some(m=>m.key===k),o=[];
 const add=(w,...ks)=>ks.forEach(k=>o.push([k,w]));
 if(['guts','flareboost'].includes(ab))add(9,'flameorb');if(ab==='poisonheal'||ab==='toxicboost')add(12,'toxicorb');
 if(canEvolve(b))add(6,'evio');
 for(const[r,m,a]of[['damprock','raindance','drizzle'],['heatrock','sunnyday','drought'],['smoothrock','sandstorm','sandstream'],['icyrock','snowscape','snowwarning']])if(has(m)||ab===a)add(6,r);
 if(has('reflect')||has('lightscreen')||has('auroraveil'))add(6,'clay');if(mv.some(m=>m.e.sb&&(m.e.sb.atk<0||m.e.sb.spa<0||m.e.sb.def<0)))add(3,'whiteherb');
 if(all){if(ph===att.length)add(fast?3:4,'band');if(sp===att.length)add(fast?3:4,'visor');if(fast)add(3,'scarf');if(bs[4]>=80)add(4,'vest')}
 add(b.ty.includes(7)?0:3,'satchel');if(b.ty.includes(7))add(7,'sludge');add(2,'sitrus');add(1.5,'berry');if(ab==='gluttony'||bulky)add(2,'figy');
 if(att.length>=2)add(fast?4:2,'orb');if(new Set(att.map(m=>m.t)).size>=3)add(3,'belt');if(ph>sp)add(1.5,'muscle');else if(sp)add(1.5,'glasses');
 if(frail)add(4,'charm');if(bulky&&bs[2]>=90)add(3,'shell');if(bulky&&TY.some((_,t)=>eff(t,b.ty)>=2)&&att.length>=2)add(2,'policy');
 const own=att.filter(m=>b.ty.includes(m.t)).sort((x,y)=>y.p-x.p)[0];if(own){const k=Object.keys(TYPE_ITEM).find(k=>TYPE_ITEM[k]===own.t);if(k)add(3,k)}
 const x4=TY.findIndex((_,t)=>eff(t,b.ty)>=4);if(x4>=0){if(x4===12)add(5,'boots');const k=Object.keys(RESIST_BERRY).find(k=>RESIST_BERRY[k]===x4);if(k)add(4,k)}
 if(PARADOX.includes(ab))add(8,'booster');if(ab!=='skilllink'&&att.some(m=>Array.isArray(m.e.multi)&&m.e.multi[1]===5||m.e.multi===10))add(6,'dice');if(bulky)add(1.5,'cloak');if(ph>sp&&att.length>=2)add(1.5,'amulet');if(!b.ty.includes(4)&&!['overcoat'].includes(ab))add(.7,'goggles');
 if(eff(8,b.ty)>=2)add(2,'balloon');return o.filter(x=>x[1]>0&&IT[x[0]])}
function dressTeam(list){const used=new Set();return list.map(b=>{const l=itemIdeas(b).filter(x=>!used.has(x[0]));let r=Math.random()*l.reduce((a,x)=>a+x[1],0);const k=(l.find(x=>(r-=x[1])<=0)||l[0])?.[0];if(!k)return b;used.add(k);return{...b,it:k}})}
function randomParty(excluded,competitive=false){
 // One per species. Mega, Primal, Gigantamax and regional forms the rules allow turn up now and then; the giant ones (over 720) never do.
 const bst=s=>s.bs.reduce((a,v)=>a+v,0),byDex=new Map();
 for(const s of dex){if(!spAllowed(s,cfg.ban)||competitive&&!(bst(s)>=440&&s.mv.some(id=>MV[id].p>0))||s.alt&&(bst(s)>720||!spTags(s).some(k=>['mega','primal','gmax','regional'].includes(k)))||excluded.some(b=>SP[b.sp].dex===s.dex))continue;if(!byDex.has(s.dex))byDex.set(s.dex,[]);byDex.get(s.dex).push(s)}
 const groups=[...byDex.values()],pick=a=>a[Math.floor(Math.random()*a.length)],out=[];
 while(out.length<6&&groups.length){const g=groups.splice(Math.floor(Math.random()*groups.length),1)[0],base=g.filter(s=>!s.alt),alt=g.filter(s=>s.alt);
  const b=build((alt.length&&(!base.length||Math.random()<.3)?pick(alt):pick(base)).id);if(Math.random()<1/32&&canShine(b))b.shiny=true;out.push(b)}
 return dressTeam(out);
}
// The battle rules can switch off groups (Legendary, Mega…). Before a battle, say who sits out and who comes in from the bench.
const banWhy=s=>spTags(s).filter(k=>cfg.ban.includes(k)).map(k=>SP_GROUPS.find(g=>g[0]===k)[1].replace(/s$/,'')).join(', ');
const battleTeam=()=>team.filter(b=>spAllowed(SP[b.sp],cfg.ban)).slice(0,cfg.size);
function rulesCheck(go_){const out=team.slice(0,cfg.size).filter(b=>!spAllowed(SP[b.sp],cfg.ban)),play=battleTeam();if(!out.length)return go_();
 const ins=play.filter(b=>team.indexOf(b)>=cfg.size),row=(b,why)=>`<div class="ruleMon">${sprite(b,false)}<span><b>${esc(b.nick||SP[b.sp].n)}</b><small>${why}</small></span></div>`;
 modal(`<div class="sectionHead sheetHead"><h2>${play.length?'Some Pokémon sit out':'Nobody can battle'}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><div class="ruleCheck">
  <span class="segLabel">Not allowed by the rules</span><div class="ruleMons out">${out.map(b=>row(b,banWhy(SP[b.sp])+' is switched off')).join('')}</div>
  ${ins.length?`<span class="segLabel">Coming in from the bench</span><div class="ruleMons">${ins.map(b=>row(b,'Bench')).join('')}</div>`:''}
  ${play.length&&play.length<cfg.size?`<p class="sm mute">You will battle with ${play.length} Pokémon.</p>`:''}
  <div class="row">${play.length?'<button class="pri" id="rcGo">Battle</button>':''}<button id="rcRules">Change rules</button><button id="rcTeam">Edit team</button></div></div>`,()=>{
  const g=$('#rcGo');if(g)g.onclick=()=>{closeModal();go_()};$('#rcRules').onclick=()=>{closeModal();rTab='battle';go('rules')};$('#rcTeam').onclick=()=>{closeModal();go('team')}})}
function startAI(){soloBack();if(B?.live){view='battle';render();return}if(cfg.ban.length&&!startAI.ok){return rulesCheck(()=>{startAI.ok=1;try{startAI()}finally{startAI.ok=0}})}
 startBattle({})}
// Any battle against the computer. o: mine/foe (builds), name (the opponent), cfg (rules on top of the player's), seed, kits,
// style (how the opponent plays: rain, stall, ghost…), carry (HP, status and PP the player's team starts with), mode ({k, …}: hooks
// for rivals, Rift Run, the daily puzzle and the rest).
// A battle already going is finished first: the player chooses to forfeit it or go back to it.
function startBattle(o={}){
 if(!o.quiet&&SOLO.includes(o.mode?.k||'std'))soloBack(); // the other modes are saved elsewhere, so a waiting battle can go on waiting
 if(B?.live){askYesNo('Battle in progress',`Forfeit the battle you are in and start this one? ${quitText()}`,'Forfeit and start','danger').then(ok=>{if(!ok){if(view==='home')render();return}if(B?.live){forfeit(B.me);battleDone()}if(o.mode?.ok&&!o.mode.ok())return;startBattle(o)});return}
 // A Wi-Fi challenge waiting for an answer: cancel it first, or the two battles would collide.
 if(NET.game&&!NET.game.started){askYesNo('Challenge waiting','Cancel your Wi-Fi challenge and battle the computer instead?','Cancel challenge').then(ok=>{if(!ok)return;leaveGame().then(()=>startBattle(o))});return}
 if(!o.quiet)window.scrollTo(0,0);const c={...cfg,...rtClock(),...(o.cfg||{})},mine=o.mine||battleTeam(),foe=o.foe||randomParty(mine,c.diff==='hard').slice(0,Math.max(1,mine.length));
 if(o.cfg?.reveal==null)c.reveal=revealOn(c);
 const names=[c.me,o.name||c.rival],seed=o.seed??(Math.random()*2**31|0),kits=[o.kit||cfg.kit||BAG_KIT,o.kit1||(c.bag>6?{...BAG_KIT,hyperpotion:2,maxpotion:1}:BAG_KIT)];
 const S=o.state||applyCarry(newBattle(c,[mine,foe],names,seed,kits),o.carry);S.ai=true;if(o.style)S.sides[1-(o.me|0)].style=o.style;
 B={S,me:o.me|0,ai:true,online:false,live:true,V:null,busy:false,pending:null,mode:o.mode||null,
  rec:o.state?(o.rec||null):{v:BATTLE_VERSION,seed,cfg:c,teams:JSON.parse(JSON.stringify([storedTeam(mine),storedTeam(foe)])),names,kits,acts:[],...(o.style?{style:o.style}:{}),...(o.carry?{carry:JSON.parse(JSON.stringify(o.carry))}:{})}};
 syncView();if(o.evs)soloStory(o.evs);if(typeof soloStart==='function')soloStart(o);
 // Closed right after its last blow: it counts now.
 if(o.rec&&S.phase==='over'){B.live=false;battleDone()}else aiPrep();
 if(o.quiet){lobbyPresence();return}view='battle';render();drawAll();if(!o.state)versus();
 if(typeof lobbyPresence==='function')lobbyPresence();feed(o.intro||`Welcome to Pokémon Rift! ${names[0]} versus ${names[1]}, ${FMT[S.n]} battle, ${S.sides[0].team.length} on ${S.sides[1].team.length}, level ${S.cfg.lvl}!`,'t');controls();
 B.mode?.start?.()}
function aiPrep(){const S=B.S,o=1-B.me,b=B,d=S.d;B.pending=S.need[o]?(B.mode?.ai||aiChoose)(S,o):{k:'pass'};B.sent=false;
 // A Hard rival thinks its choice through once the screen is drawn (straight away if it has to announce it).
 if(!S.need[o]||B.mode?.ai||S.cfg.diff!=='hard'||S.phase!=='choose')return;
 const think=()=>{if(B!==b||!b.live||b.sent||S.d!==d||!b.pending)return;try{b.pending=aiThink(S,o)}catch(e){console.error('rival',e)}};if(S.cfg.reveal)think();else setTimeout(think,60)}
async function submit(a){const S=B.S;if(B.busy||B.sent)return;
 if(B.online){B.sent=true;controls();B.net.send(S.d,a);const G=NET.game,op=G&&G.g.peers().find(p=>p.peer===G.peer);tryAdvance(op?.presence?.acts||{});return}
 const acts=[null,null];acts[B.me]=S.need[B.me]?a:{k:'pass'};acts[1-B.me]=B.pending;B.pending=null;B.sent=true;if(B.rec)B.rec.acts.push(JSON.parse(JSON.stringify(acts)));const ev=playStep(S,acts);B.sent=false;if(B.solo)soloKeep();B.mode?.step?.(S);const b=B;await play(ev);if(B===b)afterStep()}
function afterStep(){const S=B.S;B.mode?.after?.(S);if(S.phase==='over'){B.live=false;battleDone();drawAll();return controls()}
 if(B.ai){aiPrep();if(!S.need[B.me]){submit({k:'pass'});return}}controls()}

// ---------- ratings ----------
// A Pokémon's rating, 1.0 to 10.0. Everything it did is counted in "Pokémon's worth" (1 = one full Pokémon of HP) and compared
// with an even share of the work: the other team's size over its own. How it ended the battle counts on top. null: it never battled.
const rateCurve=x=>Math.round(clamp(1+9*(1-Math.exp(-.633*(x+.08))),1,10)*10)/10;
const rateWord=r=>r>=9?'Outstanding':r>=8?'Great':r>=6.5?'Good':r>=5?'Solid':r>=3.5?'Struggled':'Rough';
const rateCls=r=>r>=7.5?'rhi':r>=5?'rmid':'rlo';
function monRating(S,s,m){const x=m.sx||{},n=k=>x[k]||0;
 if(!n('turns')&&!n('out')&&!n('in')&&!n('blk')&&!n('imm'))return null;
 const pl=(v,w)=>`${v} ${w}${v===1?'':'s'}`,pct=v=>Math.round(v*100)+'%',times=v=>v===1?'once':v+' times',f=[];
 // g: group, t: what happened, v: its worth (negative for mistakes), own: counts as is, not against the share.
 const add=(g,t,v,own=false,bad=false)=>{if(Math.abs(v)>=.005||bad)f.push({g,t,v,own,bad:bad||v<0})};
 add('off',`Dealt damage worth ${pct(n('pct'))} of a Pokémon's HP`,n('pct'));
 add('off',pl(n('ko'),'knockout'),n('ko')*.4);
 add('off',pl(n('se'),'super-effective hit'),n('se')*.05);
 add('sup',`Inflicted ${pl(n('st'),'status condition')}`,n('st')*.3);
 add('sup',`Confused a foe ${times(n('cf'))}`,n('cf')*.15);
 add('sup',`Lowered the other side's stats by ${pl(n('drop'),'stage')}`,n('drop')*.07);
 add('sup',`Raised its team's stats by ${pl(n('up'),'stage')}`,Math.min(.8,n('up')*.1));
 add('sup',`Restored ${pct(n('heal'))} HP`,n('heal')*.8);
 add('sup',`Cured a status condition ${times(n('cure'))}`,n('cure')*.2);
 add('sup',`Set or cleared hazards ${times(n('hz'))}`,Math.min(.6,n('hz')*.2));
 add('sup',`Put up screens or Tailwind ${times(n('scr'))}`,Math.min(.9,n('scr')*.3));
 add('sup',`Changed the weather or terrain ${times(n('wx'))}`,Math.min(.45,n('wx')*.15));
 add('def',`Blocked ${pl(n('blk'),'attack')} with protection`,n('blk')*.1);
 add('def',`Took no damage from ${pl(n('imm'),'attack')}`,n('imm')*.25);
 add('def',`Resisted ${pl(n('res'),'hit')}`,n('res')*.06);
 // A forfeit isn't a knockout: those still standing when the trainer left count with the HP they had.
 const ffd=m.ffd&&m.ffHp>0,hp=ffd?m.ffHp:m.fainted?0:m.hp/m.maxhp,soak=n('in')/m.maxhp;
 if(m.fainted&&!ffd)add('end','Fainted',0,true,true);else add('end',`${ffd?'Left the battle':'Still standing'} with ${pct(hp)} HP`+(n('turns')<3?` after ${pl(n('turns'),'turn')} in battle`:''),(.2+.35*hp)*Math.min(1,n('turns')/3),true); // staying healthy counts for as long as it was in the fight
 // Taking hits is worth something when it lasted: a survivor that soaked damage, or one that healed and took more than its HP before fainting.
 const tank=m.fainted?Math.max(0,soak-1):soak;if(tank>=(m.fainted?.25:.05))add('end',m.fainted?`Took ${pct(soak)} of its HP in damage before fainting`:`Soaked up ${pct(soak)} of its HP in damage`,Math.min(1.5,tank)*.12,true);
 add('err',`Attacked into an immunity ${times(n('waste'))}`,-n('waste')*.15);
 add('err',`Used a resisted move with a far stronger one ready ${times(n('err'))}`,-n('err')*.1);
 add('err',`Hit its own ally for ${pct(n('ff'))} of their HP`,-n('ff')*.8);
 const fair=1.3*S.sides[1-s].team.length/S.sides[s].team.length;
 const score=f.reduce((a,p)=>a+(p.own?p.v:p.v/fair),0),sum=g=>f.filter(p=>p.g===g).reduce((a,p)=>a+p.v,0);
 const off=sum('off'),sup=sum('sup'),def=sum('def')+Math.min(1.5,tank)*.12;
 const role=n('ko')>=3?'Sweeper':off<.15&&sup<.15&&def<.15?(m.fainted?'Outplayed':'Reserve'):off>=Math.max(sup,def)*1.5?'Attacker':sup>=def?'Support':'Tank';
 return{r:rateCurve(score),score,f,fair,role}}
// A trainer's rating: the result, the damage trade, how the team played, and the choices made. acc: the coach's replay check (yours only).
function teamRating(S,s,acc){const sd=S.sides[s],od=S.sides[1-s],left=alive(S,s),theirs=alive(S,1-s),pl=(v,w)=>`${v} ${w}${v===1?'':'s'}`;
 const mons=sd.team.map(m=>monRating(S,s,m)).filter(Boolean);
 const result=S.forfeit===s?0:S.winner===s?.6+.4*left/sd.team.length:S.winner===-1?.5:.3*(1-theirs/od.team.length);
 const dealt=sd.team.reduce((a,m)=>a+(m.sx.pct||0),0),lost=sd.team.reduce((a,m)=>a+m.sx.in/m.maxhp,0),trade=dealt+lost?dealt/(dealt+lost):.5;
 const avg=mons.length?mons.reduce((a,x)=>a+x.r,0)/mons.length:5;
 const misW=sd.mis.reduce((a,x)=>a+x.w,0),plays=Math.max(1,(S.turn-1)*S.n),checks=clamp(.9-misW/plays*1.2,0,.9); // no blunders spotted is not the same as perfect play
 const coach=acc&&acc.n?clamp((acc.top+.6*acc.ok)/acc.n-acc.bad/acc.n*.3,0,1):null,decide=coach==null?checks:(checks+coach)/2;
 const parts=[
  {k:'Result',w:.3,v:result,t:S.forfeit===s?'Forfeited':S.winner===s?`Won with ${left} of ${sd.team.length} left`:S.winner===-1?'A draw':(od.team.length-theirs?`Lost, but knocked out ${od.team.length-theirs} of ${od.team.length}`:'Lost without a knockout')},
  {k:'Damage trade',w:.25,v:trade,t:`Dealt ${Math.round(dealt*100)}% HP in total, took ${Math.round(lost*100)}%`},
  {k:'Team play',w:.25,v:avg/10,t:`Average Pokémon rating ${avg.toFixed(1)}`},
  {k:'Decisions',w:.2,v:decide,t:(coach!=null?`${acc.top+acc.ok} of ${acc.n} choices were the best or close to it`+(acc.n-acc.top-acc.ok?`, ${acc.n-acc.top-acc.ok} could have been better`:''):sd.mis.length?`${pl(sd.mis.length,'wasted or risky play')}`:'No wasted or risky plays spotted')}];
 return{r:Math.round((1+9*parts.reduce((a,p)=>a+p.w*p.v,0))*10)/10,parts,coach:coach!=null}}
function rateSheet(S,s,i){const sd=S.sides[s],acc=s===B.me?COACH_OUT.get(S)?.items?.acc:null;
 const head=(pic,title,sub,r)=>`<div class="sectionHead sheetHead"><h2>Rating</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="rsTop">${pic}<div><b>${title}</b><small>${sub}</small></div><span class="rsNum ${rateCls(r)}">${r.toFixed(1)}<small>/10</small></span></div>`;
 if(i==null){const t=teamRating(S,s,acc);modal(head(`<span class="rIco">${icon(s===B.me?'shield':'swords')}</span>`,s===B.me?'You':esc(sd.name),rateWord(t.r)+' battle',t.r)+
  `<ul class="rsMeters">${t.parts.map(p=>`<li><div><b>${p.k}</b><small>${esc(p.t)}</small></div><span class="rsMeter"><i class="${rateCls(p.v*10)}" style="width:${Math.max(2,p.v*100)}%"></i></span><em>${(p.v*10).toFixed(1)}</em></li>`).join('')}</ul>
  <p class="rsNote">Result counts 30%, damage trade 25%, team play 25% and decisions 20%.${s===B.me?t.coach?' Decisions are checked by replaying your choices against every other option.':' Your choices are still being checked; this updates when it’s done.':''}</p>`);$('#modalc').dataset.rate=s===B.me&&!t.coach?'team':'';return}
 const m=sd.team[i],x=monRating(S,s,m);if(!x)return;const big=Math.max(.01,...x.f.map(p=>Math.abs(p.own?p.v:p.v/x.fair)));
 const G={off:'Attack',sup:'Support',def:'Defence',end:'Battle end',err:'Mistakes'};
 modal(head(`<span class="rsPic">${sprite(m,false)}</span>`,esc(m.name),`${x.role} · ${rateWord(x.r)}`,x.r)+
  `<div class="rsGroups">${Object.keys(G).map(g=>{const l=x.f.filter(p=>p.g===g);return l.length?`<section><h4>${G[g]}</h4><ul class="rsFacts">${l.map(p=>`<li class="${p.bad?'neg':'pos'}"><span>${esc(p.t)}</span>${p.v?`<span class="rsMeter"><i style="width:${Math.max(4,Math.abs(p.own?p.v:p.v/x.fair)/big*100)}%"></i></span>`:''}</li>`).join('')}</ul></section>`:''}).join('')}</div>
  <p class="rsNote">Measured against an even share of the work: beating ${(e=>Number.isInteger(e)?e:e.toFixed(1))(S.sides[1-s].team.length/sd.team.length)} of the other team's ${S.sides[1-s].team.length} Pokémon. Staying in the fight with HP left counts on top. Longer bars counted for more.</p>`)}

// ---------- results ----------
// The second button on the results: back to the mode's page, Home for one-off battles, or Edit team for ordinary ones.
function resultSecond(){const k=B.mode?.k,M={daily:['daily','puzzle','Daily Rift'],rival:['rivals','swords','Rivals'],ghost:['rivals','ghost','Rivals']}[k];
 if(M)return `<button type="button" id="rsMode" data-mpage="${M[0]}">${icon(M[1])}${M[2]}</button>`;
 if(k==='run'||k==='tower')return '';
 if(k==='whatif'||k==='draft'||B.online&&(NET.game?.cup||NET.game?.draft))return `<button type="button" data-go2="home">${icon('home')}Home</button>`;
 return `<button data-go2="team">${icon('edit')}Edit team</button>`}
function resultV(){const S=B.S,me=B.me,op=1-me,played=S.turn>1;const all=[];S.sides.forEach((sd,s)=>sd.team.forEach((m,i)=>all.push({m,s,i,R:monRating(S,s,m)})));
 const score=x=>x.m.sx.ko*3+x.m.sx.out/x.m.maxhp*2+(x.m.fainted?0:1);
 const best=s=>all.filter(x=>x.s===s).sort((a,b)=>(b.R?.score??-9)-(a.R?.score??-9)||score(b)-score(a))[0];
 const hits=all.filter(x=>x.m.sx.best).sort((a,b)=>b.m.sx.best.d-a.m.sx.best.d);
 const close=all.filter(x=>!x.m.fainted&&x.m.sx.close<1).sort((a,b)=>a.m.sx.close-b.m.sx.close)[0]||all.filter(x=>x.m.sx.close<1).sort((a,b)=>a.m.sx.close-b.m.sx.close)[0];
 const fk=Object.entries(S.fieldKOs).sort((a,b)=>b[1]-a[1])[0];
 const myMis=S.sides[me].mis;
 const rateBtn=s=>{const t=teamRating(S,s,s===me?COACH_OUT.get(S)?.items?.acc:null);return `Rating <b>${t.r.toFixed(1)}</b>`};
 // coverage advice
 const foes=S.sides[op].team;const weak=foes.filter(f=>!S.sides[me].team.some(m=>m.mv.some(x=>MV[x].c!=='X'&&eff(MV[x].t,f.ty)>=2)));
 const tips=[];if(weak.length)tips.push(`No one on your team had a super-effective attack against ${weak.map(f=>f.name).join(', ')}. A coverage move aimed at ${[...new Set(weak.flatMap(f=>TY.map((t,i)=>i).filter(i=>eff(i,f.ty)>=2)))].slice(0,3).map(i=>TY[i]).join(', ')} would help.`);
 if(!S.sides[me].team.some(m=>m.mv.some(x=>MV[x].c==='X')))tips.push('Your team has no status, setup or hazard moves. One boosting move (Swords Dance, Calm Mind, Dragon Dance) on a fast attacker can turn one safe turn into a sweep.');
 if(S.sides[me].team.every(m=>m.it==='satchel'))tips.push('Leftovers restores HP at the end of each turn. Switching into a resisted attack can give a teammate time to recover.');
 if(myMis.length)tips.push('Check matchups before attacking: '+myMis.length+' of your turns were spent on resisted, immune or risky plays.');
 if(S.cfg.rotate)tips.push(`Plan around the arena clock: it changes ${S.cfg.every===1?'every turn':`every ${S.cfg.every} turns`} and ${S.cfg.clearHz?'wipes hazards, so set them right after a change':'keeps hazards'}.`);
 const won=S.winner===me,draw=S.winner===-1;
 const strip=s=>`<span class="rhTeam">${S.sides[s].team.map(m=>`<span class="rhMon${m.fainted?' out':''}" title="${esc(m.name)}${m.fainted?' · fainted':''}">${sprite(m,false)}</span>`).join('')}</span>`;
 const pic=m=>`<span class="hlPic">${sprite(m,false)}</span>`;
 const monKey=m=>{for(const s of [0,1]){const i=S.sides[s].team.indexOf(m);if(i>=0)return ` data-info="b:${s}:${i}"`}return ''};
 const hl=(label,m,main,sub='',f=null)=>`<div class="hl"${f?` data-info="a:${FIELDS.indexOf(f)}"`:m?monKey(m):''} style="--type:${m?TC[m.ty[0]]:f?f.bg[2]:'#ffbc54'}">${m?pic(m):f?`<span class="hlPic hlArena">${arenaPic(FIELDS.indexOf(f))}</span>`:`<span class="hlPic hlIcon">${icon('arena')}</span>`}<div><span class="micro">${label}</span><b>${main}</b>${sub?`<small>${sub}</small>`:''}</div></div>`;
 // Damage reads in % of a Pokémon's HP, as it did in battle.
 const dP=m=>Math.round((m.sx.pct||0)*100),tP=m=>Math.round(m.sx.in*100/m.maxhp);
 const mvp=s=>{const x=best(s);return x?hl(s===me?'Your best':`${esc(S.sides[s].name)}'s best`,x.m,esc(x.m.name),`${x.m.sx.ko} KO${x.m.sx.ko===1?'':'s'} · ${dP(x.m)}% damage`):''};
 // One row per Pokémon: picture, name, health, knockouts, damage bars and rating. Bars share one scale so both teams compare.
 const top=Math.max(1,...all.flatMap(x=>[dP(x.m),tP(x.m)])),mvpMon=won||draw?best(me):best(op);
 const bar=(label,cls,v)=>`<span class="sbBar ${cls}"><small>${label}</small><span><i style="width:${v?Math.max(3,v/top*100):0}%"></i></span><b>${v}%</b></span>`;
 const statRow=x=>{const p=x.m.fainted?0:Math.max(1,Math.round(x.m.hp*100/x.m.maxhp)),r=x.R?.r;return `<li class="sbRow${x.m.fainted?' out':''}" data-info="b:${x.s}:${x.i}">${pic(x.m)}<div class="sbName"><b>${esc(x.m.name)}</b><small>${x.m.fainted?(x.m.ffd?'Forfeited':'Fainted'):p+'% HP'}${x.m.sx.ko?` <span class="sbKO">${x.m.sx.ko} KO${x.m.sx.ko===1?'':'s'}</span>`:''}</small></div>
 <div class="sbBars">${bar('Dealt','dealt',dP(x.m))}${bar('Taken','taken',tP(x.m))}</div>${r==null?`<span class="rate none" title="Didn’t get to battle">–</span>`:`<button type="button" class="rate ${rateCls(r)}" data-rate="${x.s}:${x.i}" title="Rating out of 10: tap for details">${r.toFixed(1)}</button>`}</li>`};
 const statTable=s=>`<div class="card statCard ${s===me?'you':'foe'}"><div class="sbHead"><span class="rIco">${icon(s===me?'shield':'swords')}</span><h3>${s===me?'Your team':esc(S.sides[s].name)+"'s team"}</h3><button type="button" class="sbRate" id="rate${s}" data-rate="${s}" title="Trainer rating out of 10: tap for details">${rateBtn(s)}</button></div>${s===op&&B.mode?.sub?`<p class="sbStyle">${esc(B.mode.sub)}</p>`:''}<ul class="board">${all.filter(x=>x.s===s).map(statRow).join('')}</ul></div>`;
 const fixes=myMis.slice().sort((a,b)=>b.w-a.w).slice(0,3).map(x=>`Turn ${x.t}: ${x.s}.`);
 // The coach (coach.js) replays each choice against the alternatives. Until it is done, or for a battle it has no record of, the simple checks above stand in.
 const plain=()=>`<ul>${[...fixes,...tips].slice(0,4).map(t=>`<li>${esc(t)}</li>`).join('')||'<li>No clear mistakes, and your team covered every matchup. Keep it up.</li>'}</ul>`;
 const coachHTML=out=>!out?plain():(out.verdict?`<p class="coachVerdict">${esc(out.verdict)}</p>`:'')+(!out.items.length?`<p class="coachNone">No clear mistakes: every choice was about as good as anything else you could have done.</p>`
  :`<ol class="coach">${out.items.map(x=>`<li class="c-${x.kind}"><div class="cHead">${x.turn?`<span class="cTurn">Turn ${x.turn}</span>`:''}<b>${esc(x.head)}</b></div><p>${esc(x.text)}</p></li>`).join('')}</ol>`);
 const known=COACH_OUT.get(S),ready=known&&!known.busy;
 if(!ready&&played)analyzeBattle(S,me,items=>{if($('#modal')?.classList.contains('on')&&$('#modalc').dataset.rate==='team')rateSheet(S,me,null);const el=$('#coachBody');if(el)el.innerHTML=coachHTML(items);const rt=$('#rate'+me);if(rt)rt.innerHTML=rateBtn(me);const mc=$('#momCard');if(mc&&items){mc.outerHTML=momentumHTML(momentumSeries(S,me),momMarks(items.items),S.sides[op].name);bindMomentum()}});
 return `<div class="resultHero ${draw?'draw':won?'win':'loss'}">${won?`<div class="confetti" aria-hidden="true">${Array.from({length:26},(_,i)=>`<i style="--x:${(i*37)%100};--d:${(i*53)%90};--c:${['#ffbc54','#89a6ff','#75e8bf','#ff715e','#f08ed6'][i%5]}"></i>`).join('')}</div>`:''}
 <div class="resultText"><div class="rhChips"><span>${S.turn-1} turn${S.turn===2?'':'s'}</span><span>${(FMT[S.n]||'single').replace(/^./,c=>c.toUpperCase())} battle</span><span>${B.mode?.label?esc(B.mode.label):B.online?(NET.game?.cup?'Rift Cup':NET.game?.draft?'Draft · nearby':'Nearby player'):'Practice'+({easy:' · Easy',normal:' · Normal',hard:' · Hard'}[S.cfg.diff]||'')}</span>${S.forfeit!=null?`<span class="ff">${icon('flag')}${esc(S.sides[S.forfeit].name)} ${S.timedOut?'left or ran out of time':'forfeited'}</span>`:''}</div>
 <h1>${draw?'A draw!':won?'You win!':esc(S.sides[S.winner].name)+' wins'}</h1>${B.mode?.endHTML?B.mode.endHTML(S):''}
 <div class="rhScore"><div class="rhSide you"><span class="rhWho">You</span><b>${alive(S,me)}</b>${strip(me)}</div><i>–</i><div class="rhSide foe"><span class="rhWho">${esc(S.sides[op].name)}</span><b>${alive(S,op)}</b>${strip(op)}</div><small class="rhNote">Pokémon left standing</small></div></div>
 ${mvpMon&&mvpMon.m.sx.out?`<div class="mvp" style="--type:${TC[mvpMon.m.ty[0]]}"><div class="mvpArt">${sprite(mvpMon.m,false)}</div><span class="mvpTag">★ ${mvpMon.s===me?'':esc(S.sides[mvpMon.s].name)+"'s "}MVP</span><b>${esc(mvpMon.m.name)}</b><small>${mvpMon.m.sx.ko} KO${mvpMon.m.sx.ko===1?'':'s'} · ${dP(mvpMon.m)}% damage</small></div>`:''}
 <div class="row resultBtns"><button class="pri" id="again">${icon(B.online?(NET.game?.cup?'cup':'friends'):'play')}${B.online?(NET.game?.cup?'Back to cup':'Back to friends'):esc(B.mode?.againLabel||'New battle')}</button>${resultSecond()}${(B.rec?.teams||B.online&&NET.game?.rec)&&played?`<button type="button" id="rpOpen" class="iconBtn" aria-label="Watch replay" title="Watch replay">${icon('eye')}</button>`:''}</div></div>
 ${!played?`<div class="card noPlay">${icon('flag')}<p><b>No turns were played.</b> ${S.forfeit===me?'You':esc(S.sides[S.forfeit??op].name)} forfeited before the first turn, so there is nothing to rate.</p></div>`:`<h3 class="resultSub">${icon('sparkle')}Highlights</h3><div class="hlGrid">${mvpMon?.s===me&&mvpMon.m.sx.out?'':mvp(me)}${mvpMon?.s===op&&mvpMon.m.sx.out?'':mvp(op)}
 ${hits[0]?hl('Biggest hit',hits[0].m,`${esc(hits[0].m.name)}'s ${esc(hits[0].m.sx.best.mv)}`,`${hits[0].m.sx.best.pct}% to ${esc(hits[0].m.sx.best.on)}`):''}
 ${close?hl('Closest call',close.m,esc(close.m.name),`held on at ${Math.max(1,Math.round(close.m.sx.close*100))}% HP`):''}
 ${fk?hl('Decisive arena',null,esc(FIELDS[fk[0]].n),`${fk[1]} knockout${fk[1]==1?'':'s'} there`,FIELDS[fk[0]]):''}</div>
 ${momentumHTML(momentumSeries(S,me),ready?momMarks(known.items?.items):[],S.sides[op].name)}
 <div class="card tipsCard"><div class="fHead"><span class="rIco">${icon('search')}</span><h3>How to do better next time</h3></div><div id="coachBody">${ready?coachHTML(known.items):'<p class="coachWait"><span class="spin"></span>Replaying your choices against every other option…</p>'}</div></div>
 <div class="grid g2 statGrid">${statTable(me)}${statTable(op)}</div>`}`}

// ---------- bind ----------
function bind(){document.querySelectorAll('[data-go2]').forEach(b=>b.onclick=()=>go(b.dataset.go2));
 const p=$('#playAI');if(p)p.onclick=startAI;const ag=$('#again');if(ag)ag.onclick=()=>{if(B.online){const cup=!!NET.game?.cup;B=null;leaveGame();if(cup)openMode('cup');else go('online')}else if(B.mode?.again)B.mode.again();else startAI()};const rs=$('#resume');if(rs)rs.onclick=()=>{view='battle';render()};
 if(view==='dex')bindDex();if(view==='more')bindMore();
 document.querySelectorAll('[data-rate]').forEach(b=>b.onclick=()=>{const[s,i]=b.dataset.rate.split(':');if(B?.S)rateSheet(B.S,+s,i==null?null:+i)});
 if(view==='team')bindTeam();if(view==='home'){bindHome();bindModeTiles()}
 if(view==='rules'){document.querySelectorAll('[data-seg]').forEach(e=>e.onclick=()=>{const k=e.dataset.seg,v=['diff','narr'].includes(k)?e.dataset.v:+e.dataset.v;cfg[k]=v;fmtFit(k);if(k==='bag'&&v&&!Object.keys(cfg.kit||{}).length)cfg.kit=null;save();render()});
  bindRuleInputs(document);$('#rAdvOpen').onclick=advRules;$('#rSettings').onclick=()=>openMode('settings');document.querySelectorAll('[data-feel]').forEach(e=>e.onchange=()=>{feelSet(e.dataset.feel,e.checked);if(e.dataset.feel==='buzz'&&e.checked)feelBuzz(40)});
  document.querySelectorAll('[data-rtab]').forEach(b=>b.onclick=()=>{rTab=b.dataset.rtab;$('#rulesLayout').dataset.tab=rTab;document.querySelectorAll('[data-rtab]').forEach(x=>x.setAttribute('aria-selected',x===b));window.scrollTo(0,0)});
  const fold=$('#kitFold');if(fold)fold.onclick=()=>{kitOpen=!kitOpen;render();$('#kitFold').focus()};
  document.querySelectorAll('[data-kit]').forEach(e=>e.onclick=()=>{const id=e.dataset.kit,less=e.previousElementSibling==null;cfg.kit=cleanBag({...cleanBag(cfg.kit||BAG_KIT,cfg.bag),[id]:+e.dataset.n},cfg.bag);save();render();
   const pair=[...document.querySelectorAll('[data-kit="'+id+'"]')];(pair[less?0:1].disabled?pair[less?1:0]:pair[less?0:1]).focus()});
  document.querySelectorAll('[data-pool]').forEach(e=>e.onchange=()=>{const i=+e.dataset.pool;cfg.pool=e.checked?[...new Set([...cfg.pool,i])].sort((a,b)=>a-b):cfg.pool.filter(x=>x!==i);save();const n=$('.rFold summary .mute');if(n)n.textContent=poolHint();rulesResetOn()});
  document.querySelectorAll('[data-ban]').forEach(b=>b.onclick=()=>{cfg.ban=toggleOff(cfg.ban,b.dataset.ban);save();render()});const ba=$('#banAll');if(ba)ba.onclick=()=>{cfg.ban=[];save();render()};
  $('#rReset').onclick=async()=>{if(!await askYesNo('Restore default rules?','Format, difficulty, bag, allowed Pokémon and arenas go back to the defaults. Names stay.','Restore','danger'))return;cfg={...DEF_CFG,me:cfg.me,rival:cfg.rival};save();render()}}
 if(view==='result'){bindMomentum();const rm=$('#rsMode');if(rm)rm.onclick=()=>{const p=rm.dataset.mpage;B=null;MORE.page=p;go('more',true);window.scrollTo(0,0)};const ro=$('#rpOpen');if(ro)ro.onclick=()=>{const G=NET.game,r=G?.rec;replayOpen(B.rec||(r&&{v:r.v,seed:r.seed,cfg:cleanCfg(r.cfg),teams:r.teams,names:r.names,kits:r.kits,acts:r.log,me:G.host?0:1}),'result')}}
 if(view==='account')bindAccount();if(view==='online')bindOnline();if(view==='profile')bindProfile();
 if(view==='battle'&&B){
   drawAll();controls();
   
   $('#bMenu').onclick=B.replay?battleLog:battleMenu;
   document.querySelectorAll('[data-aside]').forEach(b=>b.onclick=()=>{const a=b.closest('.battleAside');a.dataset.show=b.dataset.aside;a.querySelectorAll('[data-aside]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
   $('#pace').onclick=()=>{const speeds=[1,.5,.15,1.6];B.S.cfg.speed=speeds[(speeds.indexOf(B.S.cfg.speed)+1)%speeds.length];if(!B.replay){cfg.speed=B.S.cfg.speed;save()}paceSet($('#pace'))};paceSet($('#pace'));
 }}

