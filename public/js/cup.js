// Pokémon Rift: Rift Cup. One phone hosts a knockout bracket for 2–8 players on the same Wi-Fi; its rules are the cup's rules.
// Everything travels in the nearby list's shared state: the host shares the cup (players, rounds, winners), players share
// that they joined (cj) and their match results (cr). Matches are ordinary Wi-Fi battles in a room named after the match.
// Anyone nearby can watch a match live. The winner keeps a trophy on their profile.
// What this phone (or, in a browser, this tab) keeps about its cup: each tab is a player of its own, so each has its own entry.
const cupOwn={all(){const x=ls.get('cupOwn',null);return x&&typeof x==='object'&&!Array.isArray(x)?x:{}},get(k){return this.all()[PEER]?.[k]??null},
 set(k,v){const a=this.all();for(const p of Object.keys(a))if(p!==PEER&&!(Date.now()-(+a[p]?.at||0)<12*3600e3))delete a[p];a[PEER]={...a[PEER],[k]:v,at:Date.now()};ls.set('cupOwn',a)}};
const CUP={id:null,view:null,host:null,res:[],asked:'',seen:'',lost:0,sig:'',seenAt:0,left:new Set()};
const myTrophies=()=>{const t=ls.get('trophies',[]);return Array.isArray(t)?t:[]};
// The cup a phone hosts is kept on the device, so the host's app closing (Android does that to apps in the background) doesn't end it.
const cupSS={get:()=>cupOwn.get('host'),set:v=>cupOwn.set('host',v&&{...v,sv:Date.now()})};
function cupHostSave(){cupSS.set(CUP.host);lobbyPresence()}
// Picks up what was kept, once, before the first word goes out to the players nearby.
function cupRestore(){if(CUP.rs)return;CUP.rs=1;for(const x of[cupOwn.get('left')].flat())if(typeof x==='string')CUP.left.add(x);const h=cupSS.get();if(!CUP.host&&!CUP.id&&h&&typeof h==='object'&&h.id&&h.st!=='done'&&Date.now()-(h.sv||h.at||0)<6*3600e3){const{sv,...c}=h;CUP.host=c;CUP.id=c.id}
 const j=cupOwn.get('join');if(!CUP.id&&j&&typeof j.id==='string'&&/^[A-Z0-9]{4,8}$/.test(j.id)&&Date.now()-(+j.at||0)<6*3600e3){CUP.id=j.id;CUP.seenAt=Date.now();cupResBack()}}
// The cup a player joined is kept on the device, so a restart of the app doesn't drop them out of it.
const cupJoinedSave=()=>cupOwn.set('join',CUP.id&&!CUP.host?{id:CUP.id,at:Date.now()}:null);
// The results this player reported, for a host that hasn't heard them yet.
function cupResBack(){const l=cupOwn.get('res');CUP.res=Array.isArray(l)?l.filter(x=>Array.isArray(x)&&x[0]===CUP.id).slice(-6):[]}
function cupDrop(msg){CUP.id=null;CUP.asked='';cupJoinedSave();lobbyPresence();if(msg&&view==='more'&&MORE.page==='cup')modal(`<h3>${icon('cup')} Rift Cup</h3><p>${esc(msg)}</p><button id="mclose">OK</button>`)}
// cx: the cups this player chose to leave. Only that (or being in another cup) counts as giving up a match; a phone that was away
// for a while and doesn't name its cup yet does not.
function cupPresence(){cupRestore();const o={cup:null,cj:null,cr:null,cx:CUP.left.size?[...CUP.left].slice(-3):null};if(CUP.host)o.cup=CUP.host;else if(CUP.id)o.cj=CUP.id;if(CUP.res.length)o.cr=CUP.res.slice(-6);return o}
// Cups the nearby players host, checked before use.
function cupsNearby(){const out=[];for(const p of NET.peers||[])try{const c=p.presence?.cup;if(p.isMe||!c||typeof c!=='object'||typeof c.id!=='string'||!/^[A-Z0-9]{4,8}$/.test(c.id))continue;
 if(!Array.isArray(c.pl)||!Array.isArray(c.rd)||!['open','run','done'].includes(c.st))continue;
 const pl=c.pl.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&typeof x[1]==='string').slice(0,8).map(x=>[x[0],x[1].slice(0,20)]);
 const rd=c.rd.slice(0,4).map(r=>Array.isArray(r)?r.slice(0,4).map(m=>Array.isArray(m)?m.slice(0,3).map(v=>v==null?null:clamp(+v|0,-1,7)):[null,null,null]):[]);
 out.push({id:c.id,by:p.peer,nm:String(c.nm||'').slice(0,20),n:clamp(+c.n|0,2,8),st:c.st,cfg:c.cfg&&typeof c.cfg==='object'?c.cfg:{},ban:Array.isArray(c.ban)?c.ban.filter(k=>SP_KEYS.includes(k)):[],pl,rd,ch:c.ch==null?null:clamp(+c.ch|0,0,7),at:+c.at||0})}catch{}return out}
const cupMine=()=>CUP.host||cupsNearby().find(c=>c.id===(CUP.id||CUP.view))||cupsNearby().find(c=>c.st==='run'&&cupMe(c)>=0&&!CUP.left.has(c.id))||null;
const cupMe=c=>c?c.pl.findIndex(x=>x[0]===PEER):-1;
// ---------- hosting ----------
function cupCreate(n){if(CUP.id){modal('<h3>Already in a cup</h3><p>Leave the cup you’re in first.</p><button id="mclose">OK</button>');return}const id=Array.from({length:5},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('');
 CUP.host={id,nm:myName(),n,st:'open',at:Date.now(),cfg:{...packCfg(),draft:!!cfg.draft},ban:cfg.ban,pl:[[PEER,myName()]],rd:[],ch:null};CUP.id=id;cupHostSave();render()}
function cupStart(){const c=CUP.host;if(!c||c.st!=='open'||c.pl.length<2)return;
 for(let i=c.pl.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[c.pl[i],c.pl[j]]=[c.pl[j],c.pl[i]]}
 const P=c.pl.length,slots=P<=2?2:P<=4?4:8,r0=[];for(let i=0;i<slots/2;i++)r0.push([i<P?i:-1,slots-1-i<P?slots-1-i:-1,null]);
 c.rd=[r0];for(let n=slots/4;n>=1;n/=2)c.rd.push([...Array(n)].map(()=>[null,null,null]));c.st='run';cupAdvance(c);cupHostSave();render()}
// Fills in byes and the next round's players from the winners so far.
function cupAdvance(c){for(let r=0;r<c.rd.length;r++)c.rd[r].forEach((m,k)=>{if(m[2]==null&&m[0]!=null&&m[1]!=null){if(m[0]===-1)m[2]=m[1];else if(m[1]===-1)m[2]=m[0]}
  if(m[2]!=null&&r+1<c.rd.length){const nx=c.rd[r+1][k>>1];nx[k&1]=m[2]}});
 const fin=c.rd.at(-1)?.[0];if(fin&&fin[2]!=null&&fin[2]>=0){c.st='done';c.ch=fin[2]}}
function cupHostTick(){const c=CUP.host;if(!c)return;let ch=false;const peers=(NET.peers||[]).filter(p=>!p.isMe);
 if(c.st==='open'){for(const p of peers)if(p.presence?.cj===c.id&&!c.pl.some(x=>x[0]===p.peer)&&c.pl.length<c.n){c.pl.push([p.peer,String(p.presence.nm||'Trainer').slice(0,20)]);ch=true}
  const keep=c.pl.filter((x,i)=>i===0||x[0]===PEER||peers.some(p=>p.peer===x[0]&&p.presence?.cj===c.id));if(keep.length!==c.pl.length){c.pl=keep;ch=true}}
 if(c.st==='run'){
  const quit=i=>i>=0&&c.pl[i]&&c.pl[i][0]!==PEER&&peers.some(p=>{const q=p.presence;return p.peer===c.pl[i][0]&&!!q&&q.cj!==c.id&&(typeof q.cj==='string'||typeof q.cup?.id==='string'||Array.isArray(q.cx)&&q.cx.includes(c.id))});
  c.rd.forEach(rd=>rd.forEach(mt=>{if(mt[2]!=null||mt[0]==null||mt[1]==null||mt[0]<0||mt[1]<0)return;const a=quit(mt[0]),b=quit(mt[1]);if(a!==b){mt[2]=a?mt[1]:mt[0];ch=true}}));
  const all=[...CUP.res.map(x=>[PEER,x]),...peers.flatMap(p=>Array.isArray(p.presence?.cr)?p.presence.cr.map(x=>[p.peer,x]):[])];
  for(const[from,x]of all){if(!Array.isArray(x)||x[0]!==c.id)continue;const[,r,m,w]=x,mt=c.rd[+r]?.[+m];
   if(mt&&mt[2]==null&&mt[0]>=0&&mt[1]>=0&&(w===mt[0]||w===mt[1])&&(c.pl[mt[0]]?.[0]===from||c.pl[mt[1]]?.[0]===from)){mt[2]=w;ch=true}}if(ch)cupAdvance(c)}
 if(ch)cupHostSave()}
// The host can settle a match by hand (a player left, or both agree): walkover.
function cupAward(r,m){const c=CUP.host,mt=c?.rd[r]?.[m];if(!mt||mt[2]!=null||mt[0]==null||mt[1]==null)return;
 modal(`<h3>Who goes through?</h3><p>Use this when a player left or can’t play.</p><div class="teamListTools">${[mt[0],mt[1]].map(i=>`<button type="button" data-aw="${i}">${esc(c.pl[i][1])}</button>`).join('')}<button type="button" id="mclose">Cancel</button></div>`,
  ()=>document.querySelectorAll('[data-aw]').forEach(b=>b.onclick=()=>{if(mt[2]!=null){closeModal();render();return}mt[2]=+b.dataset.aw;cupAdvance(c);cupHostSave();closeModal();render()}))}
function cupEnd(){if(!CUP.host&&!CUP.id){CUP.view=null;render();return}const run=cupMine()?.st==='run';askYesNo(CUP.host?'Close this cup?':'Leave this cup?',CUP.host?'The bracket ends for everyone.':run?'You drop out and your opponent goes through.':'You can join another cup afterwards.',CUP.host?'Close cup':'Leave','danger').then(y=>{if(!y)return;if(CUP.id){CUP.left.add(CUP.id);cupOwn.set('left',[...CUP.left].slice(-10))}CUP.host=null;CUP.id=null;CUP.res=[];cupSS.set(null);cupJoinedSave();if(NET.game?.cup&&!B?.live)leaveGame();lobbyPresence();render()})}
// ---------- playing ----------
function cupJoin(id){if(CUP.id){modal('<h3>Already in a cup</h3><p>Leave the cup you’re in first.</p><button id="mclose">OK</button>');return}CUP.id=id;CUP.view=null;CUP.res=[];CUP.st='open';CUP.seenAt=Date.now();if(CUP.left.delete(id))cupOwn.set('left',[...CUP.left]);cupJoinedSave();lobbyPresence();render()}
// A drawn match is played again in a new room (both players count the same draws).
const cupCode=(c,r,m)=>{const d=(CUP.draws??=cupOwn.get('draws')||{})[`${c.id}-${r}-${m}`]|0;return `C${c.id}${r}${m}${d?String.fromCharCode(96+Math.min(d,26)):''}`};
function cupMatch(c){const me=cupMe(c);if(me<0||c.st!=='run')return null;for(let r=0;r<c.rd.length;r++){const m=c.rd[r].findIndex(x=>x[2]==null&&x[0]!=null&&x[1]!=null&&x[0]>=0&&x[1]>=0&&(x[0]===me||x[1]===me));if(m>=0)return{r,m,a:c.rd[r][m][0],b:c.rd[r][m][1],me}}return null}
function cupPlay(){const c=cupMine(),x=c&&cupMatch(c);if(!x)return;if(B?.live){modal('<h3>Battle in progress</h3><p>Finish your battle first.</p><button id="mclose">OK</button>');return}
 const code=cupCode(c,x.r,x.m);if(NET.game?.code===code)return;const host=x.a===x.me;
 Promise.resolve(joinGame(code,host,{cfg:c.cfg,draft:!!c.cfg?.draft,ban:c.ban||[],cup:{id:c.id,r:x.r,m:x.m,me:x.me,op:host?x.b:x.a}})).then(()=>{if(c.cfg?.draft||B?.live||view==='battle')return;if(view==='more'&&MORE.page==='cup'){CUP.sig='';render()}else openMode('cup')})}
function cupResult(G,S){const k=G.cup,me=G.host?0:1;if(!k||S.winner==null)return;
 if(S.winner<0){const key=`${k.id}-${k.r}-${k.m}`;CUP.draws??=cupOwn.get('draws')||{};CUP.draws[key]=(CUP.draws[key]|0)+1;cupOwn.set('draws',Object.fromEntries(Object.entries(CUP.draws).slice(-40)));CUP.asked=null;CUP.drew=key;return}const w=S.winner===me?k.me:k.op;G.win=S.winner;G.ff=S.forfeit??null;CUP.res=[...CUP.res.filter(x=>!(x[1]===k.r&&x[2]===k.m)),[k.id,k.r,k.m,w]].slice(-6);cupOwn.set('res',CUP.res);CUP.last=G;if(CUP.host)cupHostTick()}
// Called with the nearby list: the host updates the bracket; players hear about their next match and the final.
function cupLobby(){cupRestore();if(CUP.host)cupHostTick();const c=cupMine();
 // Waiting in the room of a match that has a winner by now (the opponent left, or the host settled it), or of a cup that is gone: out of it.
 {const G=NET.game,k=G&&!G.started&&!B?.live?G.cup:null;if(k&&(c?.id===k.id?c.rd[k.r]?.[k.m]?.[2]!=null:!CUP.id))leaveGame()}
 // A joined cup that hasn't been seen for 25 s is let go (its host closed it or left). One already being played is picked up again below
 // when its host comes back.
 if(!c){if(CUP.id&&!CUP.host&&NET.status!=='off'&&Date.now()-(CUP.seenAt||0)>25e3)cupDrop(CUP.st==='run'?'The host closed the game or left the Wi-Fi. If they come back, you’re still in the cup.':'The cup ended: its host closed it or left the Wi-Fi.');cupRefresh();return}
 CUP.seenAt=Date.now();CUP.st=c.st;if(!CUP.host&&!CUP.id&&c.st==='run'&&cupMe(c)>=0&&!CUP.left.has(c.id)){CUP.id=c.id;cupResBack();cupJoinedSave();lobbyPresence()}
 if(!CUP.host&&CUP.id===c.id&&cupMe(c)<0){if(c.st!=='open'){cupDrop('That cup started without you.');cupRefresh();return}if(c.pl.length>=c.n){cupDrop('That cup is full.');cupRefresh();return}}
 const x=cupMatch(c),key=x?`${c.id}-${x.r}-${x.m}`:'';
 if(x&&CUP.asked!==key&&!B?.live&&(!NET.game||NET.game.started&&NET.game.code!==cupCode(c,x.r,x.m))&&view!=='result'){CUP.asked=key;const op=c.pl[x.me===x.a?x.b:x.a]?.[1]||'your opponent',drew=CUP.drew===key;
  modal(`<h3>${icon('cup')} ${drew?'Draw: play it again':'Cup match ready'}</h3><p>${cupRound(c,x.r)} against <b>${esc(op)}</b>.</p><div class="teamListTools"><button type="button" class="pri" id="cupGo">${icon('swords')}<span>Battle</span></button><button type="button" id="mclose">Later</button></div>`,()=>{$('#cupGo').onclick=()=>{closeAllModals();cupPlay()}})}
 if(c.st==='done'&&c.ch!=null&&CUP.seen!==c.id){CUP.seen=c.id;const champ=c.pl[c.ch];
  if(champ?.[0]===PEER){const t=myTrophies();if(!t.some(x=>x.id===c.id)){t.push({id:c.id,at:Date.now(),n:c.pl.length,by:c.nm});ls.set('trophies',t.slice(-50));lobbyPresence();bdgCheck()}
   modal(`<div class="cupWin">${icon('trophy')}</div><h3>You won the Rift Cup!</h3><p>Champion of ${c.pl.length} trainers. The trophy is on your profile.</p><button id="mclose" class="pri">Yes!</button>`)}}
 cupRefresh()}
function cupRefresh(){if(view!=='more'||MORE.page!=='cup')return;const c=cupMine(),sig=JSON.stringify([CUP.id,c?.st,c?.pl,c?.rd,cupsNearby().map(x=>[x.id,x.pl.length,x.st]),NET.status]);if(sig!==CUP.sig){CUP.sig=sig;render()}}
// ---------- watching ----------
// A player in a cup match answers "watch" with the battle so far; the viewer asks again every 2 s for new turns.
function watchAnswer(d){const G=NET.game?.cup?NET.game:CUP.last,k=G?.cup;if(!k||!d||d.id!==k.id||+d.r!==k.r||+d.m!==k.m||!G.rec)throw Error('This match hasn’t started yet.');
 const r=G.rec,from=clamp(+d.from|0,0,r.log.length);return{v:r.v,seed:r.seed,cfg:r.cfg,names:r.names,teams:from?null:r.teams,kits:from?null:r.kits,log:r.log.slice(from),n:r.log.length,done:!!G.done||B?.online&&B.S.phase==='over',w:G.win??(B?.online&&B.S.phase==='over'?B.S.winner:null),ff:G.ff??(B?.online?B.S.forfeit:null)??null}}
async function cupWatch(c,r,m){const mt=c.rd[r][m],ask=d=>{let e;return(async()=>{for(const i of[mt[0],mt[1]]){try{return await NET.room.ask(c.pl[i][0],'watch',{id:c.id,r,m,...d})}catch(x){e=x}}throw e})()};
 let first;try{first=await ask({from:0})}catch(e){modal(`<h3>Can’t watch yet</h3><p>${esc(e?.message||'Try again in a moment.')}</p><button id="mclose">OK</button>`);return}
 if(first.v!==BATTLE_VERSION){modal('<h3>Different game versions</h3><p>Update the game to watch this match.</p><button id="mclose">OK</button>');return}
 const rp={v:first.v,seed:first.seed,cfg:cleanCfg(first.cfg||{}),teams:first.teams,names:first.names,kits:first.kits,acts:first.log,me:0};
 replayOpen(rp,'more',{label:`Live · ${c.pl[mt[0]][1]} vs ${c.pl[mt[1]][1]}`,done:first.done,poll:async n=>{const d=await ask({from:n});return{log:Array.isArray(d.log)?d.log:[],done:!!d.done,w:d.w,ff:d.ff}}})}
// ---------- page ----------
const cupRound=(c,ri)=>ri===c.rd.length-1?'The final':ri===c.rd.length-2&&c.rd.length>2?'Semi-final':'Round '+(ri+1);
function cupBracket(c,me){const away=i=>c.pl[i]&&c.pl[i][0]!==PEER&&!(NET.peers||[]).some(p=>p.peer===c.pl[i][0]),
 name=i=>i==null?'<i class="mute">…</i>':i<0?'<i class="mute">Bye</i>':esc(c.pl[i]?.[1]||'?')+(away(i)?' <i class="cupAway">left</i>':'');
 return `<div class="cupBracket" style="--rounds:${c.rd.length}">${c.rd.map((r,ri)=>`<div class="cupRound"><span class="micro">${ri===c.rd.length-1?'Final':ri===c.rd.length-2&&c.rd.length>2?'Semis':'Round '+(ri+1)}</span>${r.map((m,mi)=>{const live=m[2]==null&&m[0]>=0&&m[1]>=0&&m[0]!=null&&m[1]!=null;
  return `<div class="cupMatch${live?' live'+(CUP.host?' host':''):''}${m[0]===me||m[1]===me?' me':''}">${[0,1].map(s=>`<span class="${m[2]!=null&&m[2]===m[s]?'win':m[2]!=null?'out':''}">${name(m[s])}</span>`).join('')}
  ${live?`<span class="cupActs"><button type="button" class="iconBtn" data-watch="${ri}-${mi}" aria-label="Watch live" title="Watch live">${icon('eye')}</button>${CUP.host?`<button type="button" class="iconBtn" data-award="${ri}-${mi}" aria-label="Settle this match" title="Settle by hand">${icon('flag')}</button>`:''}</span>`:''}</div>`}).join('')}</div>`).join('')}</div>`}
function cupV(){const head=t=>`<div class="tgHead"><div>${modeBack()}<h2>Rift Cup</h2></div>${t||''}</div>`,c=cupMine(),tr=myTrophies();
 const trophies=tr.length?`<div class="cupTrophies">${icon('trophy')}<b>${tr.length}</b><span>${tr.length===1?'cup won':'cups won'}</span></div>`:'';
 if(!c){const near=cupsNearby().filter(x=>x.st!=='done'||Date.now()-x.at<3600e3);const off=NET.status==='off';
  if(CUP.id&&!CUP.host)return `<div class="morePage cupPage">${head(`<button type="button" class="iconBtn quiet" id="cupEnd" aria-label="Leave cup" title="Leave cup">${icon('flag')}</button>`)}<div class="runWin cupNext">${icon('wait')}<div><b>Looking for your cup…</b><small>It shows up when its host is on this Wi-Fi</small></div></div></div>`;
  return `<div class="morePage cupPage">${head(trophies)}<div class="runHero cupHero"><span class="runSpin">${icon('cup')}</span><h3>A knockout cup for everyone on your Wi-Fi</h3>
  <ul class="runRules"><li>${icon('friends')}2 to 8 players</li><li>${icon('rules')}The host’s rules for every match</li><li>${icon('eye')}Watch any match live</li><li>${icon('trophy')}The winner gets a trophy</li></ul>
  ${off?`<p class="mute">Connect to Wi-Fi to host or join a cup.</p>`:`<div class="cupSizes"><span class="micro">Host a cup for</span><div class="seg">${[4,6,8].map(n=>`<button type="button" data-cupn="${n}" aria-label="${n} players">${n}</button>`).join('')}</div><span class="micro">players</span></div>`}</div>
  <h3 class="runSub">Cups nearby</h3>${near.length?`<div class="dlyBoard">${near.map(x=>`<div class="dlyRow"><b>${esc(x.nm)}’s cup</b><span>${x.st==='open'?`${x.pl.length}/${x.n} players`:x.st==='run'?'Playing':'Finished'}</span>${x.st==='open'&&x.pl.length<x.n?`<button type="button" class="pri cupJoin" data-cupjoin="${esc(x.id)}">${icon('plus')}Join</button>`:`<button type="button" class="cupJoin" data-cupview="${esc(x.id)}">${icon('eye')}View</button>`}</div>`).join('')}</div>`:`<p class="mute dlyHint">When someone on your Wi-Fi hosts a cup, it shows up here.</p>`}</div>`}
 const me=cupMe(c),x=cupMatch(c),host=!!CUP.host,end=host||CUP.id?`<button type="button" class="iconBtn quiet" id="cupEnd" aria-label="${host?'Close cup':'Leave cup'}" title="${host?'Close cup':'Leave cup'}">${icon('flag')}</button>`:'';
 const rules=x=>{const g=x.cfg||{};return `<span class="chips cupRules">${[g.size?g.size+'v'+g.size:'',g.lvl?'Lv '+g.lvl:'',g.std?'Official stats':'',...(x.ban||[]).map(k=>(SP_GROUPS.find(q=>q[0]===k)?.[1]||k)+' off')].filter(Boolean).map(t=>`<span class="chip">${esc(t)}</span>`).join('')}</span>`};
 let body='';
 if(c.st==='open')body=`<div class="cupWait"><b>${host?'Your cup is open':`${esc(c.nm)}’s cup`}</b><small>${c.pl.length}/${c.n} players · ${c.cfg?.draft?'draft battles':`${FMT[clamp(+c.cfg?.fmt|0||1,1,3)]} battles`}</small>${rules(c)}</div>
  <div class="dlyBoard">${c.pl.map((p,i)=>`<div class="dlyRow${p[0]===PEER?' you':''}"><b>${esc(p[1])}</b><span>${i===0?'Host':''}</span></div>`).join('')}</div>
  ${host?`<button type="button" class="pri runGo cupStartB" id="cupStart" ${c.pl.length<2?'disabled':''}>${icon('play')}Start the cup</button><p class="mute dlyHint">Players join from Rift Cup on their phones.</p>`:`<p class="mute dlyHint">${me>=0?`Waiting for ${esc(c.nm)} to start…`:'This cup is full.'}</p>`}`;
 else body=`${c.st==='done'?`<div class="runWin">${icon('trophy')}<div><b>${esc(c.pl[c.ch]?.[1]||'')} won the cup!</b><small>${c.pl.length} trainers</small></div></div>`:x?(NET.game?.code===cupCode(c,x.r,x.m)?`<div class="runWin cupNext">${icon('wait')}<div><b>Waiting for ${esc(c.pl[x.me===x.a?x.b:x.a]?.[1]||'your opponent')}…</b><small>The battle starts when they tap Battle</small></div><button type="button" id="cupCancel">${icon('close')}Cancel</button></div>`
 :`<div class="runWin cupNext">${icon('swords')}<div><b>Your match is ready</b><small>vs ${esc(c.pl[x.me===x.a?x.b:x.a]?.[1]||'')}</small></div><button type="button" class="pri" id="cupPlay">${icon('play')}Battle</button></div>`):me>=0?`<p class="mute dlyHint">${c.rd.some(r=>r.some(m=>m[2]==null&&(m[0]===me||m[1]===me)))?'Waiting for your next opponent…':'You’re out. Watch the rest live!'}</p>`:''}
 ${cupBracket(c,me)}`;
 return `<div class="morePage cupPage">${head(end)}${body}${trophies}</div>`}
function bindCup(){const c=(id,f)=>{const e=$(id);if(e)e.onclick=f};c('#cupStart',cupStart);c('#cupEnd',cupEnd);c('#cupPlay',()=>{cupPlay();setTimeout(()=>{if(view==='more'&&MORE.page==='cup')render()},600)});c('#cupCancel',async()=>{if(NET.game&&!NET.game.started)await leaveGame();render()});
 document.querySelectorAll('[data-cupn]').forEach(b=>b.onclick=()=>cupCreate(+b.dataset.cupn));
 document.querySelectorAll('[data-cupjoin]').forEach(b=>b.onclick=()=>cupJoin(b.dataset.cupjoin));
 document.querySelectorAll('[data-cupview]').forEach(b=>b.onclick=()=>{CUP.view=b.dataset.cupview;render()});
 document.querySelectorAll('[data-watch]').forEach(b=>b.onclick=()=>{const[r,m]=b.dataset.watch.split('-').map(Number),cc=cupMine();if(cc)cupWatch(cc,r,m)});
 document.querySelectorAll('[data-award]').forEach(b=>b.onclick=()=>{const[r,m]=b.dataset.award.split('-').map(Number);cupAward(r,m)})}
