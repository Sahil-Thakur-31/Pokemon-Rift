// Pokémon Rift: the type quiz (Type dictionary → Quiz). Ten quick rounds on the plain type chart:
// "What beats this?", "How effective is it?" and "Which one resists?". The best score stays on this device.
const QZ={i:-1,n:10,score:0,streak:0,top:0,q:null,pick:null,log:[]};
const qzBest=()=>{const b=ls.get('quiz',null);return b&&typeof b==='object'?b:{best:0,plays:0,streak:0}};
const qzRand=n=>Math.floor(Math.random()*n);
const qzShuffle=a=>{for(let i=a.length-1;i>0;i--){const j=qzRand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const qzX=m=>m===0?'×0':m===.25?'×¼':m===.5?'×½':'×'+m;
// A random Pokémon the filters allow that meets ok, or null. Falls back to the whole Pokédex when the filters leave none.
function qzMon(ok=()=>true,not=[]){const off=typeof tgHide==='function'?tgHide():[],base=s=>s&&!/Gmax/.test(s.n)&&ok(s)&&!not.includes(s.id);
 for(let g=0;g<300;g++){const s=dex[qzRand(dex.length)];if(base(s)&&spAllowed(s,off))return s}
 let L=dex.filter(s=>base(s)&&spAllowed(s,off));if(!L.length)L=dex.filter(base);return L.length?L[qzRand(L.length)]:null}
// One question. kind: beat | mult | resist.
function qzMake(tries=0){const q=qzMake1();return q||tries>20?q:qzMake(tries+1)}
function qzMake1(){const k=['beat','mult','resist'][qzRand(3)],T=TY.map((_,i)=>i);
 if(k==='beat'){const s=qzMon(s=>T.some(t=>eff(t,dxTypes(s))>1));if(!s)return null;const D=dxTypes(s),se=T.filter(t=>eff(t,D)>1),no=qzShuffle(T.filter(t=>eff(t,D)<=1));
  const right=se[qzRand(se.length)],opts=qzShuffle([right,...no.slice(0,3)]);return{k,s:s.id,D,opts,right:opts.indexOf(right)}}
 if(k==='mult'){const a=qzRand(TY.length),s=qzMon();if(!s)return null;const D=dxTypes(s),m=eff(a,D),pool=[0,.25,.5,1,2,4].filter(x=>x!==m);
  const opts=qzShuffle([m,...qzShuffle(pool).slice(0,3)]).sort((x,y)=>x-y);return{k,a,s:s.id,D,opts,right:opts.indexOf(m)}}
 const a=qzRand(TY.length);
 const good=qzMon(s=>eff(a,dxTypes(s))<1);if(!good)return null;const bad=[];for(let g=0;g<3;g++){const s=qzMon(s=>eff(a,dxTypes(s))>=1,[good.id,...bad.map(x=>x.id)]);if(!s)return null;bad.push(s)}
 const opts=qzShuffle([good,...bad]).map(s=>s.id);return{k:'resist',a,opts,right:opts.indexOf(good.id)}}
const qzMonCard=(id,attr='')=>{const s=SP[id];return `<span class="qzMon"${attr}>${sprite({sp:id},true)}<b>${esc(s.n)}</b><span class="chips">${dxTypes(s).map(t=>tchip(t)).join('')}</span></span>`};
const qzAsk=q=>q.k==='beat'?'What hits it super effectively?':q.k==='mult'?`How well does a ${TY[q.a]} attack hit it?`:`Which one resists ${TY[q.a]} attacks?`;
// Why the answer is right, in one line.
function qzWhy(q){const part=(a,D)=>D.map(d=>`${TY[a]} → ${TY[d]} ${qzX(eff(a,[d]))}`).join(', ');
 if(q.k==='beat'){const a=q.opts[q.right];return `${part(a,q.D)}${q.D.length>1?` = ${qzX(eff(a,q.D))}`:''}.`}
 if(q.k==='mult')return `${part(q.a,q.D)}${q.D.length>1?` = ${qzX(eff(q.a,q.D))}`:''}.`;
 const s=SP[q.opts[q.right]],D=dxTypes(s);return `${esc(s.n)}: ${part(q.a,D)}${D.length>1?` = ${qzX(eff(q.a,D))}`:''}.`}
function quizHTML(){const B0=qzBest();
 if(QZ.i<0)return `<div class="qzCard qzStart"><span class="qzBig">${icon('sparkle')}</span><h3>Type quiz</h3><p class="mute">${QZ.n} quick rounds on the type chart.</p>
  <div class="qzStats"><span><small>Best</small><b>${B0.best}/${QZ.n}</b></span><span><small>Longest streak</small><b>${B0.streak}</b></span><span><small>Played</small><b>${B0.plays}</b></span></div>
  <button type="button" class="pri qzGo" data-qzgo="1">${icon('play')}Start</button></div>`;
 if(QZ.i>=QZ.n){const p=Math.round(QZ.score/QZ.n*100),w=QZ.score===QZ.n?'Perfect!':p>=80?'Type expert':p>=50?'Getting there':'Keep practising';
  return `<div class="qzCard qzEnd"><span class="qzBig">${icon('trophy')}</span><h3>${w}</h3><div class="qzScore"><b>${QZ.score}</b><span>/ ${QZ.n}</span></div>
  ${QZ.newBest?`<p class="qzNew">${icon('sparkle')}New best score</p>`:`<p class="mute">Best: ${B0.best}/${QZ.n}</p>`}
  <ol class="qzLog">${QZ.log.map(l=>`<li class="${l.ok?'ok':'no'}"><span>${l.ok?'✓':'✗'}</span>${l.t}</li>`).join('')}</ol>
  <button type="button" class="pri qzGo" data-qzgo="1">${icon('play')}Play again</button></div>`}
 const q=QZ.q,done=QZ.pick!=null,cls=i=>!done?'':i===q.right?' right':i===QZ.pick?' wrong':' dim';
 const opts=q.k==='resist'?`<div class="qzMons">${q.opts.map((id,i)=>`<button type="button" class="qzOpt qzMonOpt${cls(i)}" data-qz="${i}" ${done?'disabled':''}>${qzMonCard(id)}</button>`).join('')}</div>`
  :q.k==='beat'?`<div class="qzTypes">${q.opts.map((t,i)=>`<button type="button" class="qzOpt tgT${cls(i)}" data-qz="${i}" style="--type:${TC[t]}" ${done?'disabled':''}>${TY[t]}</button>`).join('')}</div>`
  :`<div class="qzMults">${q.opts.map((m,i)=>`<button type="button" class="qzOpt qzMult${cls(i)}" data-qz="${i}" ${done?'disabled':''}>${qzX(m)}</button>`).join('')}</div>`;
 return `<div class="qzCard"><div class="qzTop"><span class="qzN">${QZ.i+1}<small>/${QZ.n}</small></span><span class="qzBar"><i style="width:${QZ.i/QZ.n*100}%"></i></span><span class="qzPts">${icon('trophy')}${QZ.score}${QZ.streak>1?`<em>🔥${QZ.streak}</em>`:''}</span></div>
 ${q.k==='resist'?`<div class="qzFoe"><span class="chip type" style="--type:${TC[q.a]}">${TY[q.a]}</span><span class="mute">attack</span></div>`:`<div class="qzFoe">${qzMonCard(q.s)}${q.k==='mult'?`<span class="qzVs">vs</span><span class="chip type qzAtk" style="--type:${TC[q.a]}">${TY[q.a]}</span>`:''}</div>`}
 <h3 class="qzAsk">${qzAsk(q)}</h3>${opts}
 ${done?`<div class="qzWhy ${QZ.pick===q.right?'ok':'no'}"><b>${QZ.pick===q.right?'Correct!':'Not quite.'}</b> ${qzWhy(q)}</div><button type="button" class="pri qzNext" data-qznext="1">${QZ.i+1>=QZ.n?'See score':'Next'}${icon('arrow')}</button>`:'<p class="qzNote mute">Type chart only: abilities and items aside.</p>'}</div>`}
function quizClick(t){const d=t.dataset;
 if(d.qzgo){Object.assign(QZ,{i:0,score:0,streak:0,top:0,pick:null,log:[],newBest:false,q:qzMake()});return true}
 if(d.qz!=null&&QZ.q&&QZ.pick==null){const q=QZ.q;QZ.pick=+d.qz;const ok=QZ.pick===q.right;QZ.score+=ok;QZ.streak=ok?QZ.streak+1:0;QZ.top=Math.max(QZ.top,QZ.streak);
  QZ.log.push({ok,t:q.k==='resist'?`${TY[q.a]} vs ${esc(SP[q.opts[q.right]].n)}`:q.k==='beat'?`${TY[q.opts[q.right]]} vs ${esc(SP[q.s].n)}`:`${TY[q.a]} vs ${esc(SP[q.s].n)}: ${qzX(q.opts[q.right])}`});
  if(typeof feelTap==='function')feelTap(ok);return true}
 if(d.qznext){QZ.i++;QZ.pick=null;if(QZ.i<QZ.n)QZ.q=qzMake();else{const b=qzBest();QZ.newBest=QZ.score>b.best;ls.set('quiz',{best:Math.max(b.best,QZ.score),plays:b.plays+1,streak:Math.max(b.streak,QZ.top)});bdgCheck()}return true}
 return false}
