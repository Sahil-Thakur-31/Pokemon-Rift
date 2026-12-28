// Pokémon Rift: the momentum graph (results screen and saved battles).
// One line: how far ahead you were after each turn, counted in Pokémon (1 = one full Pokémon of HP).
// Above the middle you lead, below it the rival does. The coach's key moments sit on the line at their turn.
// A forfeit zeroes the leaver's team: the graph uses the health they had when they left (ffHp).
const momHP=(S,s)=>S.sides[s].team.reduce((a,m)=>a+(m.ffHp!=null?m.ffHp:m.fainted?0:Math.max(0,m.hp)/m.maxhp),0);
const momAlive=(S,s)=>S.sides[s].team.filter(m=>m.ffHp!=null?m.ffHp>0:!m.fainted).length;
const momR=v=>Math.round(v*100)/100;
// Points after each turn: [advantage, your Pokémon standing, theirs]. Index 0 is the start.
// A battle taken over from a replay starts mid-way: its points count from that turn (pts.off turns before the first point).
function momentumSeries(S,me){const op=1-me,h=(typeof COACH!=='undefined'&&COACH.get(S))||[],pts=[];
 const at=x=>[momR(momHP(x,me)-momHP(x,op)),momAlive(x,me),momAlive(x,op)];
 const first=h.find(r=>r.pre.phase==='choose'),t0=first?first.pre.turn:1,base=t0>1?t0-1:0;
 pts[0]=first?at(first.pre):[S.sides[me].team.length-S.sides[op].team.length,S.sides[me].team.length,S.sides[op].team.length];
 for(const r of h){const p=r.pre;if(p.phase!=='choose'||p.turn-1-base<1)continue;pts[p.turn-1-base]=at(p)}
 const T=Math.max(1,S.turn-1-base);pts[T]=at(S);
 for(let k=1;k<=T;k++)if(!pts[k])pts[k]=pts[k-1];
 const out=pts.slice(0,T+1);if(base)out.off=base;return out}
const momMarks=items=>(items||[]).filter(x=>x&&(x.turn||x.t)).map(x=>({t:+(x.turn||x.t),k:String(x.kind||x.k||''),h:String(x.head||x.h||'')}));
const MOM_KIND={fix:['!','Key moment'],good:['✓','Great play'],luck:['?','Bad luck']};
const momLead=(v,opp='Rival')=>Math.abs(v)<.05?'Even':(v>0?'You':opp)+' ahead by '+Math.abs(v).toFixed(1);
// The card. pts from momentumSeries (or a saved battle); marks: [{t,k,h}]; opp: the rival's name.
function momentumHTML(pts,marks=[],opp='Rival'){if(!Array.isArray(pts)||pts.length<2)return '';
 const off=pts.off|0,T=pts.length-1,M=Math.max(1,Math.ceil(Math.max(...pts.map(p=>Math.abs(p[0]))))),W=600,H=160,mid=H/2,pad=10;
 const X=k=>k/T*W,Y=v=>mid-v/M*(mid-pad),f=n=>n.toFixed(1);
 const line=pts.map((p,k)=>`${k?'L':'M'}${f(X(k))} ${f(Y(p[0]))}`).join(''),area=line+`L${W} ${mid}L0 ${mid}Z`;
 // The biggest swing and how long each side led.
 let sw=null;for(let k=1;k<=T;k++){const d=pts[k][0]-pts[k-1][0];if(!sw||Math.abs(d)>Math.abs(sw.d))sw={k:k+off,d}}
 const led=pts.slice(1).filter(p=>p[0]>.05).length;
 const note=sw&&Math.abs(sw.d)>=.3?`Biggest swing: turn ${sw.k}, ${sw.d>0?'your way':esc(opp)+'’s way'}`:'';
 const kos=k=>{if(!k)return '';const a=pts[k-1][1]-pts[k][1],b=pts[k-1][2]-pts[k][2],o=[];if(b>0)o.push(`${b} of ${esc(opp)}’s fainted`);if(a>0)o.push(`${a} of yours fainted`);return o.join(' · ')};
 const byT=new Map();for(const m of marks){const k=m.t-off;if(k>=1&&k<=T&&!byT.has(k))byT.set(k,m)}
 const dots=[...byT.entries()].map(([k,m])=>{const[g]=MOM_KIND[m.k]||['•'];return `<span class="momDot k-${esc(m.k)}" style="left:${X(k)/W*100}%;top:${Y(pts[k][0])/H*100}%" aria-hidden="true">${g}</span>`}).join('');
 const data=pts.map((p,k)=>({t:k+off,s:!k,v:p[0],ko:kos(k),m:byT.get(k)?{k:(MOM_KIND[byT.get(k).k]||['','Note'])[1],h:byT.get(k).h}:null}));
 const row=d=>`<tr><th scope="row">${d.s?(off?'Turn '+(off+1)+' start':'Start'):'Turn '+d.t}</th><td>${esc(momLead(d.v,opp))}</td><td>${d.ko||'–'}</td><td>${d.m?esc(d.m.h):''}</td></tr>`;
 return `<div class="card momCard" id="momCard"><div class="momHead"><h3>${icon('arrow')}Momentum</h3>${note?`<small>${note}</small>`:''}<small class="momLed">You led ${led} of ${T} turn${T===1?'':'s'}</small></div>
 <div class="momPlot" data-mom='${esc(JSON.stringify(data))}' data-opp="${esc(opp)}" role="img" aria-label="Momentum: you led ${led} of ${T} turns.${note?' '+note+'.':''}">
  <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
   <defs><clipPath id="momUp"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath><clipPath id="momDn"><rect x="0" y="${mid}" width="${W}" height="${mid}"/></clipPath></defs>
   <line class="momGrid" x1="0" x2="${W}" y1="${pad}" y2="${pad}"/><line class="momGrid" x1="0" x2="${W}" y1="${H-pad}" y2="${H-pad}"/>
   <path class="momArea you" d="${area}" clip-path="url(#momUp)"/><path class="momArea foe" d="${area}" clip-path="url(#momDn)"/>
   <line class="momZero" x1="0" x2="${W}" y1="${mid}" y2="${mid}"/>
   <path class="momLine you" d="${line}" clip-path="url(#momUp)"/><path class="momLine foe" d="${line}" clip-path="url(#momDn)"/>
  </svg>
  <span class="momLab top">You +${M}</span><span class="momLab even">Even</span><span class="momLab bot">${esc(opp)} +${M}</span>
  ${dots}<span class="momX" hidden></span><span class="momPin" hidden></span><div class="momTip" hidden></div>
 </div>
 <div class="momAxis"><span>${off?'Turn '+(off+1):'Start'}</span>${T>3?`<span>Turn ${Math.round(T/2)+off}</span>`:''}<span>Turn ${T+off}</span></div>
 <div class="srOnly"><table><caption>Momentum, turn by turn</caption><thead><tr><th>Turn</th><th>Lead</th><th>Knockouts</th><th>Coach</th></tr></thead><tbody>${data.map(row).join('')}</tbody></table></div></div>`}
// Crosshair and tooltip: the nearest turn to the pointer (or finger).
function bindMomentum(root=document){root.querySelectorAll('.momPlot').forEach(el=>{if(el.dataset.bound)return;el.dataset.bound=1;let data=[];try{data=JSON.parse(el.dataset.mom)}catch{return}
 const T=data.length-1,svg=el.querySelector('svg'),x=el.querySelector('.momX'),pin=el.querySelector('.momPin'),tip=el.querySelector('.momTip');
 const show=e=>{const r=svg.getBoundingClientRect();if(!r.width)return;const k=Math.max(0,Math.min(T,Math.round((e.clientX-r.left)/r.width*T))),d=data[k],
  M=+(el.querySelector('.momLab.top').textContent.replace(/\D/g,''))||1,px=k/T*r.width,py=(.5-d.v/M*(.5-10/160))*r.height;
  x.hidden=pin.hidden=tip.hidden=false;x.style.left=px+'px';pin.style.left=px+'px';pin.style.top=py+'px';pin.className='momPin '+(d.v>.05?'you':d.v<-.05?'foe':'');
  tip.innerHTML=`<b>${d.s?'Start':'After turn '+d.t}</b><span>${esc(momLead(d.v,el.dataset.opp||'Rival'))}</span>${d.ko?`<small>${d.ko}</small>`:''}${d.m?`<small class="momTipM">${esc(d.m.k)}: ${esc(d.m.h)}</small>`:''}`;
  const w=tip.offsetWidth;tip.style.left=Math.max(0,Math.min(r.width-w,px-w/2))+'px';tip.style.top=(py>r.height/2?Math.max(0,py-tip.offsetHeight-12):py+12)+'px'};
 const hide=()=>{x.hidden=pin.hidden=tip.hidden=true};
 el.onpointermove=show;el.onpointerdown=show;el.onpointerleave=e=>{if(e.pointerType==='mouse')hide()}})}
