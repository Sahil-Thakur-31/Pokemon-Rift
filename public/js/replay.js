// Pokémon Rift: replays. A battle is decided by its rules, teams, seed and every choice made, so that is all a record keeps (rp).
// The viewer plays it again on the battle screen: step through turns, jump with the slider, and "Take over from here"
// turns the replay into a practice battle against the computer from that exact moment (not counted in your record).
function rpBuild(rp){const teams=rp.teams.map(t=>t.map(sanitizeBuild)),c={...DEF_CFG,...rp.cfg,speed:cfg.speed,narr:cfg.narr};if(rp.v&&rp.v!==BATTLE_VERSION){c.v11=true;if(!/-11$/.test(rp.v))c.v10=true;if(!/-1[01]$/.test(rp.v))c.v9=true}
 const S=newBattle(c,teams,rp.names,rp.seed,rp.kits||[BAG_KIT,BAG_KIT]);S.ai=true;applyCarry(S,rp.carry);if(rp.style)S.sides[1-(rp.me|0)].style=rp.style;return S}
// A battle that ended in a forfeit: after the last choice, the leaver's team is out.
function rpFF(S,rp){if(rp.ff==null||S.phase==='over'||!S.sides[rp.ff])return false;for(const m of S.sides[rp.ff].team){if(!m.fainted){m.ffd=true;m.ffHp=Math.max(0,m.hp)/m.maxhp}else m.ffHp=0;m.hp=0;m.fainted=true}
 S.phase='over';S.winner=1-rp.ff;S.forfeit=rp.ff;return true}
// The turn each choice belongs to: [{turn, phase}] for every act, plus the end.
function rpIndex(rp){const S=rpBuild(rp),out=[];for(const a of rp.acts){out.push({turn:S.turn,phase:S.phase});if(S.phase==='over')break;try{step(S,a)}catch(e){console.error('replay',e);break}}
 rpFF(S,rp);out.push({turn:S.turn,phase:S.phase,end:true,winner:S.winner});return out}
// The battle as it stood before act i.
function rpStateAt(rp,i){const S=rpBuild(rp);for(let k=0;k<i&&k<rp.acts.length&&S.phase!=='over';k++)step(S,rp.acts[k]);if(i>=rp.acts.length)rpFF(S,rp);return S}
const rpTurns=R=>Math.max(1,...R.idx.filter(x=>x.phase==='choose').map(x=>x.turn));
// Act index where turn t starts (its first choose step), or the end.
const rpAtTurn=(R,t)=>{const i=R.idx.findIndex(x=>x.phase==='choose'&&x.turn>=t);return i<0?R.idx.length-1:i};
function replayOpen(rp,from,live=null){if(!rp?.acts||!Array.isArray(rp.teams)){modal('<h3>No replay</h3><p>This battle was saved without its replay.</p><button id="mclose">OK</button>');return}
 if(rp.v&&!RECORD_OK(rp.v)){modal('<h3>Replay unavailable</h3><p>This battle was played on an older version of the game.</p><button id="mclose">OK</button>');return}
 if(B?.live){modal('<h3>Battle in progress</h3><p>Finish or forfeit your battle before watching a replay.</p><button id="mclose">OK</button>');return}
 let idx;try{idx=rpIndex(rp)}catch(e){console.error(e);modal('<h3>Replay unavailable</h3><p>This replay could not be played back.</p><button id="mclose">OK</button>');return}
 closeAllModals();const prev=B,back=view;if(view!=='battle'&&view!=='result')navPush();
 const R={rp,idx,i:0,auto:false,prev,back:from||back,live};
 B={S:rpStateAt(rp,0),me:rp.me|0,ai:false,online:false,live:false,V:null,busy:false,pending:null,replay:R,story:[]};
 // Start at the first real turn so the leads are already out.
 rpJump(live?R.idx.length-1:rpAtTurn(R,1),true);view='battle';render();drawAll();controls();
 feed(live?`Watching live: ${rp.names[0]} versus ${rp.names[1]}.`:`Replay: ${rp.names[0]} versus ${rp.names[1]}.`,'t');
 if(live){R.auto=!live.done;let fails=0,busy=false;R.poll=setInterval(async()=>{if(B?.replay!==R){clearInterval(R.poll);return}if(busy||R.live.done)return;busy=true;
  try{const d=await R.live.poll(R.rp.acts.length);fails=0;if(d.log.length){R.rp.acts.push(...d.log);R.idx=rpIndex(R.rp);if(R.auto&&!B.busy)rpNext();else controls()}if(d.done){R.live.done=true;clearInterval(R.poll);if(d.w!=null&&d.w>=0&&B.S.phase!=='over'&&R.rp.names[d.w])feed(`${R.rp.names[d.w]} wins${d.ff!=null&&R.rp.names[d.ff]?`: ${R.rp.names[d.ff]} forfeited`:''}.`,'t');controls()}}
  catch{if(++fails>=5){R.live.done=true;R.live.lost=true;clearInterval(R.poll);feed('Lost touch with the players. You can still look back through the battle.','x');controls()}}busy=false},2000)}}
function rpJump(i,quiet){const R=B.replay;R.i=Math.max(0,Math.min(i,R.idx.length-1));B.S=rpStateAt(R.rp,R.i);B.V=null;B.drawn=null;syncView();
 if(!quiet){B.story=[];feed(`Jumped to ${R.idx[R.i].end?'the end':'turn '+R.idx[R.i].turn}.`,'t');const ar=$('#arena');if(ar)ar.dataset.scene='';drawAll();controls()}}
// Plays the next turn with the usual animation (every step until the turn number moves on).
async function rpNext(){const R=B?.replay,b=B;if(!R||B.busy)return;
 if(R.i>=R.rp.acts.length&&B.S.phase!=='over'&&rpFF(B.S,R.rp)){R.auto=false;feed(`${B.S.sides[R.rp.ff].name} forfeits the battle!`,'t');syncView();drawAll();controls();return}
 if(R.i>=R.rp.acts.length||B.S.phase==='over'){if(!R.live||R.live.done||B.S.phase==='over')R.auto=false;controls();return}
 const t=B.S.turn;do{const ev=step(B.S,R.rp.acts[R.i]);R.i++;await play(ev);if(B!==b||!B?.replay)return}while(R.i<R.rp.acts.length&&B.S.phase!=='over'&&B.S.turn===t);
 controls();if(R.auto&&(R.i<R.rp.acts.length||R.rp.ff!=null&&B.S.phase!=='over'))setTimeout(()=>{if(B===b&&B?.replay?.auto)rpNext()},450)}
function rpExit(){const R=B?.replay;if(!R)return;R.auto=false;clearInterval(R.poll);if(B.busy){B.skip=true}B=R.prev||null;if(B&&R.back==='result'){view='result';render();return}if(!navBack())go(R.back==='battle'?'home':R.back||'profile',true)}
// Take over from the turn shown: a practice battle from this exact moment. The computer plays the other side.
function rpTakeOver(){const R=B?.replay;if(!R||B.busy||B.S.phase!=='choose')return;
 if(NET.game&&!NET.game.started){askYesNo('Challenge waiting','Cancel your Wi-Fi challenge and battle the computer instead?','Cancel challenge').then(ok=>{if(ok)leaveGame().then(rpTakeOver)});return}
 const me=R.rp.me|0,S0=structuredClone(B.S);
 S0.cfg={...S0.cfg,speed:cfg.speed,narr:cfg.narr,diff:R.rp.cfg?.diff||S0.cfg.diff||cfg.diff};S0.cfg.reveal=revealOn({...cfg,diff:S0.cfg.diff});B=null;
 const go1=()=>startBattle({state:structuredClone(S0),me,name:S0.sides[1-me].name,intro:`What if? You take over at turn ${S0.turn}. This practice battle doesn’t count in your record.`,
  mode:{k:'whatif',practice:true,label:'What if',againLabel:'Try again',again:()=>{B=null;go1()}}});go1()}
function replayControls(){const R=B.replay,N=rpTurns(R),cur=R.idx[R.i],t=cur?.end?N:Math.min(N,cur?.turn||1),end=R.i>=R.rp.acts.length||B.S.phase==='over';
 return `<div class="rpBar"><div class="rpTop">${R.live?`<span class="rpTag live${R.live.done?' off':''}"><i></i>${R.live.done?'Ended':'Live'}</span>`:`<span class="rpTag">${icon('play')}Replay</span>`}<b>${end?'Battle over':'Turn '+t}<small> / ${N}</small></b><button type="button" class="iconBtn quiet" id="rpX" aria-label="Close replay">${icon('close')}</button></div>
 <input type="range" class="rpSlide" id="rpSlide" min="1" max="${N+1}" value="${end?N+1:t}" aria-label="Turn" ${B.busy?'disabled':''}>
 <div class="rpBtns"><button type="button" id="rpPrev" aria-label="Previous turn" ${B.busy||R.i<=rpAtTurn(R,1)?'disabled':''}>${icon('undo')}</button>
 <button type="button" class="pri" id="rpPlay" aria-label="${R.auto?'Pause':'Play'}" ${end&&!(R.live&&!R.live.done)?'disabled':''}>${R.auto?'❚❚':icon('play')}<span>${R.auto?(R.live&&end?'Following':'Pause'):R.live&&!R.live.done?'Follow':'Play'}</span></button>
 <button type="button" id="rpStep" aria-label="Next turn" ${B.busy||end?'disabled':''}>${icon('arrow')}</button></div>
 <button type="button" class="rpTake" id="rpTake" ${B.busy||B.S.phase!=='choose'?'disabled':''}>${icon('swords')}Take over from here</button></div>`}
function bindReplay(){const R=B?.replay;if(!R)return;
 $('#rpX').onclick=rpExit;$('#rpTake').onclick=rpTakeOver;
 $('#rpStep').onclick=()=>{R.auto=false;rpNext()};
 $('#rpPlay').onclick=()=>{R.auto=!R.auto;if(R.auto&&!B.busy)rpNext();else controls()};
 $('#rpPrev').onclick=()=>{R.auto=false;const t=B.S.turn;rpJump(rpAtTurn(R,Math.max(1,(B.S.phase==='over'?rpTurns(R)+1:t)-1)))};
 const sl=$('#rpSlide');sl.oninput=()=>{const b=sl.closest('.rpBar').querySelector('.rpTop b');const v=+sl.value,N=rpTurns(R);b.innerHTML=v>N?'Battle over':`Turn ${v}<small> / ${N}</small>`};
 sl.onchange=()=>{R.auto=false;const v=+sl.value;rpJump(v>rpTurns(R)?R.idx.length-1:rpAtTurn(R,v))}}
// The replay of a saved battle (by its time and opponent), when it was kept.
const rpOf=x=>myBattles().find(b=>b.at===x.at&&b.opp===x.opp)?.rp||null;
