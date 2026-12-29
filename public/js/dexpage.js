// ---------- Pokédex page ----------
// Every Pokémon and form in the game: search, a filter panel with fine control (types in or out, damage taken, generations,
// forms, evolution stage, gender, ranges for every stat and size, abilities and learnable moves), any sort order, cards or a
// list, and a full page of details for each one. DX keeps the choices while you move around the app.
const DX_F0=()=>({types:[],xtypes:[],tmode:'all',tcount:0,defT:-1,defC:'weak',gens:[],hide:[],evo:'',gender:'',rng:{},ab:'',abHid:false,moves:[]});
const DX={q:'',f:DX_F0(),sort:'num',rev:false,view:'',sel:null,open:false,shiny:false,sheet:false,limit:90,mq:'',mc:'',ms:'lv',otab:'about',abq:'',mvq:''};
const DX_SORTS=[['num','Number'],['name','Name'],['bst','Total'],['s0','HP'],['s1','Attack'],['s2','Defense'],['s3','Sp. Atk'],['s4','Sp. Def'],['s5','Speed'],['w','Weight'],['h','Height']];
const DX_EVO=[['single','Doesn’t evolve'],['first','First stage'],['middle','Middle stage'],['final','Final stage']];
const DX_GENDER=[['both','Male and female'],['male','Male only'],['female','Female only'],['none','Genderless']];
const DX_DEF=[['weak','Weak to'],['res','Resists'],['imm','Immune to'],['neu','Normal from']];
const DX_RANGES=[['bst','Total'],['s0','HP'],['s1','Attack'],['s2','Defense'],['s3','Sp. Atk'],['s4','Sp. Def'],['s5','Speed'],['w','Weight'],['h','Height']];
const DX_REGION=['','Kanto','Johto','Hoenn','Sinnoh','Unova','Kalos','Alola','Galar','Paldea'];
const dxNorm=v=>String(v).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
const dxTotal=s=>s.bs.reduce((a,b)=>a+b,0);
const dxHeight=s=>DEX_EXTRA_OK()?+(DEX_EXTRA.h[s.pid]||0):0;
const dxBase=s=>DEX_EXTRA_OK()&&DEX_EXTRA.names[s.dex]||s.n;
// Most forms are named with a dash (Rotom-Wash), a few with a space (Koraidon Limited Build).
const dxForm=s=>{const b=dxBase(s);return s.alt&&s.n.startsWith(b)&&'- '.includes(s.n[b.length]||'x')?s.n.slice(b.length+1).replace(/-/g,' '):''};
const dxNo=s=>'#'+String(s.dex).padStart(4,'0');
const dxTypes=s=>s.ty.filter(t=>t>=0);
// Whether this very form evolves is what Eviolite goes by, too: Galarian Corsola does, Corsola doesn't.
const dxStage=s=>{if(!DEX_EXTRA_OK())return '';const from=!!DEX_EXTRA.from[s.dex],next=canEvolve({sp:s.id});return from?(next?'middle':'final'):(next?'first':'single')};
const dxGender=s=>s.gr<0?'none':s.gr===0?'male':s.gr>=8?'female':'both';
const dxVal=(s,k)=>k==='name'?(dxBase(s)+' '+dxForm(s)).toLowerCase():k==='bst'?dxTotal(s):k[0]==='s'?s.bs[+k[1]]:k==='w'?s.w:k==='h'?dxHeight(s):s.dex;
const dxShow=(s,k)=>k==='bst'?dxTotal(s):k[0]==='s'&&k.length===2?s.bs[+k[1]]:k==='w'?(s.w/10).toFixed(1)+' kg':k==='h'?dxHeight(s).toFixed(1)+' m':'';
const dxLabel=k=>(DX_SORTS.find(x=>x[0]===k)||[,k])[1];
// Which way each sort runs first: numbers and names from the start, stats and sizes from the top.
const dxDirs=k=>k==='num'?['Lowest number first','Highest number first']:k==='name'?['A to Z','Z to A']:['Highest first','Lowest first'];
const dxLearnMap=new Map();const dxLearn=s=>{let l=dxLearnMap.get(s.id);if(!l){l=new Set(s.learn);dxLearnMap.set(s.id,l)}return l};
// Range filters: bounds from the data. Weight and height spread their sliders on a curve so small Pokémon get fine steps too.
let DX_BOUNDS=null;
const dxBounds=k=>{if(!DX_BOUNDS){DX_BOUNDS={};for(const[r] of DX_RANGES){const v=dex.map(s=>dxVal(s,r));DX_BOUNDS[r]=[Math.min(...v),Math.max(...v)]}}return DX_BOUNDS[k]};
const dxCurve=k=>k==='w'||k==='h';
const dxToPos=(k,v)=>{const[a,b]=dxBounds(k),r=clamp((v-a)/(b-a||1),0,1);return Math.round((dxCurve(k)?Math.sqrt(r):r)*1000)};
const dxFromPos=(k,p)=>{const[a,b]=dxBounds(k),r=p/1000,v=a+(b-a)*(dxCurve(k)?r*r:r);return k==='h'?Math.round(v*10)/10:Math.round(v)};
const dxUnit=(k,v)=>k==='w'?+(v/10).toFixed(1):v;   // what the number boxes show: kg for weight
const dxFmt=(k,v)=>k==='w'?(v/10).toFixed(1)+' kg':k==='h'?(+v).toFixed(1)+' m':String(v);

function dxMatch(s,q,num){const f=DX.f,ty=dxTypes(s);
 if(q&&!(num!=null?s.dex===num:dxNorm(s.n).includes(q)))return false;
 if(f.types.length&&!(f.tmode==='any'?f.types.some(t=>ty.includes(t)):f.types.every(t=>ty.includes(t))))return false;
 if(f.xtypes.some(t=>ty.includes(t)))return false;
 if(f.tcount&&ty.length!==f.tcount)return false;
 if(f.defT>=0){const m=eff(f.defT,ty);if(f.defC==='weak'?m<2:f.defC==='res'?!(m>0&&m<1):f.defC==='imm'?m!==0:m!==1)return false}
 if(f.gens.length&&!f.gens.includes(s.gen))return false;
 if(f.hide.length&&!spAllowed(s,f.hide))return false;
 if(f.evo&&dxStage(s)!==f.evo)return false;
 if(f.gender&&dxGender(s)!==f.gender)return false;
 for(const k in f.rng){const v=dxVal(s,k),[lo,hi]=f.rng[k];if(v<lo||v>hi)return false}
 if(f.ab&&!(f.abHid?'pk_'+s.hidden===f.ab:s.abs.includes(f.ab)))return false;
 if(f.moves.length){const L=dxLearn(s);if(!f.moves.every(m=>L.has(m)))return false}
 return true}
// The list in the chosen order. Numbers find that Pokédex number; words find names and form names ("mega", "alola").
function dxList(){const q=dxNorm(DX.q),num=/^\d+$/.test(q)?+q:null,l=dex.filter(s=>dxMatch(s,q,num)),k=DX.sort;
 if(k!=='num'){const up=k==='name';l.sort((a,b)=>{const x=dxVal(a,k),y=dxVal(b,k);return(x<y?-1:x>y?1:0)*(up?1:-1)||a.dex-b.dex||a.pid-b.pid})}
 return DX.rev?l.reverse():l}
// One removable chip per active filter, shown under the search.
function dxChipList(){const f=DX.f,c=[];const add=(k,label,cls='',style='')=>c.push({k,label,cls,style});
 f.types.forEach(t=>add('t:'+t,esc(TY[t]),'ty',`--type:${TC[t]}`));
 f.xtypes.forEach(t=>add('x:'+t,'Not '+esc(TY[t]),'neg'));
 if(f.types.length>1&&f.tmode==='any')add('tmode','Any of these types');
 if(f.tcount)add('tcount',f.tcount===1?'Single type':'Dual type');
 if(f.defT>=0)add('def',`${DX_DEF.find(x=>x[0]===f.defC)[1]} ${esc(TY[f.defT])}`,'ty',`--type:${TC[f.defT]}`);
 if(f.gens.length)add('gens',(f.gens.length>1?'Gens ':'Gen ')+f.gens.slice().sort((a,b)=>a-b).join(', '));
 f.hide.forEach(k=>add('h:'+k,'No '+groupName(k)));
 if(f.evo)add('evo',DX_EVO.find(x=>x[0]===f.evo)[1]);
 if(f.gender)add('gender',DX_GENDER.find(x=>x[0]===f.gender)[1]);
 for(const[k,label] of DX_RANGES)if(f.rng[k]){const[a,b]=dxBounds(k),[lo,hi]=f.rng[k];add('r:'+k,`${label} ${lo===a?'≤ '+dxFmt(k,hi):hi===b?'≥ '+dxFmt(k,lo):dxFmt(k,lo)+'–'+dxFmt(k,hi)}`)}
 if(f.ab)add('ab',`Ability: ${esc(AB[f.ab]?.[0]||f.ab)}${f.abHid?' (hidden)':''}`);
 f.moves.forEach(id=>add('m:'+id,'Learns '+esc(MV[id]?.n||'?')));
 return c}
const dxFilterCount=()=>dxChipList().length;
function dxActiveHTML(){const c=dxChipList(),sorted=DX.sort!=='num'||DX.rev;
 return (sorted?`<button type="button" class="dxAct sort" data-dxrm="sort">${icon('sort')}${esc(dxLabel(DX.sort))} · ${dxDirs(DX.sort)[+DX.rev]}<span aria-hidden="true">×</span></button>`:'')+
  c.map(x=>`<button type="button" class="dxAct ${x.cls}"${x.style?` style="${x.style}"`:''} data-dxrm="${x.k}" aria-label="Remove filter: ${x.label.replace(/<[^>]+>/g,'')}">${x.label}<span aria-hidden="true">×</span></button>`).join('')+
  (c.length+sorted>1?'<button type="button" class="dxActClear" data-dxrm="all">Clear all</button>':'')}
const dxImg=(s,size=56)=>`<img src="${artSrc({sp:s.id},false,true)}" alt="" loading="lazy" decoding="async" width="${size}" height="${size}">`;
const dxRow=s=>{const f=dxForm(s),v=dxShow(s,DX.sort);
 return `<button type="button" class="dxRow${s.id===DX.sel?' on':''}" data-dx="${s.id}" style="--type:${TC[s.ty[0]]}">${dxImg(s,96)}<span class="dxRowMain"><small>${dxNo(s)}</small><b>${esc(dxBase(s))}</b>${f?`<em>${esc(f)}</em>`:''}</span>
 <span class="dxRowTy">${dxTypes(s).map(t=>`<i style="--type:${TC[t]}">${TY[t]}</i>`).join('')}</span>${v!==''?`<span class="dxRowVal" title="${esc(dxLabel(DX.sort))}">${v}</span>`:''}</button>`};
const dxCountText=n=>n===dex.length?`${n.toLocaleString('en')} Pokémon`:n?`${n.toLocaleString('en')} of ${dex.length.toLocaleString('en')}`:'No matches';
function dxListHTML(l){return l.length?l.slice(0,DX.limit).map(dxRow).join('')+(l.length>DX.limit?`<button type="button" class="dxMore" id="dxMore">Show more <small>${(l.length-DX.limit).toLocaleString('en')} left</small></button>`:'')
 :`<div class="dxNone">${icon('search')}<b>No Pokémon match</b><small>Try another name or number, or loosen the filters.</small><button type="button" data-dxrm="everything">Clear search and filters</button></div>`}
const dxViewNow=()=>DX.view||(dxNarrow()?'grid':'list');
function dxFiltBtn(){const n=dxFilterCount();return `${icon('filter')}<span>Filters</span>${n?`<b>${n}</b>`:''}`}

// ---------- the filter panel ----------
let DX_ABS=null,DX_MOVES=null;
const dxAbList=()=>DX_ABS||(DX_ABS=(()=>{const n=new Map();for(const s of dex)for(const k of new Set(s.abs))n.set(k,(n.get(k)||0)+1);return[...n].filter(([k])=>AB[k]).map(([k,c])=>({k,c,name:AB[k][0],key:dxNorm(AB[k][0])})).sort((a,b)=>a.name.localeCompare(b.name))})());
const dxMoveList=()=>DX_MOVES||(DX_MOVES=(()=>{const n=new Map();for(const s of dex)for(const id of dxLearn(s))n.set(id,(n.get(id)||0)+1);return[...n].filter(([id])=>MV[id]).map(([id,c])=>({id,c,m:MV[id],key:dxNorm(MV[id].n)})).sort((a,b)=>a.m.n.localeCompare(b.m.n))})());
function dxAbSug(){const q=dxNorm(DX.abq);if(!q)return '';const l=dxAbList().filter(a=>a.key.includes(q)).sort((a,b)=>b.key.startsWith(q)-a.key.startsWith(q)).slice(0,8);
 return l.length?l.map(a=>`<button type="button" data-fab="${a.k}"><b>${esc(a.name)}</b><small>${a.c} Pokémon</small></button>`).join(''):'<p class="dxSugNone">No ability by that name.</p>'}
function dxMvSug(){const q=dxNorm(DX.mvq);if(!q)return '';const have=new Set(DX.f.moves),l=dxMoveList().filter(a=>!have.has(a.id)&&a.key.includes(q)).sort((a,b)=>b.key.startsWith(q)-a.key.startsWith(q)).slice(0,8);
 return l.length?l.map(a=>`<button type="button" data-fmv="${a.id}" style="--type:${TC[a.m.t]}"><b>${esc(a.m.n)}</b>${tchip(a.m.t)}<small>${a.c} Pokémon</small></button>`).join(''):'<p class="dxSugNone">No move by that name.</p>'}
function dxRangeRow([k,label]){const[a,b]=dxBounds(k),r=DX.f.rng[k],[lo,hi]=r||[a,b],step=k==='w'||k==='h'?0.1:1,u=k==='w'?'kg':k==='h'?'m':'';
 return `<div class="dxRange${r?' on':''}" data-rk="${k}"><div class="dxRangeTop"><b>${label}</b><span class="dxRangeIn"><input type="number" inputmode="decimal" data-rin="0" value="${dxUnit(k,lo)}" min="${dxUnit(k,a)}" max="${dxUnit(k,b)}" step="${step}" aria-label="${label}: lowest"><i>to</i><input type="number" inputmode="decimal" data-rin="1" value="${dxUnit(k,hi)}" min="${dxUnit(k,a)}" max="${dxUnit(k,b)}" step="${step}" aria-label="${label}: highest">${u?`<small>${u}</small>`:''}</span><button type="button" class="dxRangeX" data-rr="${k}" aria-label="Reset ${label}">${icon('undo')}</button></div>
 <div class="dxSlider"><i style="left:${dxToPos(k,lo)/10}%;right:${100-dxToPos(k,hi)/10}%"></i><input type="range" min="0" max="1000" value="${dxToPos(k,lo)}" data-rs="0" aria-label="${label}: lowest"><input type="range" min="0" max="1000" value="${dxToPos(k,hi)}" data-rs="1" aria-label="${label}: highest"></div></div>`}
function dxSheetHTML(){const f=DX.f;
 const chips=(attr,list,on)=>list.map(([k,n])=>`<button type="button" ${attr}="${k}" class="${on(k)?'on':''}" aria-pressed="${on(k)}">${n}</button>`).join('');
 const seg=(attr,list,on)=>`<div class="dxSeg">${chips(attr,list,on)}</div>`;
 const sec=(id,ic,title,hint,body,active)=>`<section class="dxSec${active?' on':''}" id="dxSec-${id}"><div class="dxSecHead"><span class="dxSecIco">${icon(ic)}</span><div><h4>${title}</h4>${hint?`<small>${hint}</small>`:''}</div>${active?`<button type="button" class="dxSecClear" data-fclear="${id}">Clear</button>`:''}</div>${body}</section>`;
 const st=k=>DX_RANGES.slice(...(k==='stats'?[0,7]:[7])).some(([r])=>f.rng[r]);
 return sec('sort','sort','Sort by','',`<div class="dxChips">${chips('data-fs',DX_SORTS,k=>DX.sort===k)}</div>${seg('data-fr',dxDirs(DX.sort).map((n,i)=>[i,n]),k=>+DX.rev===+k)}`,DX.sort!=='num'||DX.rev)
 +sec('type','sparkle','Type','Tap once to include a type, again to leave it out',`<div class="dxChips types">${TY.map((t,i)=>{const s=f.types.includes(i)?'in':f.xtypes.includes(i)?'out':'';return `<button type="button" class="dxType ${s}" data-ft="${i}" data-info="y:${i}" style="--type:${TC[i]}" aria-label="${t}${s==='in'?': included':s==='out'?': left out':''}">${s==='out'?'<span class="dxNo">✕</span>':''}${t}</button>`}).join('')}</div>
  <div class="dxSub"><span>Included types</span>${seg('data-ftm',[['all','Has all of them'],['any','Has any of them']],k=>f.tmode===k)}</div>
  <div class="dxSub"><span>Number of types</span>${seg('data-ftc',[[0,'Any'],[1,'One type'],[2,'Two types']],k=>f.tcount===+k)}</div>`,f.types.length||f.xtypes.length||f.tcount||f.tmode!=='all')
 +sec('def','shield','Damage taken','How hard one type hits them',`${seg('data-fdc',DX_DEF,k=>f.defC===k)}<div class="dxChips types small">${TY.map((t,i)=>`<button type="button" class="dxType ${f.defT===i?'in':''}" data-fdt="${i}" style="--type:${TC[i]}" aria-pressed="${f.defT===i}">${t}</button>`).join('')}</div>`,f.defT>=0)
 +sec('gen','dice','Generation','Pick as many as you like',`<div class="dxChips gens">${[1,2,3,4,5,6,7,8,9].map(g=>`<button type="button" data-fg="${g}" class="${f.gens.includes(g)?'on':''}" aria-pressed="${f.gens.includes(g)}"><b>${g}</b><small>${DX_REGION[g]}</small></button>`).join('')}</div>`,f.gens.length)
 +sec('form','ball','Groups and forms','Switch off any you want to hide',`${groupSwitches(f.hide,'data-fh',true)}<div class="allowFoot"><span class="sm"><b>${groupLeft(f.hide).toLocaleString('en')}</b> shown</span><span class="row"><button type="button" data-fhall="1" ${f.hide.length?'':'disabled'}>All</button><button type="button" data-fhall="0">None</button></span></div>`,f.hide.length)
 +sec('evo','arrow','Evolution stage','',`<div class="dxChips">${chips('data-fe',DX_EVO,k=>f.evo===k)}</div>`,f.evo)
 +sec('gender','friends','Gender','',`<div class="dxChips">${chips('data-fgd',DX_GENDER,k=>f.gender===k)}</div>`,f.gender)
 +sec('stats','swords','Base stats','Drag the handles or type exact numbers',DX_RANGES.slice(0,7).map(dxRangeRow).join(''),st('stats'))
 +sec('size','search','Size','',DX_RANGES.slice(7).map(dxRangeRow).join(''),st('size'))
 +sec('ab','sparkle','Ability','',`${f.ab?`<div class="dxPicked"><button type="button" class="dxAct" data-fabx>${esc(AB[f.ab]?.[0]||f.ab)}<span aria-hidden="true">×</span></button><label class="dxCheck"><input type="checkbox" id="dxAbHid"${f.abHid?' checked':''}>Only as a hidden ability</label></div>`:''}
  <label class="dxQ">${icon('search')}<input type="search" id="dxabq" value="${esc(DX.abq)}" placeholder="Search abilities" autocomplete="off" aria-label="Search abilities"></label><div class="dxSuggest" id="dxAbSug">${dxAbSug()}</div>`,f.ab)
 +sec('mv','bag','Moves it can learn','Up to 4: Pokémon must learn all of them',`${f.moves.length?`<div class="dxPicked">${f.moves.map(id=>`<button type="button" class="dxAct ty" style="--type:${TC[MV[id].t]}" data-fmvx="${id}">${esc(MV[id].n)}<span aria-hidden="true">×</span></button>`).join('')}</div>`:''}
  ${f.moves.length<4?`<label class="dxQ">${icon('search')}<input type="search" id="dxmvq" value="${esc(DX.mvq)}" placeholder="Search moves" autocomplete="off" aria-label="Search moves"></label><div class="dxSuggest" id="dxMvSug">${dxMvSug()}</div>`:''}`,f.moves.length)}
function dxSheetWrap(){return `<div class="dxSheetWrap" id="dxSheetWrap"${DX.sheet?'':' hidden'}><div class="dxSheetBg" data-dxsheetclose></div>
 <aside class="dxSheet" role="dialog" aria-modal="true" aria-labelledby="dxSheetTitle"><header class="dxSheetHead"><h3 id="dxSheetTitle">${icon('filter')}Filters and sort</h3><button type="button" class="dxSheetX" data-dxsheetclose aria-label="Close">${icon('close')}</button></header>
 <div class="dxSheetBody" id="dxSheetBody">${dxSheetHTML()}</div>
 <footer class="dxSheetFoot"><button type="button" class="dxResetAll" data-dxrm="all">Reset all</button><button type="button" class="pri dxShowBtn" data-dxsheetclose>Show <b id="dxSheetCount">${dxList().length.toLocaleString('en')}</b> Pokémon</button></footer></aside></div>`}

function dexV(){const l=dxList();if(DX.sel==null||!SP[DX.sel])DX.sel=(l[0]||dex[0]).id;const v=dxViewNow(),species=new Set(dex.map(s=>s.dex)).size;
 return `<div class="dexPage${DX.open?' open':''}" id="dexPage">
 <aside class="dxSide">
  <div class="dxHead"><div><span class="dxKicker">National Pokédex</span><h2>Pokédex</h2></div><button type="button" class="dxRandom" id="dxRandom" title="Open a random Pokémon from this list">${icon('dice')}<span>Surprise me</span></button></div>
  <p class="dxSum"><span><b>${species.toLocaleString('en')}</b> species</span><span><b>${dex.length.toLocaleString('en')}</b> with forms</span><span><b>9</b> regions</span></p>
  <div class="dxSearch"><label class="dxQ">${icon('search')}<input type="search" id="dxq" value="${esc(DX.q)}" placeholder="Name or number" autocomplete="off" aria-label="Search the Pokédex"></label></div>
  <div class="dxBar"><button type="button" id="dxFilt" class="dxFiltBtn${dxFilterCount()?' on':''}" aria-haspopup="dialog">${dxFiltBtn()}</button>
   <button type="button" id="dxSortBtn" class="dxSortBtn" aria-haspopup="dialog" title="Sort">${icon('sort')}<span id="dxSortLbl">${esc(dxLabel(DX.sort))}</span></button>
   <div class="dxView" role="group" aria-label="Layout"><button type="button" data-dxview="grid" aria-pressed="${v==='grid'}" title="Cards">${icon('grid')}</button><button type="button" data-dxview="list" aria-pressed="${v==='list'}" title="List">${icon('list')}</button></div></div>
  <div class="dxMeta"><span class="dxCount" id="dxCount" aria-live="polite">${dxCountText(l.length)}</span><div class="dxActive" id="dxActive">${dxActiveHTML()}</div></div>
  <div class="dxList ${v}" id="dxList">${dxListHTML(l)}</div>
 </aside>
 <section class="dxMain" id="dxMain">${dxDetail(SP[DX.sel],l)}</section>${dxSheetWrap()}</div>`}

// ---------- one Pokémon ----------
const DX_STAT=['HP','Attack','Defense','Sp. Atk','Sp. Def','Speed'];
// Level 100 range: lowest is 0 IVs, 0 EVs and a lowering nature; highest is 31 IVs, 252 EVs and a raising nature.
function dxRange(s,i){const b=s.bs[i],f=(iv,ev)=>Math.floor((2*b+iv+Math.floor(ev/4))*100/100);
 if(i===0)return s.pid===292?[1,1]:[f(0,0)+110,f(31,252)+110];return[Math.floor((f(0,0)+5)*.9),Math.floor((f(31,252)+5)*1.1)]}
const dxStatCol=v=>v>=130?'#89a6ff':v>=100?'#75e8bf':v>=70?'#c5e86b':v>=45?'#ffbc54':'#ff715e';
// The stat shape: six axes, HP at the top, going round clockwise.
function dxRadar(s,col){const order=[0,1,2,5,4,3],R=62,cx=100,cy=100,pt=(i,r)=>{const a=-Math.PI/2+i*Math.PI/3;return[+(cx+r*Math.cos(a)).toFixed(1),+(cy+r*Math.sin(a)).toFixed(1)]};
 const ring=f=>order.map((_,i)=>pt(i,R*f).join(',')).join(' '),short=['HP','Atk','Def','SpA','SpD','Spe'];
 return `<svg class="dxRadar" viewBox="0 0 200 200" role="img" aria-label="Stat shape">${[.25,.5,.75,1].map(f=>`<polygon points="${ring(f)}" class="rg"/>`).join('')}
 ${order.map((_,i)=>{const[x,y]=pt(i,R);return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="ra"/>`}).join('')}
 <polygon points="${order.map((k,i)=>pt(i,R*Math.min(1,s.bs[k]/180)).join(',')).join(' ')}" class="rs" style="--c:${col}"/>
 ${order.map((k,i)=>{const[x,y]=pt(i,R+22);return `<text x="${x}" y="${y-5}" class="rl">${short[k]}</text><text x="${x}" y="${y+8}" class="rv">${s.bs[k]}</text>`}).join('')}</svg>`}
function dxEvo(s){if(!DEX_EXTRA_OK())return '';const X=DEX_EXTRA;let root=s.dex;while(X.from[root])root=X.from[root];
 const stages=[[root]];while(stages.length<4){const nx=stages[stages.length-1].flatMap(d=>X.next[d]||[]);if(!nx.length)break;stages.push(nx)}
 if(stages.length<2)return '';
 const mon=(d,i)=>{const id=dexIndex.get(d);if(id==null)return '';const m=SP[id];
  return `<button type="button" class="dxEvoMon${d===s.dex?' on':''}" data-dx="${id}" style="--type:${TC[m.ty[0]]}">${dxImg(m,96)}<span class="dxEvoTxt"><small>${dxNo(m)}</small><b>${esc(X.names[d]||m.n)}</b>${i&&X.how[d]?`<em>${esc(evoHow(X.how[d]))}</em>`:''}</span></button>`};
 return `<section class="card dxCard dxEvoCard"><h3 class="dxH">${icon('arrow')}Evolution</h3><div class="dxEvoLine">${stages.map((st,i)=>`${i?'<i class="dxEvoArrow" aria-hidden="true"></i>':''}<div class="dxEvoStage${st.length>2?' many':''}">${st.map(d=>mon(d,i)).join('')}</div>`).join('')}</div></section>`}
// Level-up moves in the order they are learned: [[level, move], …]. Level 0 means it learns the move when it evolves.
let DX_NUM=null;
const dxNum=n=>(DX_NUM||(DX_NUM=new Map(MV.map(m=>[m.num,m.id])))).get(n);
function dxLevelUp(s){const L=typeof DEX_LEVELUP!=='undefined'?DEX_LEVELUP:null,a=L&&(L.p[s.pid]||L.d[s.dex]),out=[];if(!a)return out;
 for(let i=0;i<a.length;i+=2){const id=dxNum(a[i+1]);if(id!=null&&MV[id])out.push([a[i],id])}return out}
const dxLvTag=l=>l==null?'':`<span class="dxLv${l===0?' evo':''}">${l===0?'Evolve':'Lv '+l}</span>`;
function dxMvRow(m,def,lv){return `<li class="dxMv${def.has(m.id)?' def':''}" data-info="m:${m.id}" style="--type:${TC[m.t]}"><div class="dxMvTop">${dxLvTag(lv)}<b>${esc(m.n)}</b>${def.has(m.id)?'<span class="dxTag">Default set</span>':''}${m.pr?`<span class="dxTag pr">Priority ${m.pr>0?'+':''}${m.pr}</span>`:''}</div>
  <span class="dxMvMeta">${tchip(m.t)}${catIcon(m.c)}</span><span class="dxMvNums"><span><small>Power</small><b>${m.p||'—'}</b></span><span><small>Acc.</small><b>${m.a&&m.a!==true?m.a+'%':'—'}</b></span><span><small>PP</small><b>${m.pp}</b></span></span>${m.d?`<p>${esc(m.d)}</p>`:''}</li>`}
// Every move it can learn, for the moves window: search, class and order.
function dxMoves(s){const q=dxNorm(DX.mq),def=new Set(s.mv),all=[...new Set(s.learn)].map(i=>MV[i]).filter(Boolean),lv=new Map();
 for(const[l,id]of dxLevelUp(s))if(!lv.has(id))lv.set(id,l);
 const l=all.filter(m=>(!DX.mc||(DX.mc==='L'?lv.has(m.id):m.c===DX.mc))&&(!q||dxNorm(m.n).includes(q)||dxNorm(TY[m.t]).startsWith(q))),k=DX.ms;
 const lvOf=m=>lv.has(m.id)?lv.get(m.id):999;
 l.sort((a,b)=>{const v=k==='lv'?lvOf(a)-lvOf(b):k==='power'?(b.p||0)-(a.p||0):k==='acc'?(b.a===true||!b.a?101:b.a)-(a.a===true||!a.a?101:a.a):k==='pp'?b.pp-a.pp:k==='type'?a.t-b.t:0;return v||a.n.localeCompare(b.n)});
 return {count:all.length,n:l.length,html:l.length?`<ul class="dxMvList">${l.map(m=>dxMvRow(m,def,lv.get(m.id))).join('')}</ul>`:'<p class="dxNoMoves">No moves match. Try another name, type or class.</p>'}}
// On the page: the first five moves it learns by levelling up, and a button for all of them.
function dxMovesCard(s){const lv=dxLevelUp(s),def=new Set(s.mv),total=new Set(s.learn).size,first=lv.length?lv.slice(0,5):s.mv.map(id=>[null,id]);
 return `<section class="card dxCard dxMoves"><h3 class="dxH">${icon('bag')}Moves <small>${lv.length?'The first moves it learns':'Its usual battle moves'}</small></h3>
 <ul class="dxMvList">${first.map(([l,id])=>dxMvRow(MV[id],def,l)).join('')}</ul>
 <button type="button" class="dxAllMoves" data-dxallmoves>${icon('list')}See all ${total} moves</button></section>`}
function dxMovesWindow(id){const s=SP[id];if(!s)return;DX.mq='';DX.mc='';
 modal(`<div class="dxMvModal"><div class="sectionHead sheetHead"><h2>${esc(dxBase(s))}${dxForm(s)?' · '+esc(dxForm(s)):''}: moves</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="dxMvTools"><label class="dxQ">${icon('search')}<input type="search" id="dxmq" placeholder="Move name or type" autocomplete="off" aria-label="Search moves"></label>
  <div class="dxSeg" role="group" aria-label="Which moves">${[['','All'],['L','Level-up'],['P','Physical'],['S','Special'],['X','Status']].map(([k,n])=>`<button type="button" data-dmc="${k}" class="${DX.mc===k?'on':''}" aria-pressed="${DX.mc===k}">${n}</button>`).join('')}</div>
  <div class="dxSeg" role="group" aria-label="Sort moves">${[['lv','Level'],['name','A–Z'],['type','Type'],['power','Power'],['acc','Acc.'],['pp','PP']].map(([k,n])=>`<button type="button" data-dms="${k}" class="${DX.ms===k?'on':''}" aria-pressed="${DX.ms===k}">${n}</button>`).join('')}</div></div>
 <p class="dxMvCount" id="dxMvCount" aria-live="polite"></p><div id="dxMvBody"></div></div>`,()=>{const c=$('#modalc');
  c.querySelectorAll('[data-dmc],[data-dms]').forEach(b=>b.onclick=()=>{const k=b.dataset.dmc!=null?'dmc':'dms';if(k==='dmc')DX.mc=b.dataset.dmc;else DX.ms=b.dataset.dms;
   c.querySelectorAll(`[data-${k}]`).forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});dxMovesFill(id)});
  const q=$('#dxmq');q.oninput=()=>{DX.mq=q.value;dxMovesFill(id)};dxMovesFill(id)})}
function dxMovesFill(id=DX.sel){const s=SP[id],mv=dxMoves(s),b=$('#dxMvBody');if(b)b.innerHTML=mv.html;const c=$('#dxMvCount');if(c)c.textContent=mv.n===mv.count?`${mv.count} moves`:`${mv.n} of ${mv.count} moves`}
const DX_OTABS=[['about','About'],['stats','Stats'],['types','Damage'],['abs','Abilities']];
function dxDetail(s,l=dxList()){if(!s)return '';const X=DEX_EXTRA_OK()?DEX_EXTRA:null,f=dxForm(s),ty=dxTypes(s);
 // Previous and next follow the list, skipping other forms of this Pokémon (they have their own row of buttons).
 const can=!!X?.shiny?.[s.pid],sh=DX.shiny&&can,seq=l.includes(s)?l:dex,at=seq.indexOf(s),step=d=>{for(let i=at+d;i>=0&&i<seq.length;i+=d)if(seq[i].dex!==s.dex)return seq[i];return null},prev=step(-1),next=step(1);
 const forms=dex.filter(x=>x.dex===s.dex),g=X?.g[s.dex],entry=X?.f[s.dex],h=dxHeight(s),tot=dxTotal(s),best=s.bs.indexOf(Math.max(...s.bs));
 const nav=(m,cls,arrow)=>m?`<button type="button" class="${cls}" data-dx="${m.id}" aria-label="${cls==='dxPrev'?'Previous':'Next'}: ${esc(m.n)}">${arrow==='l'?'<span aria-hidden="true">‹</span>':''}<span><small>${dxNo(m)}</small><b>${esc(dxBase(m))}${dxForm(m)?' · '+esc(dxForm(m)):''}</b></span>${arrow==='r'?'<span aria-hidden="true">›</span>':''}</button>`:'<span></span>';
 const fact=(k,v,cls='')=>`<div class="dxFact ${cls}"><small>${k}</small><b>${v}</b></div>`;
 const male=s.gr<0?null:(8-s.gr)/8*100,stage={single:'Doesn’t evolve',first:'First stage',middle:'Middle stage',final:'Final stage'}[dxStage(s)];
 const gender=male==null?fact('Gender','Genderless'):`<div class="dxFact dxGender"><small>Gender</small><b>${male?`<span class="m">♂ ${+male.toFixed(1)}%</span>`:''}${male<100?`<span class="f">♀ ${+(100-male).toFixed(1)}%</span>`:''}</b><span class="dxGBar"><i style="width:${male}%"></i></span></div>`;
 const stats=s.bs.map((v,i)=>{const[lo,hi]=dxRange(s,i);return `<div class="dxStat${i===best?' best':''}"><span>${DX_STAT[i]}</span><b>${v}</b><span class="dxTrack"><i style="width:${Math.min(100,v/200*100)}%;background:${dxStatCol(v)}"></i></span><small>${lo}–${hi}</small></div>`}).join('')+`<div class="dxStat total"><span>Total</span><b>${tot}</b><span></span><small></small></div>`;
 const mult=TY.map((_,t)=>[t,eff(t,ty)]),grp=[[4,'4× damage','muW'],[2,'2× damage','muW'],[.5,'½ damage','muR'],[.25,'¼ damage','muR'],[0,'No damage','muI']];
 const matchups=grp.map(([v,label,cls])=>{const ts=mult.filter(x=>x[1]===v).map(x=>x[0]);return ts.length?`<div class="dxMU ${cls}"><span>${label}</span><div class="chips">${ts.map(tchip).join('')}</div></div>`:''}).join('');
 const abil=s.abs.map(k=>{const a=AB[k]||[k.slice(3),''],hid=k==='pk_'+s.hidden;return `<div class="dxAb${hid?' hid':''}"><div><b>${esc(a[0])}</b>${hid?'<span class="dxTag">Hidden ability</span>':''}</div>${a[1]?`<p>${esc(a[1])}</p>`:''}</div>`}).join('');
 return `<div class="dxDetail">
 <div class="dxTopBar"><button type="button" class="dxBack${DX.ret?' ret':''}" data-dxback>${icon('back')}${DX.ret?esc(DX.ret):'All Pokémon'}</button><div class="dxNav">${nav(prev,'dxPrev','l')}${nav(next,'dxNext','r')}</div></div>
 <section class="dxHero" style="--t1:${TC[ty[0]]};--t2:${TC[ty[1]??ty[0]]}"><span class="dxWater" aria-hidden="true">${String(s.dex).padStart(4,'0')}</span>
  <div class="dxArt">${sprite({sp:s.id,shiny:sh},false)}</div>
  <div class="dxTitle"><span class="dxKick">${dxNo(s)} · Gen ${s.gen} · ${DX_REGION[s.gen]}</span><h1>${esc(dxBase(s))}</h1>${f?`<span class="dxFormName">${esc(f)}</span>`:''}${g?`<b class="dxGenus">${esc(g)}</b>`:''}<span class="chips">${ty.map(tchip).join('')}</span>
   <div class="dxActions"><button type="button" class="pri dxAddBtn" id="dxAdd">${icon('plus')}Add to team</button>${can?`<button type="button" class="dxShiny${sh?' on':''}" id="dxShiny" aria-pressed="${sh}" title="Show the shiny colours">✦ Shiny</button>`:''}<button type="button" class="dxShiny dxCalc" id="dxCalc">${icon('calc')}Calculate</button></div></div>
  ${forms.length>1?`<div class="dxForms"><span>${forms.length} forms</span><div>${forms.map(x=>`<button type="button" class="${x.id===s.id?'on':''}" data-dx="${x.id}" title="${esc(x.n)}">${dxImg(x,48)}<b>${esc(dxForm(x)||'Base')}</b></button>`).join('')}</div></div>`:''}
 </section>
 <div class="dxCols">
 <section class="card dxCard dxOver" id="dxOver" data-tab="${DX.otab}">
  <div class="dxOTabs" role="tablist" aria-label="Details">${DX_OTABS.map(([k,n])=>`<button type="button" role="tab" data-dxot="${k}" aria-selected="${DX.otab===k}">${n}</button>`).join('')}</div>
  <div class="dxOGrid">
  <div class="dxOSec dxInfo" data-sec="about" role="tabpanel"><h3 class="dxH">${icon('search')}Pokédex entry</h3>${entry?`<p class="dxEntry" style="--type:${TC[ty[0]]}">${esc(entry)}</p>`:''}
   <div class="dxFacts">${g?fact('Category',esc(g.replace(/ Pokémon$/,''))):''}${h?fact('Height',h.toFixed(1)+' m'):''}${fact('Weight',(s.w/10).toFixed(1)+' kg')}${stage?fact('Evolution',stage):''}${gender}</div></div>
  <div class="dxOSec dxStats" data-sec="stats" role="tabpanel"><h3 class="dxH">${icon('swords')}Base stats</h3><div class="dxStatsBody"><div>${stats}</div>${dxRadar(s,TC[ty[0]])}</div><p class="dxNote">Best stat: ${DX_STAT[best]}. The small numbers are the lowest and highest each stat can reach at level 100.</p></div>
  <div class="dxOSec dxTypes" data-sec="types" role="tabpanel"><h3 class="dxH">${icon('shield')}Damage taken</h3>${matchups}<p class="dxNote">Every other type does normal damage. Abilities such as Levitate can change this.</p></div>
  <div class="dxOSec dxAbs" data-sec="abs" role="tabpanel"><h3 class="dxH">${icon('sparkle')}Abilities</h3>${abil}</div>
  </div></section>
 ${dxEvo(s)}
 ${dxMovesCard(s)}
 </div></div>`}
// Put this Pokémon in a team slot. It comes with its usual moves, ability and item, which the Team page can change.
function dxAddTeam(id){const s=SP[id];if(!s)return;
 if(B?.live){modal(`<h3>Battle in progress</h3><p>Finish the battle before changing your team.</p><button id="mclose">OK</button>`);return}
 modal(`<div class="sectionHead sheetHead"><h2>Add ${esc(s.n)}</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <p class="dxAddHint">Choose who it replaces. It joins with its usual moves, ability and item. You can change them on the Team page, and undo there too.</p>
 <div class="dxSlots">${team.map((b,i)=>`<button type="button" class="dxSlot" data-slot-to="${i}" style="--type:${TC[b.ty[0]]}">${sprite(b,false)}<span><small>${i<cfg.size?'Slot '+(i+1):'Bench'}</small><b>${esc(b.nick||SP[b.sp].n)}</b></span></button>`).join('')}</div>`,
 ()=>$('#modalc').querySelectorAll('[data-slot-to]').forEach(b=>b.onclick=()=>{const i=+b.dataset.slotTo,old=team[i].nick||SP[team[i].sp].n;rememberTeam();team[i]=build(id);save();closeModal();dxToast(`${s.n} replaced ${old} in slot ${i+1}.`)}))}
function dxToast(t){let el=$('#dxToast');if(!el){el=document.createElement('div');el.id='dxToast';el.className='dxToast';el.setAttribute('role','status');document.body.appendChild(el)}
 el.innerHTML=`${icon('sparkle')}<span>${esc(t)}</span><button type="button">View team</button>`;el.classList.add('on');clearTimeout(dxToast.t);dxToast.t=setTimeout(()=>el.classList.remove('on'),4500);
 el.querySelector('button').onclick=()=>{el.classList.remove('on');go('team')}}

// ---------- page behaviour ----------
const dxNarrow=()=>!!globalThis.matchMedia?.('(max-width:900px)').matches;
let dxIO=null,dxTimer=0;
// Rows are added a screenful at a time as the list scrolls, or with the button at the end.
function dxWatch(l){dxIO?.disconnect();const more=$('#dxMore');if(!more)return;
 const add=()=>{const from=DX.limit;DX.limit+=90;more.insertAdjacentHTML('beforebegin',l.slice(from,DX.limit).map(dxRow).join(''));if(DX.limit>=l.length){dxIO?.disconnect();more.remove()}else more.querySelector('small').textContent=(l.length-DX.limit).toLocaleString('en')+' left'};
 more.onclick=add;if(globalThis.IntersectionObserver){dxIO=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))add()},{rootMargin:'600px'});dxIO.observe(more)}}
// After any change: the list, the count, the chips, the buttons and the panel's count.
function dxRefresh(){DX.limit=90;const list=$('#dxList');if(!list)return;const l=dxList();list.innerHTML=dxListHTML(l);list.scrollTop=0;dxWatch(l);
 $('#dxCount').textContent=dxCountText(l.length);$('#dxActive').innerHTML=dxActiveHTML();const fb=$('#dxFilt');fb.innerHTML=dxFiltBtn();fb.classList.toggle('on',!!dxFilterCount());
 $('#dxSortLbl').textContent=dxLabel(DX.sort);const sc=$('#dxSheetCount');if(sc)sc.textContent=l.length.toLocaleString('en');
 // Previous / Next on the open Pokémon follow the new order and filters.
 const nv=$('#dxMain .dxNav');if(nv&&SP[DX.sel]){const t=document.createElement('div');t.innerHTML=dxDetail(SP[DX.sel],l);const n=t.querySelector('.dxNav');if(n)nv.innerHTML=n.innerHTML}}
const dxSoon=()=>{clearTimeout(dxTimer);dxTimer=setTimeout(dxRefresh,120)};
function dxSheetFill(){const b=$('#dxSheetBody');if(!b)return;const top=b.scrollTop,a=document.activeElement?.id;b.innerHTML=dxSheetHTML();b.scrollTop=top;
 if(a==='dxabq'||a==='dxmvq'){const i=$('#'+a);if(i){i.focus();i.setSelectionRange?.(i.value.length,i.value.length)}}}
function dxSheet(on,push=true,at){DX.sheet=on;const w=$('#dxSheetWrap');if(!w)return;
 if(on){$('#dxSheetBody').innerHTML=dxSheetHTML();w.hidden=false;requestAnimationFrame?.(()=>w.classList.add('in'));if(push&&dxNarrow())history.pushState?.({dxs:1},'');if(at)$('#dxSec-'+at)?.scrollIntoView?.({block:'start'});else $('#dxSheetBody').scrollTop=0}
 else{w.classList.remove('in');w.hidden=true}}
function dxCloseSheet(){if(history.state?.dxs)history.back();else dxSheet(false)}
function dxClear(k){const f=DX.f,[a,b]=k.split(':');
 if(k==='all'){DX.f=DX_F0();DX.sort='num';DX.rev=false}else if(k==='everything'){DX.f=DX_F0();DX.sort='num';DX.rev=false;DX.q='';const q=$('#dxq');if(q)q.value=''}
 else if(k==='sort'){DX.sort='num';DX.rev=false}else if(a==='t')f.types=f.types.filter(x=>x!==+b);else if(a==='x')f.xtypes=f.xtypes.filter(x=>x!==+b);
 else if(k==='tmode')f.tmode='all';else if(k==='tcount')f.tcount=0;else if(k==='def')f.defT=-1;else if(k==='gens')f.gens=[];else if(a==='h')f.hide=f.hide.filter(x=>x!==b);
 else if(k==='evo')f.evo='';else if(k==='gender')f.gender='';else if(a==='r')delete f.rng[b];else if(k==='ab'){f.ab='';f.abHid=false}else if(a==='m')f.moves=f.moves.filter(x=>x!==+b)}
// Section "Clear" buttons in the panel.
function dxClearSec(id){const f=DX.f;if(id==='sort'){DX.sort='num';DX.rev=false}else if(id==='type'){f.types=[];f.xtypes=[];f.tmode='all';f.tcount=0}else if(id==='def')f.defT=-1;else if(id==='gen')f.gens=[];
 else if(id==='form')f.hide=[];else if(id==='evo')f.evo='';else if(id==='gender')f.gender='';else if(id==='stats'||id==='size')DX_RANGES.slice(...(id==='stats'?[0,7]:[7])).forEach(([k])=>delete f.rng[k]);
 else if(id==='ab'){f.ab='';f.abHid=false}else if(id==='mv')f.moves=[]}
function dxSetRange(k,lo,hi){const[a,b]=dxBounds(k);lo=clamp(lo,a,b);hi=clamp(hi,a,b);if(lo>hi)[lo,hi]=[hi,lo];if(lo<=a&&hi>=b)delete DX.f.rng[k];else DX.f.rng[k]=[lo,hi]}
function dxRangeShow(row,k){const[a,b]=dxBounds(k),[lo,hi]=DX.f.rng[k]||[a,b],ins=row.querySelectorAll('[data-rin]'),rs=row.querySelectorAll('[data-rs]'),p0=dxToPos(k,lo),p1=dxToPos(k,hi);
 if(document.activeElement!==ins[0])ins[0].value=dxUnit(k,lo);if(document.activeElement!==ins[1])ins[1].value=dxUnit(k,hi);rs[0].value=p0;rs[1].value=p1;
 row.querySelector('.dxSlider i').style.cssText=`left:${p0/10}%;right:${100-p1/10}%`;row.classList.toggle('on',!!DX.f.rng[k])}
function dxBindSheet(){const w=$('#dxSheetWrap');if(!w)return;
 w.onclick=e=>{const t=e.target.closest('button,[data-dxsheetclose]');if(!t)return;const f=DX.f,d=t.dataset;
  if(t.hasAttribute('data-dxsheetclose')){dxCloseSheet();return}
  if(d.dxrm){dxClear(d.dxrm)}
  else if(d.fs!=null){DX.sort=d.fs;DX.rev=false}else if(d.fr!=null)DX.rev=d.fr==='1';
  else if(d.ft!=null){const i=+d.ft;if(f.types.includes(i)){f.types=f.types.filter(x=>x!==i);f.xtypes.push(i)}else if(f.xtypes.includes(i))f.xtypes=f.xtypes.filter(x=>x!==i);else f.types.push(i)}
  else if(d.ftm)f.tmode=d.ftm;else if(d.ftc!=null)f.tcount=+d.ftc;
  else if(d.fdt!=null)f.defT=f.defT===+d.fdt?-1:+d.fdt;else if(d.fdc){f.defC=d.fdc}
  else if(d.fg!=null){const g=+d.fg;f.gens=f.gens.includes(g)?f.gens.filter(x=>x!==g):[...f.gens,g]}
  else if(d.fh!=null)f.hide=toggleOff(f.hide,d.fh);else if(d.fhall!=null)f.hide=d.fhall==='1'?[]:groupList(1).map(g=>g[0]);
  else if(d.fe!=null)f.evo=f.evo===d.fe?'':d.fe;else if(d.fgd!=null)f.gender=f.gender===d.fgd?'':d.fgd;
  else if(d.rr){delete f.rng[d.rr]}
  else if(d.fab){f.ab=d.fab;DX.abq=''}else if(t.hasAttribute('data-fabx')){f.ab='';f.abHid=false}
  else if(d.fmv!=null){if(f.moves.length<4)f.moves.push(+d.fmv);DX.mvq=''}else if(d.fmvx!=null)f.moves=f.moves.filter(x=>x!==+d.fmvx);
  else if(d.fclear)dxClearSec(d.fclear);
  else return;
  dxSheetFill();dxRefresh()};
 w.oninput=e=>{const t=e.target,row=t.closest('.dxRange');
  if(t.id==='dxabq'){DX.abq=t.value;$('#dxAbSug').innerHTML=dxAbSug();return}
  if(t.id==='dxmvq'){DX.mvq=t.value;$('#dxMvSug').innerHTML=dxMvSug();return}
  if(!row)return;const k=row.dataset.rk,[a,b]=dxBounds(k),[lo,hi]=DX.f.rng[k]||[a,b];
  if(t.dataset.rs!=null){const v=dxFromPos(k,+t.value);if(t.dataset.rs==='0')dxSetRange(k,Math.min(v,hi),hi);else dxSetRange(k,lo,Math.max(v,lo));dxRangeShow(row,k);dxSoon()}};
 // Typed numbers apply when you leave the box or press Enter.
 w.onchange=e=>{const t=e.target,row=t.closest('.dxRange');
  if(t.id==='dxAbHid'){DX.f.abHid=t.checked;dxRefresh();return}
  if(!row||t.dataset.rin==null)return;const k=row.dataset.rk,[a,b]=dxBounds(k),[lo,hi]=DX.f.rng[k]||[a,b];let v=parseFloat(t.value);
  if(!isFinite(v))v=t.dataset.rin==='0'?a:b;else if(k==='w')v=Math.round(v*10);
  if(t.dataset.rin==='0')dxSetRange(k,v,hi);else dxSetRange(k,lo,v);dxRangeShow(row,k);dxRefresh();
  const sec=row.closest('.dxSec');if(sec&&!sec.querySelector('.dxSecClear'))dxSheetFill()};
 w.onkeydown=e=>{if(e.key==='Escape')dxCloseSheet();if(e.key==='Enter'&&e.target.dataset.rin!=null)e.target.blur()}}
function dxPick(id,push=true){if(!SP[id])return;DX.sel=id;const main=$('#dxMain');if(!main)return;main.innerHTML=dxDetail(SP[id]);dxBindDetail();
 document.querySelectorAll('.dxRow.on').forEach(r=>r.classList.remove('on'));const row=document.querySelector(`.dxRow[data-dx="${id}"]`);row?.classList.add('on');
 if(dxNarrow()){if(!DX.open){DX.open=true;$('#dexPage').classList.add('open');if(push)history.pushState?.({dx:1},'')}window.scrollTo(0,0)}
 else{row?.scrollIntoView?.({block:'nearest'});const top=main.getBoundingClientRect().top;if(top<0)window.scrollTo(0,window.scrollY+top-12)}}
// A Pokémon opened from another screen (Team coverage, the type dictionary): its back arrow and Back return there.
function dxOpenFrom(id,from){go('dex');DX.ret=from;dxPick(id)}
function dxReturn(){DX.ret=null;if(history.state?.dx)history.replaceState?.(null,'');dxClose();if(!navBack())go('home',true)}
function dxClose(){DX.ret=null;if(!DX.open)return;DX.open=false;$('#dexPage')?.classList.remove('open');const row=document.querySelector(`.dxRow[data-dx="${DX.sel}"]`);row?.scrollIntoView?.({block:'center'})}
function dxBindDetail(){const main=$('#dxMain');if(!main)return;
 main.onclick=e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.dx!=null)dxPick(+t.dataset.dx);
  else if(t.hasAttribute('data-dxback')){if(DX.ret)dxReturn();else if(history.state?.dx)history.back();else dxClose()}
  else if(t.id==='dxShiny'){DX.shiny=!DX.shiny;dxPick(DX.sel,false)}
  else if(t.id==='dxAdd')dxAddTeam(DX.sel);else if(t.id==='dxCalc')openCalc(build(DX.sel),1);
  else if(t.dataset.dxot){DX.otab=t.dataset.dxot;$('#dxOver').dataset.tab=DX.otab;main.querySelectorAll('[data-dxot]').forEach(b=>b.setAttribute('aria-selected',b===t))}
  else if(t.hasAttribute('data-dxallmoves'))dxMovesWindow(DX.sel)}}
function bindDex(){const q=$('#dxq');if(!q)return;
 q.oninput=()=>{DX.q=q.value;dxRefresh()};
 $('#dxFilt').onclick=()=>dxSheet(true);$('#dxSortBtn').onclick=()=>dxSheet(true,true,'sort');
 $('#dxRandom').onclick=()=>{const l=dxList(),pool=l.length?l:dex;dxPick(pool[Math.floor(Math.random()*pool.length)].id)};
 document.querySelectorAll('[data-dxview]').forEach(b=>b.onclick=()=>{DX.view=b.dataset.dxview;document.querySelectorAll('[data-dxview]').forEach(x=>x.setAttribute('aria-pressed',x===b));const ls=$('#dxList');ls.classList.remove('grid','list');ls.classList.add(DX.view)});
 $('#dxActive').onclick=e=>{const t=e.target.closest('[data-dxrm]');if(!t)return;dxClear(t.dataset.dxrm);dxRefresh()};
 const list=$('#dxList');
 list.onclick=e=>{const t=e.target.closest('button');if(!t||t.id==='dxMore')return;if(t.dataset.dx!=null)dxPick(+t.dataset.dx);else if(t.dataset.dxrm){dxClear(t.dataset.dxrm);dxRefresh()}};
 // Arrow keys move through the list on a computer.
 list.onkeydown=e=>{if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return;const r=e.target.closest('.dxRow');if(!r)return;
  let n=/Down|Right/.test(e.key)?r.nextElementSibling:r.previousElementSibling;
  if(list.classList.contains('grid')&&/Down|Up/.test(e.key)){const cols=getComputedStyle(list).gridTemplateColumns.split(' ').length;n=r;for(let i=0;i<cols&&n;i++)n=e.key==='ArrowDown'?n.nextElementSibling:n.previousElementSibling}
  if(n?.classList.contains('dxRow')){e.preventDefault();n.focus();if(!dxNarrow())dxPick(+n.dataset.dx)}};
 dxWatch(dxList());dxBindDetail();dxBindSheet();
 if(!DX.open&&!dxNarrow())document.querySelector('.dxRow.on')?.scrollIntoView?.({block:'center'})}
// The phone's back button closes the filter panel, then a Pokémon's page.
globalThis.addEventListener?.('popstate',()=>{if(view!=='dex')return;if(DX.sheet)dxSheet(false,false);else if(DX.open)dxClose()});
