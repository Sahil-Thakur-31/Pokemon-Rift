// Pokémon Rift: battles against the computer that survive closing the app. Every choice is saved as it is made (ls 'solo'), and the
// battle is played back from its rules, teams, seed and choices at the next start; Home then offers "Resume battle".
// Rift Run and Rift Tower keep their own battle with the run and the climb, and use soloBuild below the same way.
// ls 'solo': {bid, k, id, rec, p}: k is the kind (std, rival, ghost, draft, daily), id the rival or friend, p the daily puzzle.
const SOLO=['std','rival','ghost','draft','daily'];
// Plays a saved battle back to where it was. evs keeps what happened, for the battle log, and the coach gets every turn.
// ai: how the opponent chooses, for a choice only it had to make when the app closed. after: the mode's own ending rule.
function soloBuild(rec,S=rpBuild(rec),ai=aiChoose,after=null){const evs=[],one=acts=>{const open=S.phase==='choose'&&!!S.cfg.reveal;evs.push(playStep(S,JSON.parse(JSON.stringify(acts))));const h=COACH.get(S);if(h?.length)h[h.length-1].open=open;after?.(S)};
 for(const a of rec.acts){if(S.phase==='over')break;one(a)}rpFF(S,rec);
 for(let i=0;i<20&&S.phase!=='over'&&!S.need[0];i++){const a=[{k:'pass'},S.need[1]?ai(S,1):{k:'pass'}];rec.acts.push(a);one(a)}
 return{state:S,rec,evs}}
// The battle log of the turns already played, without showing them again.
function soloStory(evs){const S=B.S,V={on:S.sides.map(x=>x.on.map(()=>-1)),hp:[{},{}],seen:[[],[]]},at=s=>V.on[sideOf(s)][slotOf(s)],nm=e=>S.sides[sideOf(e.s)].team[at(e.s)]?.name||'';
 for(const ev of evs){let back=null;for(const e of ev){const side=typeof e.s==='number'?sideOf(e.s):null;switch(e.k){
  case'turn':storyTurn(e.n);break;
  case'recall':back=[e.s,e.name];V.on[side][slotOf(e.s)]=-1;break;
  case'switch':V.on[side][slotOf(e.s)]=e.i;V.hp[side][e.i]=e.hp;if(!e.ill||isMe(e.s))V.seen[side][e.i]=1;storyAdd({k:'swap',s:e.s,name:e.name,from:back&&back[0]===e.s?back[1]:null});back=null;break;
  case'form':V.hp[side][at(e.s)]=e.hp;break;
  case'move':if(!e.lands&&at(e.s)>=0){const u=((B.used||={})[side+'-'+at(e.s)]??=[]);if(!u.includes(e.mv))u.push(e.mv)}
   if(e.charge)storyAdd({k:'note',s:e.s,icon:'⏳',html:`${whoName(e.s,e.name)} ${esc(CHARGE[e.charge]||'is charging '+e.mv)}`});else storyAdd({k:'act',s:e.s,name:e.name,mv:e.mv,t:e.t,res:[],...(e.lands?{lands:true}:{})});break;
  case'hit':{const last=B.attach?.res.at(-1);if(e.n>1&&last?.k==='dmg'&&last.s===e.s){last.pct=Math.round((last.pct+e.pct)*10)/10;last.crit=last.crit||e.crit}
   else if(!storyResult({k:'dmg',s:e.s,name:e.name,pct:e.pct,e:e.e,crit:e.crit}))storyAdd({k:'note',s:e.s,html:`${whoName(e.s,e.name)} lost ${e.pct}% HP`});break}
  case'hp':V.hp[side][at(e.s)]=e.hp;break;
  case'heal':{const gain=Math.max(0,Math.round((e.hp-(V.hp[side][at(e.s)]??e.hp))*100/e.max));V.hp[side][at(e.s)]=e.hp;if(!(e.why==='drain'&&storyResult({k:'heal',gain})))storyAdd({k:'note',s:e.s,icon:'💚',html:`${whoName(e.s,nm(e))} healed${gain?' '+gain+'%':''} ${esc(e.why==='drain'?'by draining its foe':e.why?'with '+e.why:'')}`});break}
  case'bag':V.hp[e.side][e.i]=e.hp;storyAdd({k:'note',s:e.s,icon:e.move?'✨':'🎒',html:e.move?`${whoName(e.s,e.name)} was revived with <b>${esc(e.item)}</b>`:`${sideName(e.s)} used <b>${esc(e.item)}</b> on ${esc(e.name)}`});break;
  case'status':if(e.st&&!storyResult({k:'st',name:e.name,st:e.st}))storyAdd({k:'note',s:e.s,icon:'⚠️',html:`${whoName(e.s,e.name)} is ${esc(SNAME[e.st])}`});break;
  case'faint':if(at(e.s)>=0){V.hp[side][at(e.s)]=0;V.seen[side][at(e.s)]=1}storyAdd({k:'faint',s:e.s,name:e.name});break;
  case'miss':if(!storyResult({k:'miss',name:e.name}))storyAdd({k:'note',s:e.s,html:`${whoName(e.s,e.name)} avoided the attack`});break;
  case'msg':storyAdd({k:'note',s:e.c==='b'?0:e.c==='r'?1:null,text:e.s});break;
  case'field':storyAdd({k:'field',name:FIELDS[e.f].n,detail:''});break;
  case'tr':if(e.t)storyAdd({k:'note',icon:'🌱',text:`${TN[e.t]} covers the battlefield`});break;
  case'wx':if(e.w)storyAdd({k:'note',icon:'🌦',text:`${WN[e.w]||'The weather'} set in`});break}}}
 B.attach=null;V.seen.forEach((x,s)=>x.forEach((v,i)=>{if(v)B.V.seen[s][i]=1}))}

// ---------- keeping the battle ----------
const soloMem=()=>{const x=ls.get('solo',null);return x&&typeof x==='object'&&x.bid&&SOLO.includes(x.k)&&Array.isArray(x.rec?.acts)?x:null};
function soloKeep(){if(!B?.solo||!B.live||!B.rec||soloAway())return;ls.set('solo',{...B.solo,rec:B.rec});soloBeat()}
// Two open tabs share what is saved, so the open one keeps a pulse and its own mark; another tab leaves that battle alone.
// A tab the browser put to sleep has no pulse. If another tab then opens its battle, the battle belongs to that one (soloBy).
const soloAway=()=>{const r=ls.get('soloBy',null);return!!B?.solo&&!!r&&r.bid===B.solo.bid&&r.tab!==tabId};
function soloMoved(){if(!B?.live||!soloAway())return;B=null;view='home';render();lobbyPresence();modal('<h3>Battle moved</h3><p>You opened this battle in another tab or window. Carry on there.</p><button id="mclose">OK</button>')}
function soloBeat(){if(!B?.solo||!B.live)return;if(soloAway())return soloMoved();
 if(B.rec&&!ls.get('solo',null))ls.set('solo',{...B.solo,rec:B.rec}); // another tab's battle was saved here and has ended
 ls.set('soloAt',Date.now());try{sessionStorage.setItem('ca6_solo',String(B.solo.bid))}catch{}}
// A battle against the computer that waits while a Wi-Fi battle goes first: it is live again as soon as nothing else is being played.
let soloHeld=false;
function soloHold(){if(B?.solo&&B.live){soloKeep();B=null}soloHeld=!!soloMem()}
function soloBack(){if(!soloHeld||B?.live||NET.game&&!NET.game.started)return false;soloHeld=false;return soloResume()}
function soloStart(o){const k=o.mode?.k||'std';if(!B.rec||!SOLO.includes(k)||B.S.phase==='over')return;B.solo={bid:o.bid||Date.now(),k,...(o.mode?.id!=null?{id:o.mode.id}:{}),...(o.mode?.p?{p:o.mode.p}:{})};ls.set('soloBy',{bid:B.solo.bid,tab:tabId});soloKeep()}
function soloDrop(){if(B?.solo&&ls.get('solo',null)?.bid===B.solo.bid)ls.set('solo',null)}
// At start-up: the battle that was going when the app closed is live again, and Home shows it. One that had just ended is counted.
function soloResume(){const x=soloMem();if(!x||B?.live)return false;
 const mine=(()=>{try{return sessionStorage.getItem('ca6_solo')===String(x.bid)}catch{return false}})();
 if(!mine&&!window.Capacitor?.isNativePlatform?.()&&Math.abs(Date.now()-ls.get('soloAt',0))<9000)return false;
 try{const daily=x.k==='daily',ok=daily?x.rec.v===BATTLE_VERSION:RECORD_OK(x.rec.v);if(!ok)throw Error('older version');
  const sv=daily?soloBuild(x.rec,dBuild(x.p.d,x.p.k,x.rec.names),dAI,S=>dOver(S,x.p)):soloBuild(x.rec);sv.quiet=true;sv.bid=x.bid;
  if(x.k==='rival'&&rivalById(x.id))startRival(x.id,1,sv);else if(x.k==='ghost'&&ghMap()[x.id]?.team?.length)startGhost(x.id,1,sv);
  else if(x.k==='draft')startBattle({...sv,mode:draftMode()});else if(daily)dailyPlay(sv);else startBattle({...sv,name:sv.state.sides[1].name});
  if(!B?.live)ls.set('solo',null);return!!B?.live}
 catch(e){console.warn('saved battle',e.message);if(B&&!B.live)B=null;ls.set('solo',null);return false}}
