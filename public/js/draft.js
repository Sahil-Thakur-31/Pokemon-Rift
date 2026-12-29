// Pokémon Rift: draft battles. Both trainers build their teams from one shared pool of 16: each bans 2 at the same time,
// then they pick in turns (1-2-2-2-2-2-1) until both have 6. Against the computer, or with a player on the same Wi-Fi
// when the Draft rule is on (the challenger's rule, as with every rule). Drafted Pokémon use their standard sets.
// Each side drafts as many Pokémon as the team size rule (the challenger's, online); the pool has room for both teams and 4 bans.
const DRAFT_BANS=2,dfPoolSize=n=>n*2+DRAFT_BANS*2;
const DRAFTM={st:null,info:null};
// Picks take turns one by one: side 0, 1, 0, 1… (games before 1.11.1 used 0,1,1,0,0…; kept for a Wi-Fi draft with one).
const draftSide=k=>((k+1)>>1)&1,dfSide=(st,k)=>st.alt?k&1:draftSide(k);
function draftPool(seed,off,n=6){const DRAFT_POOL=dfPoolSize(n);const R=dRng(seed>>>0),bst=s=>s.bs.reduce((a,v)=>a+v,0);
 let P=dex.filter(s=>!s.alt&&spAllowed(s,off)&&bst(s)>=420&&s.mv.some(i=>MV[i].p>0));if(P.length<DRAFT_POOL)P=dex.filter(s=>!s.alt&&bst(s)>=420);
 const out=[];while(out.length<DRAFT_POOL){const s=P[Math.floor(R()*P.length)];if(!out.some(x=>SP[x].dex===s.dex))out.push(s.id)}return out}
function draftNew(o){const n=clamp(o.n|0||6,1,6);return{n,alt:o.alt!==false,pool:draftPool(o.seed,o.off||[],n),bans:[[],[]],picks:[[],[]],sel:[],me:o.me|0,names:o.names,vs:o.vs,code:o.code||'',seed:o.seed,done:false}}
const dfBanned=st=>st.bans[0].length===DRAFT_BANS&&st.bans[1].length===DRAFT_BANS;
const dfTotal=st=>st.picks[0].length+st.picks[1].length;
const dfTurn=st=>dfBanned(st)&&dfTotal(st)<st.n*2?dfSide(st,dfTotal(st)):-1;
const dfTaken=st=>new Set([...(dfBanned(st)?[...st.bans[0],...st.bans[1]]:[]),...st.picks[0],...st.picks[1]]);
// How much the computer wants a Pokémon: strength, types its team lacks, and how hard its moves hit the other team.
function dfValue(id,own,opp){const s=SP[id],bst=s.bs.reduce((a,v)=>a+v,0)/100,have=new Set(own.flatMap(i=>SP[i].ty));
 const fresh=s.ty.filter(t=>!have.has(t)).length*.45,dup=own.some(i=>SP[i].ty.join()===s.ty.join())?-.6:0;
 const hit=opp.reduce((a,i)=>a+Math.max(...s.ty.map(t=>eff(t,SP[i].ty)))*.12,0),fear=opp.reduce((a,i)=>a+Math.max(...SP[i].ty.map(t=>eff(t,s.ty)))*.1,0);
 return bst+fresh+dup+hit-fear+Math.random()*.35}
function dfAI(st,ai=1-st.me){const taken=dfTaken(st),free=st.pool.filter(i=>!taken.has(i)&&!st.bans[ai].includes(i));
 if(st.bans[ai].length<DRAFT_BANS){st.bans[ai]=free.map(i=>[i,dfValue(i,[],[])]).sort((a,b)=>b[1]-a[1]).slice(0,DRAFT_BANS).map(x=>x[0]);return}
 if(dfTurn(st)===ai){const best=free.map(i=>[i,dfValue(i,st.picks[ai],st.picks[1-ai])]).sort((a,b)=>b[1]-a[1])[0];if(best)st.picks[ai].push(best[0])}}
const dfBuilds=list=>list.map(i=>build(i));
// ---------- against the computer ----------
function draftAI(){soloBack();if(B?.live)return leaveLive(B.mode?.k==='draft',draftAI);if(DRAFTM.st?.vs==='net'){openMode('draft');return}
 if(NET.game&&!NET.game.started){askYesNo('Challenge waiting','Cancel your Wi-Fi challenge and draft against the computer?','Cancel challenge').then(ok=>{if(ok)leaveGame().then(draftAI)});return}const seed=Math.random()*2**31|0;
 DRAFTM.st=draftNew({seed,me:0,n:cfg.size,names:[cfg.me==='Guest'?myName():cfg.me,cfg.rival||'Rival'],vs:'ai',off:cfg.ban});dfAI(DRAFTM.st);openMode('draft');render()}
const draftMode=()=>({k:'draft',label:'Draft',againLabel:'Draft again',again:draftAI});
function dfStep(){const st=DRAFTM.st;if(!st)return;
 if(st.vs==='ai'){if(dfTurn(st)===1-st.me){if(!st.aiWait){st.aiWait=1;setTimeout(()=>{if(DRAFTM.st!==st)return;st.aiWait=0;dfAI(st);dfStep()},750)}render();return}
  if(dfTotal(st)>=st.n*2&&!st.done){st.done=true;render();setTimeout(()=>{if(DRAFTM.st!==st)return;if(view!=='more'||MORE.page!=='draft'){st.done=false;return}dfFight(st)},900);return}}
 else dfSend(st);render()}
// The battle after a draft against the computer. If another battle is kept instead, the drafted teams wait with a button.
function dfFight(st){startBattle({cfg:{size:st.n},mine:dfBuilds(st.picks[st.me]),foe:dfBuilds(st.picks[1-st.me]),name:st.names[1-st.me],intro:`Draft battle! ${st.names[0]} versus ${st.names[1]}, teams picked from the same pool.`,
  mode:{...draftMode(),start:()=>{if(DRAFTM.st===st)DRAFTM.st=null}}});if(DRAFTM.st===st&&!st.wait){st.wait=true;if(view==='more')render()}}
function dfBan(){const st=DRAFTM.st;if(!st||st.bans[st.me].length||st.sel.length!==DRAFT_BANS)return;st.note='';st.bans[st.me]=[...st.sel];st.sel=[];dfStep()}
function dfPick(id){const st=DRAFTM.st;if(!st||dfTurn(st)!==st.me||dfTaken(st).has(id)||!st.pool.includes(id))return;st.note='';st.picks[st.me].push(id);st.sel=[];st.pk=null;feelTap?.(true);dfStep()}
// ---------- with a player on the Wi-Fi ----------
// Each side shares its bans (db) and picks (dp) in the battle room. The pool comes from the challenger's seed.
// When both have drafted a full team, each shares it and the battle starts as usual. A player who sits on a choice
// for 90 seconds gets the computer's choice instead, so nobody can stall the draft.
function dfSend(st){const G=NET.game;if(!G||G.code!==st.code)return;const p={};if(st.bans[st.me].length)p.db=st.bans[st.me];p.dp=st.picks[st.me];
 if(dfTotal(st)>=st.n*2&&!st.sent){st.sent=true;p.team=packTeam(dfBuilds(st.picks[st.me]))}G.g.presence(p).catch(()=>{})}
function draftNet(G,peers){const op=peers.find(p=>!p.isMe&&p.presence&&typeof p.presence.nm==='string'&&!p.presence.spec),mine=peers.find(p=>p.isMe);
 const hostP=G.host?mine?.presence:op?.presence;if(!op||!hostP||hostP.seed==null)return;let st=DRAFTM.st;
 if(op.presence.dq){if(st?.code===G.code)DRAFTM.st=null;if(!G.left){G.left=true;leaveGame();if(view==='more'&&MORE.page==='draft')render();modal('<h3>Draft over</h3><p>Your opponent left the draft.</p><button id="mclose">OK</button>')}return}
 if(op.presence.dexVersion!==BATTLE_VERSION){if(!G.warned){G.warned=true;leaveGame();modal('<h3>Different game versions</h3><p>Both trainers need the same version of the game to draft. Update it and try again.</p><button id="mclose">OK</button>')}return}
 // An older game joins with its team and no draft: it can't draft.
 if(G.host&&Array.isArray(op.presence.team)&&!op.presence.db&&!(st?.code===G.code&&dfTotal(st)>=st.n*2)){if(!G.warned){G.warned=true;leaveGame();modal('<h3>They can’t draft yet</h3><p>Their game is older and has no draft battles. Ask them to update, or turn off Draft in Rules.</p><button id="mclose">OK</button>')}return}
 if(!st||st.code!==G.code){const nm=String(op.presence.nm).slice(0,20),off=Array.isArray(hostP.dfo)?hostP.dfo.filter(k=>SP_KEYS.includes(k)):[];
  st=DRAFTM.st=draftNew({seed:+hostP.seed|0,me:G.host?0:1,n:clamp(+hostP.cfg?.size|0||6,1,6),names:G.host?[myName(),nm]:[nm,myName()],vs:'net',code:G.code,off,alt:!!(mine?.presence?.dalt&&op.presence.dalt)});
  G.dn=st.n;if(G.cup)st.cup=G.cup;if(!DRAFTM.tk)DRAFTM.tk=setInterval(dfTick,1000);if(NET.inv){NET.inv=null}lobbyPresence();if(B?.live&&!B.online){}else openMode('draft');dfSend(st)}
 const o=1-st.me,pr=op.presence,ok=a=>Array.isArray(a)&&a.every(i=>Number.isInteger(i)&&st.pool.includes(i));let ch=false;
 if(!st.bans[o].length&&ok(pr.db)&&pr.db.length===DRAFT_BANS&&new Set(pr.db).size===DRAFT_BANS){st.bans[o]=[...new Set(pr.db)].slice(0,DRAFT_BANS);ch=true}
 if(ok(pr.dp)&&pr.dp.length>st.picks[o].length&&dfBanned(st)){for(const id of pr.dp.slice(st.picks[o].length)){if(dfTurn(st)!==o||dfTaken(st).has(id))break;st.picks[o].push(id);ch=true}}
 if(ch){dfSend(st);if(view==='more'&&MORE.page==='draft'||view==='home')render()}}
const DF_TIME=90;
function dfTick(){const st=DRAFTM.st;if(!st||st.vs!=='net'){clearInterval(DRAFTM.tk);DRAFTM.tk=0;return}
 const banP=!st.bans[st.me].length,pickP=dfBanned(st)&&dfTurn(st)===st.me,key=banP?'b':pickP?'p'+dfTotal(st):null;
 if(key!==st.ck){st.ck=key;st.ca=Date.now()}const el=$('#dfClock');if(!key){if(el)el.textContent='';return}
 const left=DF_TIME-(Date.now()-st.ca)/1000;if(el){el.textContent=` · ${Math.max(0,Math.ceil(left))}s`;el.classList.toggle('low',left<=15)}
 if(left>0)return;st.sel=[];st.pk=null;st.note=banP?'Time’s up: banned for you':'Time’s up: picked for you';dfAI(st,st.me);dfStep()}
async function draftLeave(){const st=DRAFTM.st;DRAFTM.st=null;if(st?.vs==='net'&&NET.game?.code===st.code&&!NET.game.started){NET.game.left=true;try{await NET.game.g.presence({dq:1})}catch{}setTimeout(()=>leaveGame(),400)}render()}
// ---------- page ----------
function dfCard(st,id,taken){const s=SP[id],o=1-st.me,bm=st.bans[st.me].includes(id),bo=dfBanned(st)&&st.bans[o].includes(id),own=st.picks[0].includes(id)?0:st.picks[1].includes(id)?1:-1,sel=st.sel.includes(id)||st.pk===id,bst=s.bs.reduce((a,v)=>a+v,0);
 const cls=bm||bo?'ban':own>=0?(own===st.me?'mine':'theirs'):sel?'sel':'',who=bm&&bo?'both':bm?'you':bo?esc(st.names[o]):'';
 return `<button type="button" class="dfMon ${cls}" data-df="${id}" data-info="s:${id}" ${taken.has(id)||bm?'aria-disabled="true"':''}><span class="dfPic">${sprite(build(id),false)}</span><b>${esc(s.n)}</b><span class="chips">${s.ty.map(t=>tchip(t)).join('')}</span><small>BST ${bst}</small>${cls==='ban'?`<i class="dfX">${icon('close')}</i><em class="dfWho${bm&&!bo?' me':''}">By ${who}</em>`:''}</button>`}
function dfStrip(st,s){const l=st.picks[s];return `<div class="dfStrip ${s===st.me?'me':'them'}"><span class="micro">${esc(st.names[s])}</span><div>${[...Array(st.n)].map((_,i)=>l[i]!=null?`<span class="dfSlot on" data-info="s:${l[i]}">${sprite(build(l[i]),false)}</span>`:`<span class="dfSlot"></span>`).join('')}</div></div>`}
function draftV(){const st=DRAFTM.st,head=t=>`<div class="tgHead"><div>${modeBack()}<h2>Draft</h2></div>${t||''}</div>`;
 if(!st)return `<div class="morePage dfPage">${head()}<div class="runHero dfHero"><span class="runSpin">${icon('grid')}</span><h3>Build your team from a shared pool</h3>
  <ul class="runRules"><li>${icon('dice')}${dfPoolSize(cfg.size)} random Pokémon</li><li>${icon('close')}Each side bans 2</li><li>${icon('swap')}Take turns, one pick each</li><li>${icon('swords')}Battle with what you drafted</li></ul>
  <button type="button" class="pri runGo" id="dfAI">${icon('play')}Draft vs ${esc(cfg.rival||'Rival')}</button></div></div>`;
 const turn=dfTurn(st),taken=dfTaken(st),myBan=st.bans[st.me].length>0,o=1-st.me;
 const say=!dfBanned(st)?(myBan?`${esc(st.names[o])} is banning…`:`Ban ${DRAFT_BANS} <span class="mute">${st.sel.length}/${DRAFT_BANS}</span>`):dfTotal(st)>=st.n*2?(st.vs==='net'?'Teams ready! Starting…':'Teams ready!'):turn===st.me?`${st.picks[o].length?`<span class="mute">${esc(st.names[o])} took ${esc(SP[st.picks[o].at(-1)].n)} ·</span> `:''}Your pick <span class="mute">${st.picks[st.me].length+1}/${st.n}</span>`:`${esc(st.names[o])} is picking…`;
 const away=st.vs==='net'&&NET.game?.code===st.code&&NET.game.away?`<p class="dfAway">${icon('wait')}${esc(st.names[o])} lost connection. Waiting for them to come back…</p>`:'';
 const act=!dfBanned(st)&&!myBan?`<button type="button" class="pri dfGo" id="dfBan" ${st.sel.length===DRAFT_BANS?'':'disabled'}>${icon('close')}Ban ${st.sel.length===DRAFT_BANS?st.sel.map(i=>esc(SP[i].n)).join(' & '):''}</button>`
  :turn===st.me&&dfTotal(st)<st.n*2?`<button type="button" class="pri dfGo" id="dfPickGo" ${st.pk!=null&&!taken.has(st.pk)?'':'disabled'}>${icon('plus')}${st.pk!=null&&!taken.has(st.pk)?'Pick '+esc(SP[st.pk].n):'Tap a Pokémon to pick'}</button>`:st.wait?`<button type="button" class="pri dfGo" id="dfFight">${icon('swords')}Battle</button>`:'';
 return `<div class="morePage dfPage">${head(`<button type="button" class="iconBtn quiet" id="dfQuit" aria-label="Leave draft" title="Leave draft">${icon('flag')}</button>`)}
 ${dfStrip(st,o)}${away}
 <div class="dfGrid">${st.pool.map(id=>dfCard(st,id,taken)).join('')}</div>
 <div class="dfDock"><p class="dfSay${turn===st.me||(!dfBanned(st)&&!myBan)?' you':''}">${say}<span id="dfClock" class="dfClock"></span></p>${st.note?`<p class="dfNote">${icon('clock')}${esc(st.note)}</p>`:''}${act}${dfStrip(st,st.me)}</div></div>`}
function bindDraft(){const c=(id,f)=>{const e=$(id);if(e)e.onclick=f};{const st=DRAFTM.st;if(st?.vs==='ai'&&dfTotal(st)>=st.n*2&&!st.done)setTimeout(dfStep,0)}c('#dfAI',draftAI);c('#dfFight',()=>dfFight(DRAFTM.st));c('#dfBan',dfBan);
 c('#dfQuit',()=>{const st=DRAFTM.st;if(st?.vs==='net')askYesNo('Leave the draft?','The challenge ends for both of you.','Leave','danger').then(y=>{if(y)draftLeave()});else draftLeave()});
 document.querySelectorAll('[data-df]').forEach(b=>b.onclick=()=>{const st=DRAFTM.st,id=+b.dataset.df;if(!st||dfTaken(st).has(id))return;
  if(!dfBanned(st)){if(st.bans[st.me].length)return;const k=st.sel.indexOf(id);if(k>=0)st.sel.splice(k,1);else if(st.sel.length<DRAFT_BANS)st.sel.push(id);else{st.sel.shift();st.sel.push(id)}render();return}
  if(dfTurn(st)===st.me){if(st.pk===id)return dfPick(id);st.pk=id;render()}})
 c('#dfPickGo',()=>{const st=DRAFTM.st;if(st?.pk!=null)dfPick(st.pk)})}
