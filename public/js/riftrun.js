// Pokémon Rift: Rift Run. A run of seven battles in a row: start with 3 Pokémon picked from 6 offered, win to take one
// Pokémon (or its held item) from the team you beat, and every Pokémon that faints is gone for good. The arenas get harsher
// at every stage: faster arena changes, Rift Surges, hazards that stay, a smarter rival. Lose everything and the run ends.
// State in ls 'run': {phase: pick|ready|reward|over|won, stage, team:[stored builds], offer, foe:{name,k,team}, beaten, fallen:[names], best, runs}
const RUN_STAGES=[
 {n:'Rookie',size:3,bst:[400,480],diff:'normal',every:3,surge:false,clearHz:true,hint:'Gentle start'},
 {n:'Challenger',size:3,bst:[440,520],diff:'normal',every:2,surge:false,clearHz:true,hint:'Arena changes every 2 turns'},
 {n:'Rival',size:4,rival:1,diff:'hard',every:2,surge:true,clearHz:true,hint:'Rift Surges open'},
 {n:'Rival',size:4,rival:1,diff:'hard',every:2,surge:true,clearHz:true,keepScreens:false,hint:'Screens fall when the arena changes'},
 {n:'Rival',size:5,rival:1,diff:'hard',every:1,surge:true,clearHz:true,hint:'Arena changes every turn'},
 {n:'Rival',size:5,rival:1,diff:'hard',every:1,surge:true,clearHz:false,hint:'Hazards stay on'},
 {n:'Rift Warden',size:6,bst:[560,720],diff:'hard',every:1,surge:true,clearHz:false,keepScreens:false,boss:1,hint:'Final battle'}];
const RUN_NAMES=['Tamsin','Ivo','Brisa','Corwin','Lark','Nell','Oskar','Wren','Juno','Pell'];
const runGet=()=>{const r=ls.get('run',null);return r&&typeof r==='object'?r:{phase:'none',best:0,runs:0,wins:0}};
const runSet=r=>ls.set('run',r);
const runRand=n=>Math.floor(Math.random()*n);
function runPool(lo,hi,not=[]){const off=cfg.ban||[];return dex.filter(s=>!s.alt&&spAllowed(s,off)&&s.mv.some(i=>MV[i].p>0)&&!not.includes(s.dex)&&(()=>{const t=s.bs.reduce((a,v)=>a+v,0);return t>=lo&&t<=hi})())}
function runPick(pool,n){const out=[],p=[...pool];while(out.length<n&&p.length)out.push(p.splice(runRand(p.length),1)[0]);return out}
function runStart(){if(runLive()){view='battle';render();return}const r=runGet();const offer=storedTeam(dressTeam(runPick(runPool(420,540),6).map(s=>build(s.id))));
 runSet({...r,phase:'pick',stage:0,team:[],offer,pick:[],fallen:[],taken:[],used:[],started:Date.now()});render()}
// The next foe: two rookies, then four rivals with their style, then the Rift Warden.
function runFoe(r){const st=RUN_STAGES[r.stage],mine=r.team.map(b=>SP[sanitizeBuild(b).sp].dex),size=Math.max(1,Math.min(st.size,r.team.length||st.size));
 // Weather and hazards need an arena that holds still; Trick Room needs screens and rooms to stay.
 const fits=rv=>({rain:st.every>=2,sun:st.every>=2,hazard:st.every>=2||!st.clearHz,room:st.keepScreens!==false})[rv.k]??true;
 if(st.rival){const left=RIVALS.filter(x=>!r.used.includes(x.id)),ok=left.filter(fits),L=ok.length?ok:left,rv=L[runRand(L.length)]||RIVALS[0];r.used.push(rv.id);
  return{name:rv.n,title:rv.t,k:rv.k,rv:rv.id,c:rv.c,team:storedTeam(rivalTeam(rv).slice(0,size))}}
 const pool=runPool(st.bst[0],st.bst[1],mine),team=dressTeam(runPick(pool,size).map(s=>build(s.id)));
 return{name:st.boss?'The Rift Warden':`${st.n} ${RUN_NAMES[runRand(RUN_NAMES.length)]}`,title:st.boss?'Guardian of the Rift':'Rift trainer',k:st.boss?'':'',c:st.boss?'#b46cff':'#89a6ff',team:storedTeam(team)}}
function runBegin(){const r=runGet();if(r.pick.length!==3)return;r.team=r.pick.map(i=>r.offer[i]);r.offer=null;r.pick=[];r.phase='ready';r.stage=0;r.foe=runFoe(r);runSet(r);render()}
const runLive=()=>B?.live&&B.mode?.k==='run';
function runBattle(){if(runLive()){view='battle';render();return}const r=runGet();if(r.phase!=='ready')return;
 // A stage battle that was going when the app closed carries on from its last turn.
 if(r.live?.rec&&!RECORD_OK(r.live.rec.v)){r.live=null;runSet(r);modal('<h3>Battle restarts</h3><p>The game was updated while this stage battle was paused, so it starts again from the beginning. Your team is as it was.</p><button id="mclose">OK</button>')}
 if(r.live?.bid&&r.live.rec?.acts){let sv;try{sv=soloBuild(r.live.rec)}catch{sv=null}
  if(sv)return runStart2(r,sv,r.live)}
 return runStart2(r,null,null)}
function runStart2(r,sv,live){const state=sv?.state,st=RUN_STAGES[r.stage],foe=r.foe,mine=r.team.map(sanitizeBuild),bid=live?.bid||Date.now();if(!live){r.live={bid};runSet(r)}
 const rv=foe.rv&&rivalById(foe.rv),pid=SP[sanitizeBuild(foe.team[0]).sp].pid;let said=-1;const say=t=>rv&&rivalSay(rv.n,t,pid,rv.c);
 startBattle({mine,foe:foe.team.map(sanitizeBuild),name:foe.name,style:foe.k?{k:foe.k}:null,...sv,
  cfg:{fmt:1,size:6,ban:[],bag:0,rotate:true,every:st.every,surge:st.surge,clearHz:st.clearHz,keepScreens:st.keepScreens!==false,diff:st.diff,pool:FIELDS.map((_,i)=>i)},
  intro:state?`Rift Run, stage ${r.stage+1}: back to your battle with ${foe.name}.`:`Rift Run, stage ${r.stage+1} of ${RUN_STAGES.length}: ${foe.name}${foe.title?', '+foe.title+',':''} blocks the way!`,
  mode:{k:'run',ok:()=>{const x=runGet();return x.phase==='ready'&&x.live?.bid===bid},
   step:()=>{const x=runGet();if(x.phase==='ready'&&x.live?.bid===bid&&B?.rec){x.live={bid,rec:B.rec};runSet(x)}},label:`Rift Run · Stage ${r.stage+1}`,get againLabel(){const x=runGet().phase;return x==='reward'?'Pick your reward':x==='won'?'Rift Run':x==='over'?'New run':'Continue run'},
   start:()=>{if(rv&&!state)setTimeout(()=>say(rvPick(rv.hi)),900)},
   faint:mineKO=>{if(!rv||!B||B.S.phase==='over'||said===B.S.turn||Math.random()<.5)return;said=B.S.turn;setTimeout(()=>say(rvPick(mineKO?rv.ko:rv.lost)),500)},
   end:S=>{if(rv&&typeof rvRecord==='function')rvRecord(rv.id,S);runAfter(S,bid)},again:()=>openMode('run'),
   endHTML:S=>{const x=runGet();return `<p class="runEnd">${icon('spiral')}${x.phase==='reward'?`Stage ${x.stage+1} cleared! Pick your reward.`:x.phase==='won'?'The Rift is cleared! You beat all seven stages.':x.phase==='over'?x.spent?`Stage ${x.stage+1} cleared, but nobody is left to go on.`:`Your run ends at stage ${x.stage+1}.`:''}${x.lost?.length?` <span class="mute">Lost for good: ${x.lost.map(esc).join(', ')}</span>`:''}</p>`}}})}
function runAfter(S,bid){const r=runGet();if(r.phase!=='ready'||!bid||r.live?.bid!==bid)return;r.live=null;const side=S.sides[0].team;
 // Fainted Pokémon leave the run for good. Those that sat out (bigger team than the foe's) stay.
 const keep=[],lost=[];r.team.forEach((b,i)=>{const m=side[i];if(m&&m.fainted&&!m.ffd)lost.push(m.name);else if(m&&m.ffd)lost.push(m.name);else keep.push(b)});
 r.team=keep;r.lost=lost;r.fallen=[...(r.fallen||[]),...lost];
 // A stage won while the last of your team went down still counts. Before the last stage the run ends there, with nobody left.
 const win=S.winner===0,last=r.stage>=RUN_STAGES.length-1;r.spent=win&&!keep.length&&!last;
 if(win&&(keep.length||last)){if(r.stage>=RUN_STAGES.length-1){r.phase='won';r.wins=(r.wins||0)+1;r.best=Math.max(r.best||0,RUN_STAGES.length);r.runs=(r.runs||0)+1}else{r.phase='reward';r.beaten=r.foe.team;r.best=Math.max(r.best||0,r.stage+1)}}
 else{r.phase='over';r.best=Math.max(r.best||0,r.stage+(win?1:0));r.runs=(r.runs||0)+1}
 runSet(r)}
// Rewards: recruit one of the beaten Pokémon, or take its held item for one of yours.
function runRecruit(i){const r=runGet(),b=r.beaten?.[i];if(!b)return;const done=t=>{r.team=t;runNext(r)};
 if(r.team.length<6)return done([...r.team,b]);
 modal(`<h3>Your team is full</h3><p>Who leaves to make room for ${esc(sanitizeBuild(b).nick)}?</p><div class="runSwap">${r.team.map((x,j)=>{const m=sanitizeBuild(x);return `<button type="button" data-rel="${j}">${sprite(m,true)}<b>${esc(m.nick)}</b></button>`}).join('')}</div><button id="mclose">Cancel</button>`,
  ()=>document.querySelectorAll('[data-rel]').forEach(x=>x.onclick=()=>{closeModal();const t=[...r.team];t[+x.dataset.rel]=b;done(t)}))}
function runItem(i){const r=runGet(),b=r.beaten?.[i],it=b&&b.it;if(!it||it==='none')return;
 modal(`<h3>Who holds the ${esc(IT[it]?.[0]||it)}?</h3><div class="runSwap">${r.team.map((x,j)=>{const m=sanitizeBuild(x);return `<button type="button" data-hold="${j}">${sprite(m,true)}<b>${esc(m.nick)}</b><small>${esc(IT[m.it]?.[0]||'No item')}</small></button>`}).join('')}</div><button id="mclose">Cancel</button>`,
  ()=>document.querySelectorAll('[data-hold]').forEach(x=>x.onclick=()=>{closeModal();const t=r.team.map(o=>({...o}));t[+x.dataset.hold].it=it;r.team=t;runNext(r)}))}
function runNext(r){r.stage++;r.beaten=null;r.lost=[];r.phase='ready';r.foe=runFoe(r);runSet(r);render()}
function runQuit(){askYesNo('Abandon this run?','Your progress in this run is lost.','Abandon','danger').then(y=>{if(!y)return;if(runLive()){B.mode.end=null;forfeit(B.me);B.live=false;B=null}
 const r=runGet();if(r.phase!=='pick'){r.best=Math.max(r.best||0,r.phase==='reward'?r.stage+1:r.stage||0);r.runs=(r.runs||0)+1}r.phase='none';r.live=null;runSet(r);render()})}
// tap: the picture opens the details (not inside a button, where the whole card is the choice).
const runMon=(b,extra='',cls='',tap=true)=>{const m=sanitizeBuild(b);return `<div class="runMon ${cls}" data-info="${infoB(m)}"><span class="runPic"${tap?tapInfo(m.nick):''}>${sprite(m,true)}</span><b>${esc(m.nick)}</b><span class="chips">${m.ty.map(t=>tchip(t)).join('')}</span>${m.it&&m.it!=='none'?`<small class="runIt">${itemIcon(m.it)}${esc(IT[m.it]?.[0]||'')}</small>`:''}${extra}</div>`};
function runPath(r){return `<ol class="runPath">${RUN_STAGES.map((s,i)=>`<li class="${i<r.stage||r.phase==='won'||r.phase==='reward'&&i===r.stage?'done':i===r.stage+(r.phase==='reward'?1:0)?'now':''}${s.boss?' boss':''}"><span>${s.boss?'👑':i+1}</span></li>`).join('')}</ol>`}
function runV(){const r=runGet(),head=`<div class="tgHead"><div>${modeBack()}<h2>Rift Run</h2></div>${r.phase!=='none'&&r.phase!=='over'&&r.phase!=='won'?`<button type="button" class="iconBtn quiet" id="runQuit" aria-label="Abandon run" title="Abandon run">${icon('flag')}</button>`:''}</div>`;
 let body='';
 if(r.phase==='none'||!r.phase)body=`<div class="runHero"><span class="runSpin">${icon('spiral')}</span><h3>Seven battles. No healing what faints.</h3>
  <ul class="runRules"><li>${icon('ball')}Start with 3 Pokémon</li><li>${icon('trophy')}Win: take a Pokémon or its item</li><li>${icon('warn')}Fainted Pokémon are gone for good</li><li>${icon('plus')}Survivors heal fully between stages</li><li>${icon('swords')}Foes never outnumber you</li><li>${icon('arena')}Arenas get harsher every stage</li></ul>
  <div class="runStats"><span><small>Best</small><b>${r.best?`${r.best}/7`:'—'}</b></span><span><small>Wins</small><b>${r.wins||0}</b></span><span><small>Runs</small><b>${r.runs||0}</b></span></div>
  <button type="button" class="pri runGo" id="runStart">${icon('play')}Start a run</button></div>`;
 else if(r.phase==='pick')body=`<p class="runAsk">Pick <b>3</b> to start your run <span class="mute">${r.pick.length}/3</span></p><div class="runGrid">${r.offer.map((b,i)=>{const m=sanitizeBuild(b);return`<div class="runPickBox"><button type="button" class="runPickBtn${r.pick.includes(i)?' on':''}" data-rpick="${i}" aria-pressed="${r.pick.includes(i)}">${runMon(b,'','',false)}</button><button type="button" class="iconBtn quiet runInfoB" data-tap data-info="${infoB(m)}" aria-label="Details of ${esc(m.nick)}" title="Details">${icon('eye')}</button></div>`}).join('')}</div>
  <button type="button" class="pri runGo" id="runBegin" ${r.pick.length===3?'':'disabled'}>${icon('arrow')}Begin run</button>`;
 else if(r.phase==='ready'){const st=RUN_STAGES[r.stage],f=r.foe,rv=f.rv&&rivalById(f.rv);
  body=`${runPath(r)}<div class="runFoe" style="--rv:${f.c||'#89a6ff'}"><span class="runFoePic">${sprite(sanitizeBuild(f.team[0]),true)}</span><div><span class="micro">Stage ${r.stage+1} · ${esc(st.boss?'Boss':st.n)}</span><b>${esc(f.name)}</b><small>${esc(f.title||'')}${rv?' · '+rv.ic+' '+esc(rv.plan):''}</small></div><button type="button" class="pri rvGo" id="runFight" aria-label="${runLive()||r.live?.rec?'Resume battle':'Battle'}">${icon(runLive()||r.live?.rec?'play':'swords')}</button></div>
  ${runLive()||r.live?.rec?`<button type="button" class="pri runGo" id="runFight2">${icon('play')}Resume battle</button>`:''}
  <div class="runRuleChips">${[`${f.team.length} Pokémon`,st.every===1?'Arena changes every turn':`Arena changes every ${st.every} turns`,st.surge&&'🌀 Rift Surges',!st.clearHz&&'Hazards stay',st.keepScreens===false&&'Screens fall',st.diff==='hard'&&'Sharp rival'].filter(Boolean).map(t=>`<span>${t}</span>`).join('')}</div>
  <h3 class="runSub">Your team <span class="mute">${r.team.length}/6</span></h3><div class="runGrid">${r.team.map(b=>runMon(b)).join('')}</div>
  ${r.fallen?.length?`<p class="runFallen">${icon('warn')}Fallen: ${r.fallen.map(esc).join(', ')}</p>`:''}`}
 else if(r.phase==='reward')body=`${runPath(r)}<div class="runWin">${icon('trophy')}<div><b>Stage ${r.stage+1} cleared!</b><small>Take one Pokémon from ${esc(r.foe.name)}’s team, or its held item.</small></div></div>
  ${r.lost?.length?`<p class="runFallen">${icon('warn')}Lost for good: ${r.lost.map(esc).join(', ')}</p>`:''}
  <div class="runGrid">${r.beaten.map((b,i)=>{const it=b.it&&b.it!=='none';return runMon(b,`<div class="runActs"><button type="button" class="pri iconBtn" data-recruit="${i}" aria-label="Recruit ${esc(sanitizeBuild(b).nick)}" title="Recruit">${icon('userPlus')}</button>${it?`<button type="button" class="iconBtn" data-take="${i}" aria-label="Take ${esc(IT[b.it]?.[0]||'')}" title="Take ${esc(IT[b.it]?.[0]||'')}">${itemIcon(b.it)}</button>`:''}</div>`)}).join('')}</div>
  <button type="button" class="quiet runSkip" id="runSkip">Skip reward ${icon('arrow')}</button>
  <h3 class="runSub">Your team <span class="mute">${r.team.length}/6</span></h3><div class="runGrid">${r.team.map(b=>runMon(b)).join('')}</div>`;
 else{const won=r.phase==='won',done=r.stage+(r.spent?1:0);body=`<div class="runHero ${won?'won':'lost'}"><span class="runSpin">${icon(won?'trophy':'spiral')}</span><h3>${won?'The Rift is cleared!':r.spent?`Stage ${done} cleared, but nobody is left`:`Run over at stage ${r.stage+1}`}</h3>
  <p class="mute">${won?'All seven stages beaten.':`You cleared ${done} stage${done===1?'':'s'}.`} Best: ${r.best||0}/7.</p>
  ${r.fallen?.length?`<p class="runFallen">${icon('warn')}Fallen: ${r.fallen.map(esc).join(', ')}</p>`:''}
  <button type="button" class="pri runGo" id="runStart">${icon('play')}New run</button></div>`}
 return `<div class="morePage runPage">${head}${body}</div>`}
function bindRun(){const c=(id,f)=>{const e=$(id);if(e)e.onclick=f};c('#runStart',runStart);c('#runBegin',runBegin);c('#runFight',runBattle);c('#runFight2',runBattle);c('#runQuit',runQuit);c('#runSkip',()=>{const r=runGet();if(r.phase==='reward')runNext(r)});
 document.querySelectorAll('[data-rpick]').forEach(b=>b.onclick=()=>{const r=runGet(),i=+b.dataset.rpick,k=r.pick.indexOf(i);if(k>=0)r.pick.splice(k,1);else if(r.pick.length<3)r.pick.push(i);runSet(r);render()});
 document.querySelectorAll('[data-recruit]').forEach(b=>b.onclick=e=>{e.stopPropagation();runRecruit(+b.dataset.recruit)});
 document.querySelectorAll('[data-take]').forEach(b=>b.onclick=e=>{e.stopPropagation();runItem(+b.dataset.take)})}
