// Pokémon Rift: the battle coach behind "How to do better next time".
// Every turn of a battle is recorded as it is played (the state before the turn and what both sides chose). After the battle each of
// the player's choices is played again with the real battle engine, next to every other move and switch that was possible then, and
// a couple of turns further with both sides playing well. The whole battle is also read back like a replay: who hit whom, who set up,
// what hazards and status did, where the lead changed. The advice is written from all of that, the way a coach watching would say it.
const COACH=new WeakMap();     // battle state -> [{pre, acts}]
const COACH_OUT=new WeakMap(); // battle state -> {items} once analysed, {busy} while it runs
const COACH_SEEDS=[0,1,2],COACH_DEPTH=2,COACH_GAP=.3;
const coachClone=o=>structuredClone(o);
// Whether the rival's choice was on screen before the player chose: only against the rival AI, with "Rival announces its move" on.
function coachOpen(S){try{return S.phase==='choose'&&!!S.cfg.reveal&&!!B?.ai}catch{return false}}
// Plays a turn and keeps a copy of the state from before it, and whether the rival's choice was known.
function playStep(S,acts){
 let h=COACH.get(S);if(!h)COACH.set(S,h=[]);
 if(h.length<600)try{h.push({pre:coachClone(S),acts:coachClone(acts),open:coachOpen(S)})}catch{}
 return step(S,acts);
}

// ---------- weighing choices ----------
// How good a position is for side `me`: HP left on each team (1 = one full Pokémon), a bit for each Pokémon standing, more for a win.
const sideHP=(S,s)=>S.sides[s].team.reduce((a,m)=>a+(m.fainted?0:Math.max(0,m.hp)/m.maxhp),0);
function worth(S,me){return sideHP(S,me)-sideHP(S,1-me)+.35*(alive(S,me)-alive(S,1-me))+(S.phase==='over'&&S.winner!==-1?(S.winner===me?1.5:-1.5):0)}
function hpOf(S){return S.sides.map(sd=>sd.team.map(m=>m.fainted?0:Math.max(0,m.hp)/m.maxhp))}
// One possible future: this turn with the given choices, then a few turns with both sides playing like the rival AI on hard.
// Seed 0 keeps the battle's own luck, so the choice that was really made shows exactly what happened.
function rollout(pre,acts,me,seed){
 const c=coachClone(pre);c.cfg={...c.cfg,diff:'hard'};if(seed)c.r=(c.r^Math.imul(seed,0x9E3779B1))|0;
 const before=hpOf(c),ev=step(c,coachClone(acts)),after=hpOf(c),did=turnHits(pre,ev,c);let turns=0,guard=0;
 while(c.phase!=='over'&&turns<COACH_DEPTH&&guard++<10){if(c.phase==='choose')turns++;step(c,[0,1].map(s=>c.need[s]?aiChoose(c,s):{k:'pass'}))}
 return{v:worth(c,me),ev,did,before,after,end:hpOf(c),won:c.phase==='over'?(c.winner===me?1:c.winner===-1?0:-1):0,mine:alive(c,me),theirs:alive(c,1-me),hp:sideHP(c,me)-sideHP(c,1-me),turns};
}
// What the moves themselves did in a turn, as in the battle log: hits on the other side ({by, s, i, pct}), knockouts by a move,
// and who got to use a move. Recoil, Life Orb, poison and the like belong to nobody's move.
function turnHits(pre,ev,post){
 const at=new Map(),hits=[],kos=[],used=new Set();let cur=null;
 for(const s of[0,1])pre.sides[s].on.forEach((i,k)=>{if(i>=0)at.set(posOf(s,k),i)});
 ev.forEach((e,n)=>{if(n===ev.late)cur=null;const s=e.s,side=typeof s==='number'?sideOf(s):-1,i=at.get(s);
  if(e.k==='switch')at.set(s,e.i);
  else if(e.k==='move'){cur=e.lands||i==null?null:{s:side,i,name:e.name,mv:e.mv,t:e.t};if(cur)used.add(side+'.'+i)}
  else if(e.k==='hit'&&cur&&side!==cur.s&&i!=null)hits.push({by:cur,s:side,i,pct:(e.pct||0)/100});
  else if(e.k==='faint'&&i!=null&&moveKO(cur,side,pre,post))kos.push({by:cur,s:side,i})});
 return{hits,kos,used};
}
// Did this move knock out a Pokémon of that side? The engine keeps count.
const moveKO=(cur,side,pre,post)=>!!cur&&cur.i!=null&&(cur.side??cur.s)!==side&&post.sides[cur.side??cur.s].team[cur.i].sx.ko>pre.sides[cur.side??cur.s].team[cur.i].sx.ko;
const sameAct=(a,b)=>a.k===b.k&&(a.k==='move'?a.i===b.i&&(a.t??null)===(b.t??null):a.k==='switch'?a.to===b.to:a.k==='item'?a.id===b.id&&a.on===b.on:true);
// Everything the Pokémon in this slot could have done instead.
function coachOptions(S,s,k,taken){
 const out=[];
 if(S.phase==='replace'){if(!openSlots(S,s).includes(k))return out;for(const to of choices(S,s))if(!taken.has(to))out.push({k:'switch',to});return out}
 const p=posOf(s,k),m=act(S,p);if(!live(S,p))return out;
 for(const a of legalMoves(S,p)){if(a.forced)return[];if(a.i<0)continue;const ts=S.n>1?aimable(S,p,MV[m.mv[a.i]]).filter(q=>sideOf(q)!==s):[];
  if(ts.length)for(const t of ts)out.push({...a,t});else out.push(a)}
 if(!swLocked(S,s,p))for(const to of legalSwitches(S,p))if(!taken.has(to))out.push({k:'switch',to});
 return out;
}
const coachSlots=(S,a)=>S.n===1?[a]:a?.k==='multi'?a.a:[a];
function withSlot(S,acts,me,k,a){const x=coachClone(acts);if(S.n===1)x[me]=a;else{if(x[me]?.k!=='multi')x[me]={k:'multi',a:Array.from({length:S.n},()=>({k:'pass'}))};x[me].a[k]=a}return x}
// Weigh one choice against all the others. With the rival's choice on screen it is taken as known. Hidden, each line is played
// against what the rival really did, what a strong rival picks and what an ordinary one picks: a choice only counts as a mistake
// when another was better in all of them, so nothing the player could not have seen is held against them.
function judgeChoice(rec,idx,me,k){
 const{pre,acts}=rec,mine=coachSlots(pre,acts[me]),real=mine[k];
 if(!real||real.k==='pass'||real.forced)return null;
 const taken=new Set(mine.filter((a,j)=>j!==k&&a?.k==='switch').map(a=>a.to));
 const alts=coachOptions(pre,me,k,taken).filter(a=>!sameAct(a,real));if(!alts.length)return null;
 const op=1-me,foe=rec.open||!pre.need?.[op]?null:[acts[op],...['hard','normal'].map(d=>{try{const c=coachClone(pre);c.cfg={...c.cfg,diff:d};return aiChoose(c,op)}catch{return acts[op]}})];
 const score=a=>{const rs=COACH_SEEDS.map((sd,si)=>{const x=withSlot(pre,acts,me,k,a);if(foe)x[op]=coachClone(foe[si%foe.length]);return rollout(pre,x,me,sd)});return{a,v:rs.reduce((x,r)=>x+r.v,0)/rs.length,runs:rs}};
 const actual=score(real),others=alts.map(score).sort((x,y)=>y.v-x.v);
 return{rec,idx,k,actual,best:others[0]};
}

// ---------- words ----------
const pct=x=>Math.round(x*100)+'%';
const rough=x=>{const n=Math.round(x*100);return n<=0?'nothing':n>=97?'100%':(n<10?n:Math.round(n/5)*5)+'%'};
const andList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const orList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' or '+a[a.length-1];
const cap=t=>t?t[0].toUpperCase()+t.slice(1):t;
const nWord=n=>['no','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'][n]??String(n);
// The same battle always gets the same wording; different battles get different wording.
function coachHash(t){let h=2166136261;for(let i=0;i<t.length;i++)h=Math.imul(h^t.charCodeAt(i),16777619);return h>>>0}
function coachFill(t,v){return t.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'')}
function phrase(ctx,key,list,v){return coachFill(list[coachHash(ctx.id+'|'+key)%list.length],v)}
let MV_BY_NAME=null;const moveByName=n=>{if(!MV_BY_NAME){MV_BY_NAME=new Map();for(const m of MV)if(m)MV_BY_NAME.set(m.n,m)}return MV_BY_NAME.get(n)};
const isSetup=mv=>!!(mv&&mv.c==='X'&&mv.e?.sb&&Object.values(mv.e.sb).some(v=>v>0));
const coachPhysical=m=>{const d=m.mv.map(x=>MV[x]).filter(x=>x&&x.c!=='X');return d.length>0&&d.filter(x=>x.c==='P').length>d.length/2};

// ---------- the battle, read back ----------
function battleStory(hist,me){
 const op=1-me,T=()=>({dealt:0,taken:0,ko:0,field:0,effs:[],used:0,setups:[],moves:{},types:{}});
 const mine=hist[0].pre.sides[me].team.map(T),theirs=hist[0].pre.sides[op].team.map(T);
 const steps=[],deaths=[],early=[],luck=[],ailments=[];let switches=0,freeHits=0,hazard=0;const hzKinds=new Set();
 hist.forEach((rec,idx)=>{
  const S=coachClone(rec.pre),choose=rec.pre.phase==='choose',ev=step(S,coachClone(rec.acts));
  steps.push({idx,turn:rec.pre.turn,pre:rec.pre,post:S,before:worth(rec.pre,me),after:worth(S,me),phase:rec.pre.phase});
  const at=new Map(),hp=new Map();for(const s of[0,1])rec.pre.sides[s].on.forEach((i,k)=>{if(i>=0){at.set(posOf(s,k),i);hp.set(posOf(s,k),rec.pre.sides[s].team[i].hp)}});
  if(choose)for(const[p,i]of at)if(sideOf(p)===me&&!rec.pre.sides[me].team[i].fainted)mine[i].field++;
  let cur=null,lastHp=null;const cameIn=new Set(),turnFaints=[];
  for(const[n,e]of ev.entries()){if(n===ev.late)cur=null;
   if(e.k==='move'&&e.lands)cur=null;
   else if(e.k==='switch'){at.set(e.s,e.i);hp.set(e.s,e.hp);if(sideOf(e.s)===me&&choose){switches++;cameIn.add(e.s)}}
   else if(e.k==='move'){const side=sideOf(e.s),i=at.get(e.s);cur={...e,side,i};
    if(i!=null){const x=side===me?mine[i]:theirs[i];x.used++;if(isSetup(moveByName(e.mv)))x.setups.push(e.mv)}}
   else if(e.k==='hit'&&cur){const ti=at.get(e.s),amt=(e.pct||0)/100;
    if(cur.side===me&&sideOf(e.s)===op&&cur.i!=null){mine[cur.i].dealt+=amt;mine[cur.i].effs.push(e.e);if(ti!=null)theirs[ti].taken+=amt}
    if(cur.side===op&&sideOf(e.s)===me&&cur.i!=null){const x=theirs[cur.i];x.dealt+=amt;x.moves[cur.mv]=(x.moves[cur.mv]||0)+amt;x.types[cur.mv]=cur.t;if(ti!=null)mine[ti].taken+=amt;if(cameIn.has(e.s))freeHits++}
    if(e.crit&&cur.side===op&&sideOf(e.s)===me)luck.push({turn:rec.pre.turn,s:`${cur.name} landed a critical hit with ${cur.mv}`})}
   else if(e.k==='miss'&&cur&&cur.side===me)luck.push({turn:rec.pre.turn,s:`${cur.name}’s ${cur.mv} missed`});
   else if(e.k==='status'&&e.st&&sideOf(e.s)===me){const i=at.get(e.s);if(i!=null)ailments.push({turn:rec.pre.turn,i,st:e.st,by:cur&&cur.side===op?cur:null})}
   else if(e.k==='hp'){lastHp={s:e.s,from:hp.get(e.s),to:e.hp,max:e.max};hp.set(e.s,e.hp)}
   else if(e.k==='msg'&&typeof e.s==='string'){
    if(/^Jagged shards dig into|is hurt by the spikes/.test(e.s)&&lastHp&&sideOf(lastHp.s)===me&&lastHp.from!=null){hazard+=Math.max(0,lastHp.from-lastHp.to)/lastHp.max;hzKinds.add(/Jagged/.test(e.s)?'Stealth Rock':'Spikes')}
    if(/fully paralyzed|is paralyzed! It can't move|is frozen solid|flinched and couldn/.test(e.s)&&e.c===(me?'r':'b')&&rec.pre.sides[me].team.some(m=>e.s.startsWith(m.name)))luck.push({turn:rec.pre.turn,s:e.s.replace(/!$/,'')})}
   else if(e.k==='faint'){const s=sideOf(e.s),i=at.get(e.s);if(i==null)continue;const by=moveKO(cur,s,rec.pre,S)?cur:null;
    if(s===me){deaths.push({idx,turn:rec.pre.turn,i,by});turnFaints.push({p:e.s,i,by});if(by)theirs[by.i].ko++}
    else if(by)mine[by.i].ko++}}
  if(choose){const acts=coachSlots(rec.pre,rec.acts[me]);// Paralysed, asleep or flinching is not too slow: its turn did come.
   for(const f of turnFaints)if((S.sides[me].team[f.i].acts|0)===(rec.pre.sides[me].team[f.i].acts|0)&&acts[slotOf(f.p)]?.k==='move')early.push({turn:rec.pre.turn,i:f.i,by:f.by})}
 });
 return{mine,theirs,steps,deaths,early,luck,ailments,switches,freeHits,hazard,hzKinds:[...hzKinds]};
}

// ---------- key moments ----------
const lost=(run,s,i)=>Math.max(0,run.before[s][i]-run.after[s][i]);
const avgOf=(runs,fn)=>runs.reduce((a,r)=>a+fn(r),0)/runs.length;
const koIn=(run,s,i)=>run.before[s][i]>0&&run.after[s][i]===0;
// What moves took off a Pokémon this turn: by one attacker (by), or by all of its foes.
const isBy=(h,by,s,i)=>h.s===s&&h.i===i&&(!by||h.by.s===by.s&&h.by.i===by.i);
const dealt=(run,by,s,i)=>run.did.hits.reduce((a,h)=>a+(isBy(h,by,s,i)?h.pct:0),0);
const koBy=(run,by,s,i)=>run.did.kos.some(h=>isBy(h,by,s,i));
const nameOf=(S,s,i)=>S.sides[s].team[i].name;
function targetOf(S,me,a){const t=a.t!=null&&sideOf(a.t)!==me?a.t:posOf(1-me,0);const i=S.sides[sideOf(t)].on[slotOf(t)];return i>=0?{s:sideOf(t),i,m:S.sides[sideOf(t)].team[i]}:null}
// The move that took the most off this Pokémon.
function hitter(run,s,i){const m=new Map();for(const h of run.did.hits)if(isBy(h,null,s,i)){const x=m.get(h.by)||{name:h.by.name,mv:h.by.mv,t:h.by.t,pct:0};x.pct+=h.pct;m.set(h.by,x)}return[...m.values()].sort((a,b)=>b.pct-a.pct)[0]||null}
function whyText(S,me,i,hit){if(!hit||hit.t==null||hit.t<0)return'';const m=S.sides[me].team[i],e=effNow(S,hit.t,m.ty);return e===0?`: ${m.name} is immune to ${hit.mv}`:e<=.25?`: ${m.name} barely feels ${TY[hit.t]} moves`:e<1?`: ${m.name} resists ${hit.mv}`:''}
// How hard a foe hits, counting only the moves the player has seen it use: advice can't lean on moves nobody saw.
function seenThreat(S,fp,tp){const f=act(S,fp);if(!f||f.fainted||f.recharging)return 0;return Math.max(0,...(f.usedMv||[]).filter(id=>f.mv.includes(id)&&!SLOW_HITS.has(MV[id].key)).map(id=>estDmg(S,fp,tp,id)))}
const seenMax=(S,tp)=>Math.max(0,...foes(S,tp,false).map(f=>seenThreat(S,f,tp)));
function threatSwap(S,p,i){const fs=foes(S,p,false);if(!fs.length)return null;const fp=fs.reduce((b,q)=>seenThreat(S,q,p)>seenThreat(S,b,p)?q:b,fs[0]);return{foe:act(S,fp),now:seenThreat(S,fp,p),then:withActive(S,p,i,()=>seenThreat(S,fp,p))}}
const effWord=e=>e>=4?'four times super effective':e>=2?'super effective':e===0?'no effect':e<=.25?'barely does anything':e<1?'resisted':'';
// What the better choice would have changed, to end a sentence starting "… would have".
// ctx + id vary the wording, so two mistakes in one battle don't read the same.
function gainText(ctx,id,actual,best,won){
 const wonB=avgOf(best.runs,r=>r.won>0?1:0),wonA=avgOf(actual.runs,r=>r.won>0?1:0);
 if(wonB>=.67&&wonA<.34)return won?phrase(ctx,id+'gw',['sealed the win right there','wrapped it up on the spot','been game over in your favour','closed the battle out then and there'],{})
  :phrase(ctx,id+'gw2',['most likely won you the battle','probably turned the whole game around','likely flipped the result your way','very likely been the winning move'],{});
 const later=best.runs.some(r=>r.turns>=COACH_DEPTH)?' two turns later':'';
 const amt=rough(Math.min(avgOf(best.runs,r=>r.hp)-avgOf(actual.runs,r=>r.hp),1));
 return phrase(ctx,id+'gh',[`put you about ${amt} HP further ahead${later}`,`left you ${amt} HP better off${later}`,`gained you about ${amt} HP of ground${later}`,`kept about ${amt} more HP on your side${later}`],{});
}
// What it went on to cost in the real battle: a Pokémon that fainted soon after, when the better line kept it alive.
function aftermath(ctx,j,i,best,said){
 const d=ctx.story.deaths.find(x=>x.i===i&&x.idx>=j.idx&&x.turn<=j.rec.pre.turn+2);if(!d||said&&d.turn===j.rec.pre.turn)return'';
 if(avgOf(best.runs,r=>r.end[ctx.me][i]>0?1:0)<.67)return'';
 const name=nameOf(j.rec.pre,ctx.me,i),when=d.turn===j.rec.pre.turn?'that same turn':d.turn===j.rec.pre.turn+1?'the very next turn':'two turns later';
 return' '+phrase(ctx,'after'+j.idx,[`It cost you: ${name} went down ${when}.`,`${name} fainted ${when}, and that one hurt.`,`That’s how you lost ${name} ${when}.`],{});
}
function describeMistake(ctx,j){
 const{me}=ctx,{rec:{pre},k,actual,best}=j,real=actual.a,alt=best.a,op=1-me,gain=best.v-actual.v,turn=pre.turn,id='m'+j.idx+'.'+k;
 const r0=actual.runs[0],myI=pre.sides[me].on[k],m=myI>=0?pre.sides[me].team[myI]:null,gt=gainText(ctx,id,actual,best,ctx.S.winner===me);
 const P=(key,list,v={})=>phrase(ctx,id+key,list,v);
 // With the rival's choice hidden, advice needs a reason that was on screen; "it would have gone better later" alone is not one.
 const open=!!j.rec.open;
 if(pre.phase==='replace'){
  const x=nameOf(pre,me,real.to),y=nameOf(pre,me,alt.to),pos=posOf(me,k),fl=foes(pre,pos,false),foe=fl.length?act(pre,fl.reduce((b,q)=>seenThreat(pre,q,pos)>seenThreat(pre,b,pos)?q:b,fl[0])):null;
  // A knockout at the end of a turn belongs to that turn (as in the log); a U-turn and the like happen mid-turn.
  const ko=!!m?.fainted,tn=!pre.wait&&!pre.q&&pre.turn>1?pre.turn-1:pre.turn;
  let why='';if(foe){const tx=withActive(pre,pos,real.to,()=>seenMax(pre,pos)),ty=withActive(pre,pos,alt.to,()=>seenMax(pre,pos));
   if(tx>ty+.15)why=P('w',[`${foe.name} could hit ${x} for about ${rough(Math.min(tx,1))}; ${y} would have taken only ${rough(Math.min(ty,1))}.`,`Against ${foe.name}, ${x} was in danger (about ${rough(Math.min(tx,1))} a hit) while ${y} shrugs it off at ${rough(Math.min(ty,1))}.`])}
  if(!why&&!open)return null;
  return{type:'send',turn:tn,head:P('h',[`${y} was the right call`,`Send ${y} next time`,`Wrong Pokémon in`]),text:P('t',ko?[`After the knockout you sent in ${x}. `,`You picked ${x} to come in. `]:[`You brought in ${x}. `,`You picked ${x} to come in. `])+(why||`${y} would have ${gt}.`)+aftermath(ctx,j,real.to,best),w:gain}}
 if(!m)return null;
 const realMv=real.k==='move'?MV[m.mv[real.i]]?.n:null,altMv=alt.k==='move'?MV[m.mv[alt.i]]?.n:null,foeHit=hitter(r0,me,real.k==='switch'?real.to:myI),mover={s:me,i:myI};
 if(real.k==='move'&&alt.k==='move'){
  const tg=targetOf(pre,me,alt),tr=targetOf(pre,me,real);if(!tg||!tr)return null;
  const dr=dealt(r0,mover,tr.s,tr.i),da=avgOf(best.runs,r=>dealt(r,mover,tg.s,tg.i)),koA=avgOf(best.runs,r=>koBy(r,mover,tg.s,tg.i)?1:0),koR=koIn(r0,tr.s,tr.i);
  const rm=MV[m.mv[real.i]],noHit=rm.c==='X'||SLOW_HITS.has(rm.key)||!!rm.e.two; // not a move that does damage right away
  if(koR&&!(koA>=.5&&tg.i!==tr.i))return null;
  if(r0.ev.some(e=>e.k==='switch'&&sideOf(e.s)===tr.s))return null;
  const missed=r0.ev.some(e=>e.k==='miss'&&sideOf(e.s)!==me),eA=effWord(effNow(pre,MV[m.mv[alt.i]].t,tg.m.ty)),eR=effWord(effNow(pre,MV[m.mv[real.i]].t,tr.m.ty));
  const v={m:m.name,real:realMv,alt:altMv,foe:tr.m.name,tgt:tg.m.name,d:pct(dr),da:rough(da)};
  const did=missed?P('miss',[`{m}’s {real} missed {foe}`,`{m} went for {real} and missed`],v):koBy(r0,mover,tr.s,tr.i)?`${m.name}’s ${realMv} knocked out ${tr.m.name}`:!r0.did.used.has(me+'.'+myI)?`${m.name} never got to use ${realMv}`:dr<.01&&noHit?`${m.name} used ${realMv}`:dr<.01?P('zero',[`{m}’s {real} did nothing to {foe}`,`{real} bounced off {foe}`],v):eR==='resisted'||eR==='barely does anything'?P('res',[`{m}’s {real} was resisted and only did {d} to {foe}`,`{m} used {real}, which {foe} resists, for {d}`],v):P('chip',[`{m}’s {real} took {d} off {foe}`,`{m} used {real} for {d} on {foe}`],v);
  const sup=eA==='super effective'||eA==='four times super effective';
  const could=koA>=.5&&!koR?P('ko',[`{alt}${sup?` (${eA})`:''} would have knocked {tgt} out on the spot`,`{alt}${sup?`, ${eA},`:''} finishes {tgt} right there`],v):da>dr+.08&&!koR?P('more',[`{alt} would have taken about {da}${sup?`: it’s ${eA}`:''}`,`{alt} does about {da}${sup?`, ${eA}`:''}`],v):open?`${altMv} would have ${gt}`:null;if(!could)return null;
  return{type:'move',turn,head:P('h',koA>=.5&&!koR?[`Missed a knockout`,`${altMv} would have finished it`,`Knockout left on the table`]:[`${altMv} was the better move`,`Wrong move`,`More damage was there`]),text:cap(did)+'. '+cap(could)+'.'+aftermath(ctx,j,myI,best),w:gain}}
 if(real.k!=='switch'&&alt.k==='switch'){
  const y=nameOf(pre,me,alt.to),took=foeHit?.pct||0,ko=koBy(r0,null,me,myI),yTook=avgOf(best.runs,r=>dealt(r,null,me,alt.to)),yLost=avgOf(best.runs,r=>lost(r,me,alt.to)),ts=threatSwap(pre,posOf(me,k),alt.to);
  const src=foeHit?`${foeHit.name}’s ${foeHit.mv}`:'',v={m:m.name,y,src:src||'that attack',by:src?` by ${src}`:'',to:src?` to ${src}`:'',from:src?` from ${src}`:'',t:pct(took),u:yTook<.02?'no damage':rough(yTook),only:yTook<.02?'nothing':'only '+rough(yTook),why:whyText(pre,me,alt.to,foeHit)};
  // Was that hit visible beforehand: announced, used before, or of the attacker's own type?
  const fh=foeHit&&pre.sides[op].team.find(f=>f.name===foeHit.name),fid=foeHit&&MV.findIndex(x=>x.n===foeHit.mv),vis=open||!!fh&&((fh.usedMv||[]).includes(fid)||(fh.ill?fh.ill.ty:fh.ty).includes(foeHit.t));
  let text;
  if(ko&&yLost<.9&&vis)text=P('ko',[`{m} stayed in and got knocked out{by}. {y} could have come in and taken it{why}.`,`Leaving {m} in was costly: it fainted{to}. {y} takes that hit for {u}{why}.`,`{m} was a sitting duck for {src}. {y} was the safe switch{why}.`],v);
  else if(!ko&&took<=.05&&ts&&ts.now>ts.then+.15)text=P('thr',[`{m} stayed in, but ${ts.foe.name} can hit it for about ${rough(Math.min(ts.now,1))}. {y} takes only ${rough(Math.min(ts.then,1))} from it.`,`${ts.foe.name} threatened {m} with about ${rough(Math.min(ts.now,1))} a hit. That’s the moment to bring in {y} (only ${rough(Math.min(ts.then,1))}).`],v);
  else if(yTook<took-.1&&yLost<lost(r0,me,myI)-.1&&vis)text=P('dmg',[`{m} stayed in and took {t}{from}. {y} would have taken {only}{why}.`,`{m} soaked up {t}{from}; {y} was the better wall here ({u}{why}).`],v);
  else if(open)text=`${m.name} stayed in${realMv?` to use ${realMv}`:''}. Switching to ${y} would have ${gt}.`;else return null;
  return{type:'stay',turn,head:P('h',ko?[`Should have switched out`,`Get out of there`,`Switch to ${y}`]:[`Switch to ${y}`,`Time to switch`,`Bad matchup to stay in`]),text:text+aftermath(ctx,j,myI,best,ko),w:gain}}
 if(real.k==='switch'&&alt.k==='move'){
  const x=nameOf(pre,me,real.to),xTook=dealt(r0,null,me,real.to),tg=targetOf(pre,me,alt),da=tg?avgOf(best.runs,r=>dealt(r,mover,tg.s,tg.i)):0,koA=tg?avgOf(best.runs,r=>koBy(r,mover,tg.s,tg.i)?1:0):0;
  const came=xTook>.05?P('c',[`You pulled ${m.name} out and ${x} took ${pct(xTook)} coming in`,`${x} came in and ate ${pct(xTook)}`]):`You switched ${m.name} out for ${x}`;
  const could=tg&&koA>=.5?`${m.name} could have stayed and knocked ${tg.m.name} out with ${altMv}`:tg&&da>.1?`${m.name} could have stayed and hit ${tg.m.name} with ${altMv} for about ${rough(da)}`:open?`staying in with ${altMv} would have ${gt}`:null;if(!could)return null;
  return{type:'switchOut',turn,head:P('h',[`Stay in and attack`,`No need to switch`,`${m.name} had this`]),text:`${came}. ${cap(could)}.`+aftermath(ctx,j,real.to,best),w:gain}}
 if(real.k==='switch'&&alt.k==='switch'){
  const x=nameOf(pre,me,real.to),y=nameOf(pre,me,alt.to),xTook=foeHit?.pct||0,yTook=avgOf(best.runs,r=>dealt(r,null,me,alt.to)),wy=whyText(pre,me,alt.to,foeHit);
  if(yTook>=xTook-.1&&!open)return null;
  const text=yTook>=xTook-.1?`You brought in ${x}. ${y} would have ${gt}.`:P('t',[`${x} came in and took ${pct(xTook)}${foeHit?` from ${foeHit.mv}`:''}. ${y} would have taken ${yTook<.02?'nothing':'about '+rough(yTook)}${wy}.`,`Switching to ${x} cost ${pct(xTook)}${foeHit?` to ${foeHit.mv}`:''}. ${y} was the cleaner switch (${yTook<.02?'no damage':'about '+rough(yTook)}${wy}).`]);
  return{type:'switchPick',turn,head:P('h',[`${y} was the better switch`,`Wrong switch`]),text:text+aftermath(ctx,j,real.to,best),w:gain}}
 if(!open)return null;
 const did=real.k==='item'?'using a bag item':'that',instead=alt.k==='move'?`${m.name}’s ${altMv}`:`switching to ${nameOf(pre,me,alt.to)}`;
 return{type:'other',turn,head:alt.k==='move'?`${altMv} was the better choice`:`Switch to ${nameOf(pre,me,alt.to)}`,text:`Instead of ${did}, ${instead} would have ${gt}.`,w:gain};
}

// ---------- the match in a sentence or two ----------
function verdict(ctx){
 const{S,me,story}=ctx,op=1-me,rival=S.sides[op].name,won=S.winner===me,draw=S.winner===-1,last=story.steps[story.steps.length-1];
 const lead=story.steps.filter(x=>x.phase==='choose'||x===last).map(x=>({turn:x.turn,v:x.after,a:alive(x.post,me),b:alive(x.post,op)}));
 const best=lead.reduce((b,x)=>x.v>b.v?x:b,lead[0]||{v:0}),worst=lead.reduce((b,x)=>x.v<b.v?x:b,lead[0]||{v:0});
 const left=S.sides[me].team.filter(m=>!m.fainted),theirsLeft=S.sides[op].team.filter(m=>!m.fainted),turns=S.turn-1;
 const sweeper=story.theirs.map((x,i)=>({...x,i})).filter(x=>x.ko>=3).sort((a,b)=>b.ko-a.ko)[0],mvp=story.mine.map((x,i)=>({...x,i})).sort((a,b)=>b.ko-a.ko||b.dealt-a.dealt)[0];
 const star=mvp&&mvp.ko>=2?' '+phrase(ctx,'vs',[`${S.sides[me].team[mvp.i].name} did the heavy lifting with ${mvp.ko} knockouts.`,`${S.sides[me].team[mvp.i].name} was your star: ${mvp.ko} knockouts.`],{}):'';
 const P=(k,l)=>phrase(ctx,'v'+k,l,{});
 // Who was ahead, read off the momentum graph shown on the same screen (within .05 counts as even there).
 const line=momentumSeries(S,me).slice(1).map(p=>p[0]),led=line.filter(v=>v>.05).length,behind=line.filter(v=>v<-.05).length;
 if(S.forfeit!=null&&last){const a=alive(last.post,me),b=alive(last.post,op),n=`${turns} turn${turns===1?'':'s'}`;
  if(S.forfeit===me)return a>b?`You forfeited after ${n} while ahead ${a}–${b}. That one was still yours to win.`:a<b?`You forfeited after ${n}, down ${a}–${b}.`:`You forfeited after ${n} with both sides level at ${a}–${b}.`;
  return a>b?`${rival} forfeited after ${n}, with you ahead ${a}–${b}.`:a<b?`${rival} forfeited after ${n}, even though they were ahead ${b}–${a}.`:`${rival} forfeited after ${n} with both sides level at ${a}–${b}.`}
 const tw=`${turns} turn${turns===1?'':'s'}`;
 if(draw)return P('d',[`A draw after ${tw}: both teams went down together.`,`Nobody left standing. A draw after ${tw}.`,`Dead even after ${tw} — the last two Pokémon fell as one.`,`A ${tw} stalemate: you traded all the way to nothing left on either side.`]);
 if(won){
  if(worst.v<=-1.3&&worst.a<worst.b)return P('cb',[`What a comeback. On turn ${worst.turn} you were down ${worst.a} Pokémon to ${worst.b}, and you still won.`,`You were behind ${worst.a}–${worst.b} on turn ${worst.turn} and turned it around. Great fight back.`,`Down ${worst.a}–${worst.b} on turn ${worst.turn} and you still pulled it out — that takes nerve.`,`Written off at ${worst.a}–${worst.b} on turn ${worst.turn}, you clawed the whole thing back.`])+star;
  if(left.length===1&&left[0].hp/left[0].maxhp<.35)return P('cl',[`Close one. ${left[0].name} won it alone with ${pct(left[0].hp/left[0].maxhp)} HP left.`,`That went down to the wire: ${left[0].name} was your last Pokémon standing, on ${pct(left[0].hp/left[0].maxhp)}.`,`${left[0].name} finished the job on fumes — ${pct(left[0].hp/left[0].maxhp)} HP to spare.`,`Right to the edge: ${left[0].name} closed it out with only ${pct(left[0].hp/left[0].maxhp)} left.`]);
  if(!left.length)return P('w0',[`You won with nobody left standing: ${rival}’s last Pokémon went down just before yours.`,`As close as a win gets: both last Pokémon fell, and ${rival}’s fell first.`])+star;
  if(!behind&&led)return P('cw',[`A controlled win: you were never really behind and finished with ${nWord(left.length)} Pokémon left.`,`Clean win in ${tw}. ${rival} never got ahead of you.`,`You dictated that one start to finish — ${nWord(left.length)} Pokémon still up at the end.`,`Never in doubt: you kept the lead the whole way and closed with ${nWord(left.length)} left.`])+star;
  return P('w',[`You won in ${tw} with ${nWord(left.length)} Pokémon left.`,`A win, with ${nWord(left.length)} still standing at the end.`,`That’s the win — ${nWord(left.length)} Pokémon to spare after ${tw}.`,`Job done in ${tw}, ${nWord(left.length)} still on their feet.`])+star;
 }
 if(sweeper){const f=S.sides[op].team[sweeper.i],ups=[...new Set(sweeper.setups)];return P('sw',[`${f.name} ran through your team: ${sweeper.ko} of your Pokémon fell to it.`,`This one was all about ${f.name}. It knocked out ${sweeper.ko} of your team on its own.`,`${f.name} went unanswered and took ${sweeper.ko} of your Pokémon with it.`,`One Pokémon decided this: ${f.name} swept ${sweeper.ko} of your team.`])+(ups.length?` It set up with ${andList(ups)} first.`:'')}
 if(best.v>=1.2&&best.a>best.b)return P('th',[`You had this one: up ${best.a}–${best.b} on turn ${best.turn}, then it slipped away.`,`You were ahead ${best.a}–${best.b} on turn ${best.turn}. The lead didn’t hold.`,`Turn ${best.turn} had you in front ${best.a}–${best.b} — that’s the lead that got away.`,`${best.a}–${best.b} up on turn ${best.turn}, and it unravelled from there.`]);
 if(theirsLeft.length===1&&theirsLeft[0].hp/theirsLeft[0].maxhp<.35)return P('nm',[`So close. ${rival} won with only ${theirsLeft[0].name} left, on ${pct(theirsLeft[0].hp/theirsLeft[0].maxhp)} HP.`,`One more hit and it was yours: ${theirsLeft[0].name} survived on ${pct(theirsLeft[0].hp/theirsLeft[0].maxhp)}.`,`A whisker away — ${theirsLeft[0].name} held on at ${pct(theirsLeft[0].hp/theirsLeft[0].maxhp)} for ${rival}.`,`You nearly had it: ${rival}’s ${theirsLeft[0].name} scraped through on ${pct(theirsLeft[0].hp/theirsLeft[0].maxhp)}.`]);
 if(!theirsLeft.length)return P('l0',[`As close as it gets: both last Pokémon went down, and yours fell first.`,`Nobody was left on either side. Your last Pokémon went down just before ${rival}’s.`]);
 if(line.length>2&&led*2>line.length)return P('lf',[`You led for much of it, but ${rival} finished stronger.`,`Ahead for most of the battle, but ${rival} closed it out.`,`You were in front most of the way; ${rival} just had the better endgame.`,`The lead was yours for much of ${tw}, then ${rival} found another gear.`]);
 if(led||behind*2<=line.length)return P('le',[`${rival} won in ${tw} with ${nWord(theirsLeft.length)} Pokémon left.`,`Lost in ${tw}. ${rival} had ${nWord(theirsLeft.length)} Pokémon left at the end.`]);
 return P('l',[`${rival} took control early and kept it, finishing with ${nWord(theirsLeft.length)} Pokémon left.`,`A tough one. ${rival} stayed ahead for most of the ${tw}.`,`${rival} grabbed the lead early and never let you back in — ${nWord(theirsLeft.length)} left at the end.`,`Not your day: ${rival} set the pace from the start and held it through ${tw}.`]);
}

// ---------- patterns over the whole battle ----------
function patterns(ctx,mistakes){
 const{S,me,story}=ctx,op=1-me,team=S.sides[me].team,foesT=S.sides[op].team,out=[],P=(k,l)=>phrase(ctx,'p'+k,l,{});
 const total=story.theirs.reduce((a,x)=>a+x.dealt,0);
 // The opposing Pokémon that did the most, with how to handle it.
 const top=story.theirs.map((x,i)=>({...x,i})).sort((a,b)=>b.ko-a.ko||b.dealt-a.dealt)[0];
 if(top&&total>0&&(top.dealt/total>=.35||top.ko>=2)){
  const f=foesT[top.i],mv=Object.entries(top.moves).sort((a,b)=>b[1]-a[1])[0],t=mv?top.types[mv[0]]:-1,share=Math.round(top.dealt/total*100);
  // How much of that type each of yours takes, with its ability (Levitate, Flash Fire…).
  const takes=m=>ign(f)?eff(t,m.ty):tgMult(t,m.ty,TG_O0(),tgAbKey(m.ability));
  const res=t>=0?team.filter(m=>takes(m)<1).sort((a,b)=>takes(a)-takes(b)).slice(0,2):[],cover=t>=0?TY.map((n,i)=>i).filter(i=>eff(t,[i])<1).slice(0,3).map(i=>TY[i]):[];
  const ups=[...new Set(top.setups)],faster=team.every(m=>m.st[5]<f.st[5]);
  let text=share<35?`${f.name} knocked out ${nWord(top.ko)} of your team${ups.length?'':` with ${mv?mv[0]:'its attacks'}`}`:P('tA',[`${f.name} did ${share}% of the damage your team took${top.ko?` and knocked out ${nWord(top.ko)} of your team`:''}`,`${f.name} was the real problem: ${share}% of all the damage you took${top.ko?`, ${top.ko} knockout${top.ko>1?'s':''}`:''}`]);
  if(ups.length)text+=P('tU',[`, after setting up with ${andList(ups)}`,`. It boosted with ${andList(ups)} and got free rein`]);
  text+='. ';
  if(ups.length)text+=P('tF',[`Hit it hard before it boosts, or answer the boost with a priority move, Haze or Taunt.`,`Don’t give it free turns: attack the moment it starts setting up.`]);
  else if(mv&&t>=0)text+=res.length?P('tR',[`${andList(res.map(m=>m.name))} ${res.length>1?'take':'takes'} little or nothing from ${mv[0]}: switch to ${res.length>1?'one of them':'it'} when ${f.name} comes in.`,`Your answer was ${andList(res.map(m=>m.name))}: ${mv[0]} barely touches ${res.length>1?'them':'it'}. Bring ${res.length>1?'them':'it'} in early.`]):P('tN',[`Nothing on your team resists ${TY[t]} moves like ${mv[0]}. A ${orList(cover)} type would.`,`Your team had no ${TY[t]} resist for ${mv[0]}. Think about adding a ${orList(cover)} type.`]);
  if(faster&&!ups.length)text+=' It was also faster than everything on your team.';
  out.push({kind:'threat',head:P('tH',[`How to stop ${f.name}`,`The ${f.name} problem`,`Your answer to ${f.name}`]),text,w:1.2+top.ko*.2})}
 // Habits: the same kind of mistake again and again.
 const count=t=>mistakes.filter(x=>x.type===t).length;
 if(count('stay')>=2)out.push({kind:'habit',head:P('hS',['You stay in too long','Know when to retreat','Learn to let go']),text:P('hSt',[`${cap(nWord(count('stay')))} times a switch would have saved HP or a Pokémon. When the other side has a super-effective hit ready, swap first.`,`It happened ${count('stay')} times: a Pokémon stayed in against a bad matchup. A quick switch keeps your team healthy.`,`${cap(nWord(count('stay')))} Pokémon dug in against a losing matchup. Reading the danger and pivoting out early would have kept them around.`,`You held your ground ${count('stay')} times when retreating was the play. There’s no shame in a switch that dodges a big hit.`]),w:1});
 if(count('move')>=2)out.push({kind:'habit',head:P('hM',['Check your damage','Pick the strongest hit','Read the type chart']),text:P('hMt',[`${cap(nWord(count('move')))} times a stronger attack was there. Check type matchups before you tap a move.`,`You left damage on the table ${count('move')} times. Super-effective moves end fights faster.`,`${cap(nWord(count('move')))} times a harder-hitting option sat unused. A quick glance at what’s super effective pays off.`,`Damage was there for the taking ${count('move')} times. The faster you KO, the fewer turns they get to hurt you.`]),w:.95});
 if(count('switchOut')>=2)out.push({kind:'habit',head:P('hO',['Too many switches','Trust your attackers','Stand and fight']),text:P('hOt',[`${cap(nWord(count('switchOut')))} times staying in and attacking beat switching.`,`You switched out ${count('switchOut')} times when the Pokémon on the field could have kept attacking.`,`${cap(nWord(count('switchOut')))} switches gave up a turn the Pokémon on the field would have spent hitting harder.`,`Pivoting isn’t free — ${count('switchOut')} times the Pokémon already out was your best attacker.`]),w:.9});
 // Free hits on switch-ins.
 if(story.switches>=4&&story.freeHits/story.switches>=.6)out.push({kind:'habit',head:P('fH',['Free hits','Switching cost you','Telegraphed switches']),text:P('fHt',[`You switched ${story.switches} times, and ${S.sides[op].name} got a free hit on ${story.freeHits} of them.`,`${story.freeHits} of your ${story.switches} switches walked straight into an attack.`,`${story.freeHits} of ${story.switches} switches came in on a hit — pivot on a turn they can’t punish, or use a slow pivot move.`,`Switching ${story.switches} times handed ${S.sides[op].name} ${story.freeHits} free hits. Time your switches for when they’re forced to act first.`]),w:.8});
 // Entry hazards.
 if(story.hazard>=.5){const hz=andList(story.hzKinds);out.push({kind:'hazard',head:P('hz',[`${hz} wore you down`,'Hazards hurt','Death by a thousand cuts']),text:P('hzt',[`${hz} on your side took about ${Math.round(story.hazard*100)}% HP in total from your switch-ins. Switch less, or bring a Pokémon with Rapid Spin or Defog.`,`Your switch-ins lost about ${Math.round(story.hazard*100)}% HP to ${hz}. Fewer switches, or a hazard remover, would save that.`,`${hz} quietly ate about ${Math.round(story.hazard*100)}% of your HP across the battle. A Rapid Spin or Defog user clears it for good.`,`Every switch into ${hz} chipped you — about ${Math.round(story.hazard*100)}% HP all told. Remove it early, or stay in more.`]),w:.75})}
 // Knocked out before moving.
 if(story.early.length>=2){const names=[...new Set(story.early.map(x=>team[x.i].name))],by=[...new Set(story.early.map(x=>x.by?.name).filter(Boolean))],prio=team.some(m=>m.mv.some(x=>MV[x].pr>0&&MV[x].c!=='X'));
  out.push({kind:'speed',head:P('sp',[`Outsped ${story.early.length} times`,'Too slow','Beaten to the punch']),text:`${andList(names)} fainted before ${names.length>1?'they':'it'} could move${by.length?`, mostly to ${andList(by.slice(0,2))}`:''}. `+(prio?P('spP',['Use your priority moves to finish weakened foes first.','Your priority moves are the answer when you’re outsped.','Lean on priority: it hits first no matter how slow you are.']):P('spN',['No one on your team has a priority attack. A faster Pokémon or a Choice Scarf would help.','A priority move or a Choice Scarf user would stop this.','Without any priority, a faster Pokémon or a Choice Scarf is how you hit first.'])),w:.7+story.early.length*.05})}
 // A Pokémon that did nothing.
 const support=i=>{const x=team[i].sx||{};return x.st||x.hz||x.scr||x.heal>=.25||x.up>=2||x.wx||x.cure},idle=story.mine.map((x,i)=>({...x,i})).filter(x=>x.field>=3&&x.dealt<.25&&x.ko===0&&!support(x.i)).sort((a,b)=>b.field-a.field)[0];
 if(idle){const m=team[idle.i],resisted=idle.effs.length>=2&&idle.effs.filter(e=>e<1).length>=idle.effs.length/2,stat=idle.used>0&&idle.effs.length<idle.used/2;
  out.push({kind:'idle',head:P('id',[`${m.name} didn’t pull its weight`,`What happened to ${m.name}?`,`${m.name} was along for the ride`]),text:`${m.name} was out for ${idle.field} turns but ${idle.dealt<.005?'did no damage':`did only ${Math.round(idle.dealt*100)}% damage in total`}. `+(resisted?P('idR',['Most of its attacks were resisted. It needs a coverage move.','Its hits kept landing on resisting types. Give it another attack type.','The foes it faced shrugged off its moves — a second attack type would open things up.']):stat?P('idS',['It spent most turns on status moves.','Too many turns went into moves that don’t do damage.','Lots of setup and status, not much pressure — mix in a turn of real damage.']):P('idO',['Switch it in where its attacks are super effective.','Pick its fights better: bring it in against Pokémon it hits hard.','It was in the wrong fights — save it for matchups it actually wins.'])),w:.6})}
 // Burned physical attackers.
 const burn=story.ailments.find(a=>a.st==='brn'&&coachPhysical(team[a.i])&&!['guts','flareboost'].includes(team[a.i].ability)&&story.steps.some(x=>x.turn>a.turn&&(x.post?.sides?.[me]?.team?.[a.i]?.sx?.out||0)>(x.pre?.sides?.[me]?.team?.[a.i]?.sx?.out||0)));
 if(burn)out.push({kind:'status',head:P('br',['The burn crippled you','Burned attacker','Half damage, whole problem']),text:`${team[burn.i].name} was burned on turn ${burn.turn}${burn.by?` by ${burn.by.mv}`:''}, and its physical attacks did half damage from then on. `+P('brt',['Switch it out after a burn, or give it a Lum Berry.','A Lum Berry, or switching straight out, saves a burned attacker.','A burn halves a physical attacker — pivot it out, or run a Lum Berry to shrug it off.']),w:.65});
 // Your best performer.
 const star=story.mine.map((x,i)=>({...x,i})).sort((a,b)=>b.ko-a.ko||b.dealt-a.dealt)[0];
 if(star&&star.ko>=3&&S.winner!==me)out.push({kind:'good',head:P('st',[`${team[star.i].name} kept you in it`,`Bright spot: ${team[star.i].name}`,`${team[star.i].name} did its part`]),text:`${star.ko} knockouts, and damage worth about ${Math.round(star.dealt*2)/2} full Pokémon. `+P('stt',['Keep it healthy early; it can win games late.','Build your plan around it.','Protect it through the midgame — it’s a closer.']),w:.5});
 return out;
}

// ---------- everything together ----------
// Where the real battle stood a couple of turns after a choice (the same distance the replays look ahead).
function realAfter(story,j){const end=j.rec.pre.turn+COACH_DEPTH;let at=null;for(const x of story.steps){if(x.idx<j.idx)continue;if(x.turn>end)break;at=x}return at?at.after:null}
function coachItems(S,me,judged,story){
 const ctx={S,me,story,id:String(story.steps[0]?.pre?.r??0)};
 // A choice that really worked out at least as well as the better line is not called a mistake.
 const strong=judged.filter(j=>{if(!(j&&j.best.v-j.actual.v>=COACH_GAP&&j.best.runs.every((r,i)=>r.v>j.actual.runs[i].v)))return false;const rv=realAfter(story,j);return rv==null||rv<j.best.v-.1});
 const described=strong.map(j=>describeMistake(ctx,j)).filter(Boolean);
 // The three biggest moments, told in the order they happened.
 const seen=new Set(),moments=[];for(const d of described.slice().sort((a,b)=>b.w-a.w)){if(moments.length>=3)break;if(seen.has(d.turn))continue;seen.add(d.turn);moments.push({...d,kind:'fix'})}
 moments.sort((a,b)=>a.turn-b.turn);
 // Bad luck and great plays.
 const extra=[];
 const unlucky=judged.filter(j=>j&&!strong.includes(j)&&j.actual.v-j.actual.runs[0].v>=.6).sort((a,b)=>(b.actual.v-b.actual.runs[0].v)-(a.actual.v-a.actual.runs[0].v))[0];
 if(unlucky){const l=story.luck.find(x=>x.turn===unlucky.rec.pre.turn);if(l&&!seen.has(l.turn))extra.push({kind:'luck',turn:l.turn,head:phrase(ctx,'lu',['Unlucky','Bad luck, good plan','The dice weren’t with you'],{}),text:`${l.s}. `+phrase(ctx,'lut',['Replayed with normal luck, the same choice works out much better: keep making it.','That was the dice, not you. The plan was right.'],{}),w:.55})}
 const good=judged.filter(j=>j&&j.actual.v-j.best.v>=.4).sort((a,b)=>(b.actual.v-b.best.v)-(a.actual.v-a.best.v))[0];
 if(good&&!seen.has(good.rec.pre.turn)){const{pre}=good.rec,a=good.actual.a,i=pre.sides[me].on[good.k],m=i>=0?pre.sides[me].team[i]:null;
  const what=a.k==='switch'?`bringing in ${nameOf(pre,me,a.to)}`:m&&a.k==='move'?`${m.name}’s ${MV[m.mv[a.i]]?.n}`:'';
  if(what)extra.push({kind:'good',turn:pre.turn,head:phrase(ctx,'gd',['Great read','Best play of the match','Spot on'],{}),text:`${cap(what)} was the best option you had, by a distance.`+(S.winner===me?' That’s the play that set up the win.':' More of that.'),w:.5})}
 const pats=patterns(ctx,described).sort((a,b)=>b.w-a.w).slice(0,moments.length>=3?2:3);
 // How often the choice made was the best one, for the trainer rating on the results screen.
 const js=judged.filter(Boolean),acc={n:js.length,top:js.filter(j=>j.best.v-j.actual.v<=.05).length,bad:described.length};acc.ok=js.filter(j=>j.best.v-j.actual.v<COACH_GAP).length-acc.top;
 return{verdict:verdict(ctx),items:[...moments,...pats,...extra].slice(0,6),acc};
}

// Runs the whole analysis a few turns at a time so the screen stays smooth. Calls back with {verdict, items}, or null without a record.
function analyzeBattle(S,me,done){
 const known=COACH_OUT.get(S);if(known&&!known.busy){done(known.items);return}if(known?.busy){known.wait.push(done);return}
 const hist=COACH.get(S)||[];const job={busy:true,wait:[done]};COACH_OUT.set(S,job);
 const finish=out=>{COACH_OUT.set(S,{items:out});for(const f of job.wait)try{f(out)}catch{}};
 if(!hist.length){finish(null);return}
 const tasks=[];hist.forEach((rec,idx)=>{const p=rec.pre;if(p.phase==='lead'||!p.need[me])return;coachSlots(p,rec.acts[me]).forEach((a,k)=>{if(a&&a.k!=='pass')tasks.push([rec,idx,k])})});
 const judged=[];let i=0;
 const work=()=>{const t0=Date.now();try{while(i<tasks.length&&Date.now()-t0<14){judged.push(judgeChoice(tasks[i][0],tasks[i][1],me,tasks[i][2]));i++}}catch(e){i=tasks.length}
  if(i<tasks.length){setTimeout(work,0);return}
  let out=null;try{out=coachItems(S,me,judged,battleStory(hist,me))}catch(e){console.error('coach',e);out=null}finish(out)};
 setTimeout(work,0);
}
