// Pokémon Rift: Daily Rift. One puzzle a day, built from the date, so every phone makes the same one: win in 2 turns.
// No critical hits, no damage rolls, the rival announces its move, and the rival's choices are seeded by the battle itself,
// so the same answer always plays out the same way. A solver checks each day's puzzle has a real answer that luck didn't give.
const DLY_OFF=['legendary','mythical','ultrabeast','paradox','totem','mega','primal','gmax','forms'];
const dKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function dHash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function dRng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function dSeeded(seed,fn){const o=Math.random;Math.random=dRng(seed);try{return fn()}finally{Math.random=o}}
// The rival's choice, the same on every phone for the same moment of the same battle.
const dAI=(S,s)=>dSeeded((S.r^Math.imul(S.turn,7919)^Math.imul(s+1,104729)^(S.phase==='replace'?99991:0))>>>0,()=>aiChoose(S,s));
let DLY_POOL=null;
const dPool=()=>DLY_POOL||=dex.filter(s=>!s.alt&&spAllowed(s,DLY_OFF)&&s.mv.filter(i=>MV[i].p>0).length>=2&&(t=>t>=430&&t<=600)(s.bs.reduce((a,v)=>a+v,0)));
// Builds candidate k for a day: two of yours against two of theirs, part-way through a battle.
function dBuild(key,k,names){const R=dRng(dHash(key+'#'+k)),P=dPool(),take=n=>{const out=[];while(out.length<n){const s=P[Math.floor(R()*P.length)];if(!out.some(x=>x.dex===s.dex))out.push(s)}return out};
 const sp=take(4),F=Math.floor(R()*13),seed=dHash(key+'/'+k)|0;
 const c={...DEF_CFG,fmt:1,size:2,rotate:false,every:99,start:F,pool:[F],bag:0,ban:[],surge:false,clock:false,tod:'',season:'',crit:false,rolls:false,sure:true,reveal:true,leadFirst:false,diff:'hard',swRule:'none',hideEff:true,speed:cfg.speed,narr:cfg.narr};
 const S=newBattle(c,[[build(sp[0].id),build(sp[1].id)],[build(sp[2].id),build(sp[3].id)]],names||['You','Rift Keeper'],seed,[{},{}]);S.ai=true;
 step(S,[{k:'switch',to:0},{k:'switch',to:0}]);if(S.phase!=='choose')return null;
 const hp=(m,lo,hi)=>{m.hp=Math.max(1,Math.round(m.maxhp*(lo+R()*(hi-lo))))};
 const[a,b]=S.sides[0].team,[x,y]=S.sides[1].team;hp(a,.35,.95);hp(b,.2,.8);hp(x,.25,.75);hp(y,.15,.6);
 return S}
// Every line of play for side 0 until the battle ends or the turns run out.
function dOpts(S){if(S.phase==='replace')return choices(S,0).map(to=>({k:'switch',to}));return[...legalMoves(S,0).filter(a=>a.i>=0||a.forced),...legalSwitches(S,0).map(to=>({k:'switch',to}))]}
function dRun(S,line,turns){let i=0;while(S.phase!=='over'&&S.turn<=turns){const mine=S.need[0]?line[i++]:{k:'pass'};if(!mine)return S;step(S,[mine,S.need[1]?dAI(S,1):{k:'pass'}])}return S}
function dSolve(S0,turns){const wins=[];let leaves=0;const first=new Set();
 const rec=(S,path)=>{if(S.phase==='over'||S.turn>turns){leaves++;if(S.phase==='over'&&S.winner===0){wins.push(path);first.add(JSON.stringify(path[0]))}return}
  if(!S.need[0]){const c=structuredClone(S);step(c,[{k:'pass'},dAI(c,1)]);return rec(c,path)}
  for(const a of dOpts(S)){const c=structuredClone(S);step(c,[a,c.need[1]?dAI(c,1):{k:'pass'}]);rec(c,[...path,a])}};
 rec(S0,[]);
 // An answer counts when it still wins with other luck (accuracy, added effects): 3 of 4 other seeds.
 const sure=wins.filter(l=>[1,2,3,4].filter(j=>{const c=structuredClone(S0);c.r=(S0.r^Math.imul(j,2654435761))|0;return dRun(c,l,turns).winner===0&&c.phase==='over'}).length>=3);
 const opts=dOpts(S0).length,greedy=(()=>{const c=structuredClone(S0);while(c.phase!=='over'&&c.turn<=turns){const m=c.need[0]?dSeeded(7,()=>aiChoose(c,0)):{k:'pass'};step(c,[m,c.need[1]?dAI(c,1):{k:'pass'}])}return c.phase==='over'&&c.winner===0})();
 return{wins,sure,leaves,first:first.size,opts,greedy}}
// Today's puzzle: the first candidate where an answer exists, the obvious play fails and at most half the first moves can still win.
// Worked out once a day and kept; done in small steps so the page stays responsive.
async function dailyPuzzle(key=dKey()){const saved=ls.get('dailyP',null);if(saved?.d===key&&saved.v===BATTLE_VERSION&&saved.g===2)return saved;
 let best=null;for(let k=0;k<160;k++){await new Promise(r=>setTimeout(r,0));let S;try{S=dBuild(key,k)}catch(e){console.warn('daily',e);continue}if(!S)continue;
  const r=dSolve(S,2);if(!r.sure.length)continue;const score=(r.greedy?2:0)+r.first/r.opts+r.wins.length/r.leaves;
  if(!best||score<best.score)best={k,score,ans:r.sure[0],n:r.sure.length};if(!r.greedy&&r.first/r.opts<=.5)break}
 const p=best?{d:key,v:BATTLE_VERSION,g:2,k:best.k,turns:2,ans:best.ans}:{d:key,v:BATTLE_VERSION,g:2,k:-1};ls.set('dailyP',p);return p}
// Your results: {days:{key:{ok,n,t}}}. Tries are counted when a battle ends.
const dGet=()=>{const r=ls.get('daily',null);return r&&typeof r==='object'&&r.days?r:{days:{}}};
function dStreak(){const days=dGet().days;let n=0;const d=new Date();if(!days[dKey(d)]?.ok)d.setDate(d.getDate()-1);while(days[dKey(d)]?.ok){n++;d.setDate(d.getDate()-1)}return n}
// Up to 400 days are kept, so a long streak keeps counting.
function dKeep(r){const keys=Object.keys(r.days).sort();while(keys.length>400)delete r.days[keys.shift()];ls.set('daily',r)}
function dailyMine(){const t=dGet().days[dKey()];return t?{d:dKey(),ok:t.ok?1:0,n:t.n|0}:null}
// The puzzle is lost once its turns are used up.
const dOver=(S,p)=>{if(S.phase==='over'||S.turn<=p.turns)return false;S.phase='over';S.winner=1;S.need=[false,false];S.wait=null;return true};
// sv: a saved try to carry on with (resume.js).
function dailyPlay(sv){sv=sv?.rec?sv:null;if(!sv)soloBack();if(B?.live&&B.mode?.k==='daily'){view='battle';render();return}const p=sv?sv.rec.p:DLY.p;if(!p||p.k<0)return;if(!sv&&p.d!==dKey()){DLY.p=null;openMode('daily');render();return}const names=[cfg.me==='Guest'?myName():cfg.me,'Rift Keeper'],S=sv?sv.state:dBuild(p.d,p.k,names);if(!S)return;
 startBattle({state:S,rec:{v:BATTLE_VERSION,names,p,acts:[]},...sv,name:'Rift Keeper',intro:`Daily Rift: win within 2 turns. The Rift Keeper announces each move. No critical hits, no damage rolls.`,
  mode:{k:'daily',p,practice:true,label:'Daily Rift',get againLabel(){return dGet().days[p.d]?.ok?'Play again':'Try again'},ai:dAI,
   start:()=>{const r=dGet(),t=r.days[p.d]||{ok:0,n:0};if(t.ok)return;t.n++;r.days[p.d]=t;dKeep(r);if(typeof lobbyPresence==='function')lobbyPresence()},
   after:S=>{if(dOver(S,p))feed('Out of turns! The rift closes.','x')},
   end:S=>{const r=dGet(),t=r.days[p.d]||{ok:0,n:1};if(t.ok)return;if(S.winner===0){t.ok=1;t.t=Date.now()}r.days[p.d]=t;dKeep(r);
    if(typeof lobbyPresence==='function')lobbyPresence()},
   endHTML:S=>{const t=dGet().days[p.d];return `<p class="dlyEnd">${icon('puzzle')}${S.winner===0?`Solved${t?.n>1?` in ${t.n} tries`:' first try'}! Streak: ${dStreak()} day${dStreak()===1?'':'s'}.`:S.sides[0].team.every(m=>m.fainted)?'Your team fell. Read the Keeper’s moves and try another line.':`Out of turns: the Keeper still had ${S.sides[1].team.filter(m=>!m.fainted).map(m=>esc(m.name)).join(' and ')} standing.`}</p>`},
   again:()=>{DLY.p??=p;dailyPlay()}}})}
const DLY={p:null,busy:false};
function dMon(m,mine){const pct=Math.max(1,Math.round(m.hp/m.maxhp*100));return `<div class="dlyMon" data-info="s:${m.sp}"><span class="dlyPic">${sprite(m,true)}</span><div class="dlyInfo"><b>${esc(m.name)}</b><span class="chips">${m.ty.map(t=>tchip(t)).join('')}</span>
 <span class="dlyHp"><i style="width:${pct}%" class="${pct<25?'red':pct<50?'yel':''}"></i></span><small>${pct}% · ${esc(AB[m.ability&&AB['pk_'+m.ability]?'pk_'+m.ability:m.ab]?.[0]||'')}${m.it&&m.it!=='none'?' · '+esc(IT[m.it]?.[0]||''):''}</small>
 <span class="dlyMoves">${m.mv.map(i=>`<span style="--tc:${TC[MV[i].t]}">${esc(MV[i].n)}</span>`).join('')}</span></div></div>`}
function dNearby(){const k=dKey(),me=dailyMine(),rows=(NET.peers||[]).filter(p=>!p.isMe&&p.presence?.dl&&typeof p.presence.dl==='object'&&p.presence.dl.d===k&&typeof p.presence.nm==='string').map(p=>({nm:p.presence.nm.slice(0,20),dl:{ok:p.presence.dl.ok?1:0,n:Math.max(0,+p.presence.dl.n|0)}}));
 const row=(nm,dl,you)=>`<div class="dlyRow${you?' you':''}"><b>${esc(nm)}</b><span class="${dl?.ok?'ok':''}">${dl?.ok?`${icon('shield')}Solved · ${dl.n|0} ${(dl.n|0)===1?'try':'tries'}`:dl?.n?`${dl.n|0} ${(dl.n|0)===1?'try':'tries'} so far`:'Not played yet'}</span></div>`;
 return `<h3 class="runSub">Nearby today</h3><div class="dlyBoard">${row('You',me,true)}${rows.map(p=>row(p.nm,p.dl)).join('')}${rows.length?'':`<p class="mute dlyHint">Players on your Wi-Fi who try today’s puzzle show up here.</p>`}</div>`}
function dailyV(){const k=dKey(),head=`<div class="tgHead"><div>${modeBack()}<h2>Daily Rift</h2></div><span class="dlyDate">${new Date().toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'})}</span></div>`;
 if(!DLY.p||DLY.p.d!==k){if(!DLY.busy){DLY.busy=true;dailyPuzzle(k).catch(e=>{console.warn('daily',e);return{d:k,k:-1}}).then(p=>{DLY.p=p;DLY.busy=false;if(view==='more'&&MORE.page==='daily')render()})}
  return `<div class="morePage dlyPage">${head}<div class="dlyLoad"><span class="runSpin">${icon('spiral')}</span><b>Opening today’s rift…</b></div></div>`}
 const p=DLY.p;if(p.k<0)return `<div class="morePage dlyPage">${head}<p class="mute">No puzzle today. Come back tomorrow.</p></div>`;
 const S=dBuild(p.d,p.k),t=dGet().days[k],st=dStreak(),wk=[...Array(7)].map((_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const x=dGet().days[dKey(d)];return `<i class="${x?.ok?'ok':x?'try':''}${i===6?' now':''}" title="${dKey(d)}"></i>`}).join('');
 return `<div class="morePage dlyPage">${head}
 <div class="dlyHero"><div><span class="micro">Today’s puzzle</span><b>Win in 2 turns</b><small>${esc(FIELDS[S.cfg.start]?.n||'')} · no misses or crits · rival shows its move</small></div>
  <div class="dlyStreak"><b>${st}</b><small>streak</small><span class="dlyWeek">${wk}</span></div></div>
 ${t?.ok?`<p class="dlySolved">${icon('trophy')}Solved${t.n>1?` in ${t.n} tries`:' first try'}!</p>`:''}
 <button type="button" class="pri runGo dlyGo" id="dlyPlay">${icon('play')}${B?.live&&B.mode?.k==='daily'?'Resume':t?.ok?'Play again':t?.n?`Try again <small>· ${t.n} ${t.n===1?'try':'tries'} so far</small>`:'Play'}</button>
 ${!t?.ok&&t?.n>=3&&p.ans?.length?`<button type="button" class="quiet dlyHintBtn" id="dlyHint">${icon('search')}Need a hint?</button>`:''}
 <div class="dlySide"><span class="micro">Rift Keeper</span>${S.sides[1].team.map(m=>dMon(m,false)).join('')}</div>
 <div class="dlySide mine"><span class="micro">You</span>${S.sides[0].team.map(m=>dMon(m,true)).join('')}</div>
 ${dNearby()}</div>`}
function bindDaily(){const b=$('#dlyPlay');if(b)b.onclick=()=>dailyPlay();
 const h=$('#dlyHint');if(h)h.onclick=()=>{const p=DLY.p,S=p&&dBuild(p.d,p.k),a=p?.ans?.[0];if(!S||!a)return;const me=S.sides[0],m=me.team[me.on[0]];
  const txt=a.k==='switch'?`Start by switching to <b>${esc(me.team[a.to]?.name||'')}</b>.`:m&&a.k==='move'?`Start with <b>${esc(m.name)}</b>’s <b>${esc(MV[m.mv[a.i]]?.n||'')}</b>.`:'';if(!txt)return;
  modal(`<div class="sectionHead sheetHead"><h2>Hint</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><p>${txt} The second turn is up to you.</p>`)}}
