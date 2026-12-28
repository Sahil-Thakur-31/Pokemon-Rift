// Pokémon Rift: Rift Quiz (Home → Rift Quiz). Ten questions about Pokémon, built fresh each round from the
// Pokédex itself — typings, base stats, weight, generation and abilities — never a fixed list. Four options a
// question; the best score, longest streak and plays are kept on this device.
const RQZ={i:-1,n:10,score:0,streak:0,top:0,q:null,pick:null,log:[],newBest:false};
const rqBest=()=>{const b=ls.get('riftquiz',null);return b&&typeof b==='object'?b:{best:0,plays:0,streak:0}};
const rqRand=n=>Math.floor(Math.random()*n);
const rqShuffle=a=>{for(let i=a.length-1;i>0;i--){const j=rqRand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const RQ_STAT=['HP','Attack','Defense','Sp. Atk','Sp. Def','Speed'];
const rqBst=s=>s.bs.reduce((a,v)=>a+v,0);
// The quiz pool: base forms the game can show, with real stats. Built once.
let RQ_POOL=null;
const rqPool=()=>RQ_POOL||=dex.filter(s=>s&&!s.alt&&!/Gmax/.test(s.n)&&Array.isArray(s.bs)&&s.bs.length===6&&spAllowed(s,[]));
const rqPick=(not=[])=>{const P=rqPool();for(let g=0;g<200;g++){const s=P[rqRand(P.length)];if(!not.includes(s.id))return s}return P[0]};
// Four distinct Pokémon for a "which of these" question.
function rqFour(){const P=rqPool(),out=[];for(let g=0;g<400&&out.length<4;g++){const s=P[rqRand(P.length)];if(!out.some(x=>x.id===s.id))out.push(s)}return out.length===4?out:null}
// Three wrong typings, each different from the right one and each other.
function rqTypeWrong(right){const key=a=>[...a].sort((x,y)=>x-y).join(','),seen=new Set([key(right)]),out=[];
 for(let g=0;g<200&&out.length<3;g++){const s=rqPick(),k=key(s.ty);if(!seen.has(k)){seen.add(k);out.push([...s.ty])}}
 for(let t=0;out.length<3&&t<TY.length;t++){const k=key([t]);if(!seen.has(k)){seen.add(k);out.push([t])}}
 return out}
// A short, true extra about a Pokémon, shown under the answer — skipping whatever the question already gave away.
function rqFact(id,avoid){const s=SP[id];if(!s)return '';const bst=rqBst(s),mi=s.bs.indexOf(Math.max(...s.bs)),pool=[],add=t=>{if(t)pool.push(t)};
 const lj=a=>a.length<=1?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
 const X=(typeof DEX_EXTRA_OK==='function'&&DEX_EXTRA_OK())?DEX_EXTRA:null;
 // Striking category facts (Legendary and friends) carry extra weight — they're the most memorable.
 const grpName={legendary:'a Legendary Pokémon',mythical:'a Mythical Pokémon',ultrabeast:'an Ultra Beast',paradox:'a Paradox Pokémon'};
 (typeof spTags==='function'?spTags(s):[]).forEach(t=>{if(grpName[t]){add(`It's ${grpName[t]}.`);add(`It's ${grpName[t]}.`)}});
 // Straight from the type chart: what hits it hard, what can't touch it.
 if(typeof eff==='function'){const weak=[],imm=[];
  for(let t=0;t<TY.length;t++){const m=eff(t,s.ty);if(m===0)imm.push(TY[t]);else if(m>=4)weak.unshift([TY[t],4]);else if(m>=2)weak.push([TY[t],2])}
  const quad=weak.filter(w=>w[1]===4).map(w=>w[0]),names=weak.map(w=>w[0]);
  if(imm.length)add(`It takes no damage at all from ${lj(imm)} moves.`);
  if(quad.length)add(`It takes a brutal 4× damage from ${lj(quad)}.`);
  if(!names.length)add(`No type is super-effective against it.`);
  else if(names.length<=3&&avoid!=='type')add(`It's weak to ${lj(names)}.`);}
 // Its ability, with the real effect when there is one.
 const abKeys=(s.abs||[]).filter(k=>AB[k]&&AB[k][0]);
 if(avoid!=='ability'&&abKeys.length){const a=AB[abKeys[rqRand(abKeys.length)]],d=(a[1]||'').split(' · ').pop().trim();
  if(d&&d.length<=80&&!/^No effect/.test(a[1]))add(`Its ${esc(a[0])} ability: ${esc(d.replace(/\.$/,''))}.`);
  else add(`It can have the ability ${esc(a[0])}.`)}
 // Evolution, species category, a real Pokédex entry and height — straight from the dex.
 if(X){const st=typeof dxStage==='function'?dxStage(s):'';
  if(st==='single')add(`It doesn't evolve.`);else if(st==='final')add(`It's the final form of its evolution line.`);
  else if(st==='first')add(`It's a first-stage Pokémon with more evolutions ahead.`);else if(st==='middle')add(`It's a middle-stage evolution.`);
  const g=X.g&&X.g[s.dex];if(g)add(`It's known as the ${esc(g)}.`);
  const fl=X.f&&X.f[s.dex];if(fl&&fl.length<=130)add(esc(fl));
  const h=typeof dxHeight==='function'?dxHeight(s):0;if(h)add(`It stands about ${h.toFixed(1)} m tall.`)}
 // Battle identity from its stat spread.
 const atk=s.bs[1],spa=s.bs[3];
 if(Math.abs(atk-spa)>=30)add(atk>spa?`It leans physical — Attack ${atk} over Sp. Atk ${spa}.`:`It leans special — Sp. Atk ${spa} over Attack ${atk}.`);
 // The stat-sheet facts, kept as a reliable base layer.
 if(avoid!=='type')add(`It's ${s.ty.map(t=>TY[t]).join('/')}-type.`);
 if(avoid!=='bst'&&avoid!=='max')add(`Its base stats add up to ${bst}.`);
 if(avoid!=='stat'&&avoid!=='max'&&s.bs.filter(v=>v===s.bs[mi]).length===1)add(`Its best stat is ${RQ_STAT[mi]} at ${s.bs[mi]}.`);
 if(avoid!=='gen')add(`It first appeared in Generation ${s.gen}.`);
 if(avoid!=='heavy'&&typeof s.w==='number')add(`It weighs about ${(s.w/10).toFixed(1)} kg.`);
 return pool.length?pool[rqRand(pool.length)]:''}
// One question, or null if this draw didn't work out (a tie for the top, say). rqMake retries.
function rqMake(tries=0){const q=rqMake1();if(q){const fid=q.subId!=null?q.subId:q.opts[q.right];q.fact=rqFact(fid,q.k)}return q||tries>25?q:rqMake(tries+1)}
function rqMake1(){const k=['type','stat','max','bst','heavy','gen','ability'][rqRand(7)];
 if(k==='type'){const s=rqPick(),rightOpt=[...s.ty],opts=rqShuffle([rightOpt,...rqTypeWrong(s.ty)]);
  return{k,subId:s.id,subType:false,optKind:'type',opts,right:opts.indexOf(rightOpt),tag:`${esc(s.n)} type`,
   ask:`What type is ${esc(s.n)}?`,why:`${esc(s.n)} is ${s.ty.map(t=>TY[t]).join('/')}-type.`}}
 if(k==='stat'){const s=rqPick(),mx=Math.max(...s.bs);if(s.bs.filter(v=>v===mx).length>1)return null;const mi=s.bs.indexOf(mx);
  const idx=rqShuffle([mi,...rqShuffle([0,1,2,3,4,5].filter(i=>i!==mi)).slice(0,3)]);
  return{k,subId:s.id,subType:true,optKind:'text',opts:idx.map(i=>RQ_STAT[i]),right:idx.indexOf(mi),tag:`${esc(s.n)} top stat`,
   ask:`Which is ${esc(s.n)}'s highest base stat?`,why:`${esc(s.n)}'s highest base stat is ${RQ_STAT[mi]} at ${mx}.`}}
 if(k==='max'||k==='bst'||k==='heavy'){const four=rqFour();if(!four)return null;
  const st=k==='max'?rqRand(6):0,val=s=>k==='max'?s.bs[st]:k==='bst'?rqBst(s):s.w,vals=four.map(val),mx=Math.max(...vals);
  if(vals.filter(v=>v===mx).length>1)return null;const win=four[vals.indexOf(mx)],opts=rqShuffle(four.slice());
  const ask=k==='max'?`Which has the highest base ${RQ_STAT[st]}?`:k==='bst'?'Which has the highest base stat total?':'Which Pokémon is the heaviest?';
  const why=k==='max'?`${esc(win.n)} has the highest base ${RQ_STAT[st]} at ${win.bs[st]}.`:k==='bst'?`${esc(win.n)} has the highest total at ${rqBst(win)}.`:`${esc(win.n)} is the heaviest at ${(win.w/10).toFixed(1)} kg.`;
  return{k,subId:null,optKind:'mon',opts:opts.map(s=>s.id),right:opts.indexOf(win),tag:ask.replace(/^Which (?:has the |Pokémon is the )/,'').replace(/\?$/,''),ask,why}}
 if(k==='gen'){const s=rqPick(),gens=[...new Set(rqPool().map(x=>x.gen))],nums=rqShuffle([s.gen,...rqShuffle(gens.filter(g=>g!==s.gen)).slice(0,3)]);
  return{k,subId:s.id,subType:true,optKind:'text',opts:nums.map(g=>'Gen '+g),right:nums.indexOf(s.gen),tag:`${esc(s.n)} debut`,
   ask:`Which generation introduced ${esc(s.n)}?`,why:`${esc(s.n)} was introduced in Generation ${s.gen}.`}}
 // ability
 const s=rqPick();if(!s.abs?.length)return null;const ak=s.abs[rqRand(s.abs.length)],name=AB[ak]?.[0];if(!name)return null;
 const others=[];for(let g=0;g<200&&others.length<3;g++){const o=rqPick([s.id,...others.map(x=>x.id)]);if(!o.abs?.includes(ak))others.push(o)}
 if(others.length<3)return null;const opts=rqShuffle([s,...others]);
 return{k,subId:null,optKind:'mon',opts:opts.map(x=>x.id),right:opts.indexOf(s),tag:esc(name),
  ask:`Which Pokémon can have ${esc(name)}?`,why:`${esc(s.n)} can have ${esc(name)}.`}}
// A Pokémon as a card: sprite, name, and its types only when the question isn't about the typing.
const rqMonCard=(id,showType)=>{const s=SP[id];return `<span class="qzMon">${sprite({sp:id},true)}<b>${esc(s.n)}</b>${showType?`<span class="chips">${s.ty.map(t=>tchip(t)).join('')}</span>`:''}</span>`};
function rqOptsHTML(q,done){const cls=i=>!done?'':i===q.right?' right':i===RQZ.pick?' wrong':' dim';
 if(q.optKind==='mon')return `<div class="qzMons">${q.opts.map((id,i)=>`<button type="button" class="qzOpt qzMonOpt${cls(i)}" data-rq="${i}" ${done?'disabled':''}>${rqMonCard(id,true)}</button>`).join('')}</div>`;
 if(q.optKind==='type')return `<div class="qzTypes">${q.opts.map((ty,i)=>`<button type="button" class="qzOpt rqTypeOpt${cls(i)}" data-rq="${i}" ${done?'disabled':''}><span class="rqTy">${ty.map(t=>tchip(t)).join('')}</span></button>`).join('')}</div>`;
 return `<div class="rqTexts">${q.opts.map((t,i)=>`<button type="button" class="qzOpt rqTextOpt${cls(i)}" data-rq="${i}" ${done?'disabled':''}>${esc(t)}</button>`).join('')}</div>`}
function rqLogText(q){const ans=q.optKind==='mon'?esc(SP[q.opts[q.right]].n):q.optKind==='type'?q.opts[q.right].map(t=>TY[t]).join('/'):esc(q.opts[q.right]);return `${q.tag}: ${ans}`}
function riftQuizV(){const B0=rqBest(),head=`<div class="tgHead"><div>${modeBack()}<h2>Rift Quiz</h2></div></div>`,wrap=inner=>`<div class="morePage rqPage">${head}${inner}</div>`;
 if(RQZ.i<0)return wrap(`<div class="qzCard qzStart"><span class="qzBig">${icon('quiz')}</span><h3>Rift Quiz</h3><p class="mute">${RQZ.n} questions about Pokémon: typings, base stats, weight, generation and abilities. Built fresh every time.</p>
  <div class="qzStats"><span><small>Best</small><b>${B0.best}/${RQZ.n}</b></span><span><small>Longest streak</small><b>${B0.streak}</b></span><span><small>Played</small><b>${B0.plays}</b></span></div>
  <button type="button" class="pri qzGo" data-rqgo="1">${icon('play')}Start</button></div>`);
 if(RQZ.i>=RQZ.n){const p=Math.round(RQZ.score/RQZ.n*100),w=RQZ.score===RQZ.n?'Perfect!':p>=80?'Pokémon professor':p>=50?'Getting there':'Keep studying';
  return wrap(`<div class="qzCard qzEnd"><span class="qzBig">${icon('trophy')}</span><h3>${w}</h3><div class="qzScore"><b>${RQZ.score}</b><span>/ ${RQZ.n}</span></div>
  ${RQZ.newBest?`<p class="qzNew">${icon('sparkle')}New best score</p>`:`<p class="mute">Best: ${B0.best}/${RQZ.n}</p>`}
  <ol class="qzLog">${RQZ.log.map(l=>`<li class="${l.ok?'ok':'no'}"><span>${l.ok?'✓':'✗'}</span>${l.t}</li>`).join('')}</ol>
  <button type="button" class="pri qzGo" data-rqgo="1">${icon('play')}Play again</button></div>`)}
 const q=RQZ.q,done=RQZ.pick!=null,subject=q.subId!=null?`<div class="qzFoe">${rqMonCard(q.subId,!!q.subType)}</div>`:'';
 return wrap(`<div class="qzCard qzPlay"><div class="qzTop"><span class="qzN">${RQZ.i+1}<small>/${RQZ.n}</small></span><span class="qzBar"><i style="width:${RQZ.i/RQZ.n*100}%"></i></span><span class="qzPts">${icon('trophy')}${RQZ.score}${RQZ.streak>1?`<em>🔥${RQZ.streak}</em>`:''}</span></div>
 ${subject}<h3 class="qzAsk">${q.ask}</h3>${rqOptsHTML(q,done)}
 <div class="qzFoot">${done?`<div class="qzWhy ${RQZ.pick===q.right?'ok':'no'}"><b>${RQZ.pick===q.right?'Correct!':'Not quite.'}</b> ${q.why}</div>${q.fact?`<div class="qzFact"><b>Did you know?</b> ${q.fact}</div>`:''}<button type="button" class="pri qzNext" data-rqnext="1">${RQZ.i+1>=RQZ.n?'See score':'Next'}${icon('arrow')}</button>`:''}</div></div>`)}
function rqClick(t){const d=t.dataset;
 if(d.rqgo){Object.assign(RQZ,{i:0,score:0,streak:0,top:0,pick:null,log:[],newBest:false,q:rqMake()});return true}
 if(d.rq!=null&&RQZ.q&&RQZ.pick==null){const q=RQZ.q;RQZ.pick=+d.rq;const ok=RQZ.pick===q.right;RQZ.score+=ok;RQZ.streak=ok?RQZ.streak+1:0;RQZ.top=Math.max(RQZ.top,RQZ.streak);
  RQZ.log.push({ok,t:rqLogText(q)});if(typeof feelTap==='function')feelTap(ok);return true}
 if(d.rqnext){RQZ.i++;RQZ.pick=null;if(RQZ.i<RQZ.n)RQZ.q=rqMake();else{const b=rqBest();RQZ.newBest=RQZ.score>b.best;ls.set('riftquiz',{best:Math.max(b.best,RQZ.score),plays:b.plays+1,streak:Math.max(b.streak,RQZ.top)});bdgCheck()}return true}
 return false}
function bindRiftQuiz(){const root=$('#app .rqPage');if(root)root.onclick=e=>{const t=e.target.closest('[data-rq],[data-rqgo],[data-rqnext]');if(t&&rqClick(t)){render();if(t.dataset.rqgo||t.dataset.rqnext)window.scrollTo(0,0)}}}
