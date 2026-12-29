// ---------- More: a hub of tools ----------
// The More button opens tiles; each tile is a tool with its own page (MORE.page). Back from a tool returns to the tiles.
const MORE={page:null};
// Game modes with their own page under More: [view, bind] function names (each in its own file).
const MORE_MODES={rivals:['rivalsV','bindRivals'],run:['runV','bindRun'],tower:['towerV','bindTower'],daily:['dailyV','bindDaily'],draft:['draftV','bindDraft'],cup:['cupV','bindCup'],quiz:['riftQuizV','bindRiftQuiz'],badges:['badgesV','bindBadges'],settings:['settingsV','bindSettings'],calc:['calcV','bindCalc'],speed:['speedV','bindSpeed'],book:['bookV','bindBook']};
// Pages that belong to the More tiles: Back returns to the tiles when they were opened from there.
const MORE_TOOLS=new Set(['badges','settings','calc','speed','book']);
const modeFn=(p,k)=>{const f=MORE_MODES[p]&&globalThis[MORE_MODES[p][k]];return typeof f==='function'?f:null};
function moreV(){const f=modeFn(MORE.page,0);return f?f():MORE.page==='types'?typesV():MORE.page==='team'?tcV():hubV()}
function bindMore(){document.querySelectorAll('#app [data-more]').forEach(b=>b.onclick=()=>moreOpen(b.dataset.more||null));bindModeTiles();
 document.querySelectorAll('#app [data-mback]').forEach(b=>b.onclick=modeLeave);
 const f=modeFn(MORE.page,1);if(f)f();else if(MORE.page==='types')bindTypes();else if(MORE.page==='team')bindTeamCov()}
// Opens a mode page from anywhere (Home tiles, Friends): Back returns to where the player was.
function openMode(p){if(view==='more'){moreOpen(p);return}navPush();MORE.page=p;go('more',true);window.scrollTo(0,0)}
// Going up to the tiles is a step back: it drops the tool's own entry, so the phone's Back doesn't reopen the tool.
function moreOpen(p,back=false){if(!p&&view==='more'&&MORE.page){const t=NAV.at(-1);if(t?.v==='more'&&!t.m)NAV.pop();back=true}if(!back&&p!==MORE.page&&view==='more')navPush();MORE.page=p;render();window.scrollTo(0,0)}
// A tool opened from another page (Team's coverage button, say) goes back there; from the tiles it goes back to them.
const moreBack=()=>{const t=NAV.at(-1);return t&&t.v!=='more'?modeBack():`<button type="button" class="dxKicker moreBack" data-more="">${icon('back')}More</button>`};
// Game modes open from Home (or Friends): their Back returns there.
const modeBackTo=()=>{const t=NAV.at(-1);return t&&t.v!=='more'&&t.v!=='battle'&&t.v!=='result'?t.v:'home'};
const modeBack=()=>`<button type="button" class="dxKicker moreBack" data-mback="">${icon('back')}${{home:'Home',online:'Friends',account:'Profile',profile:'Profile',team:'Team',rules:'Rules',dex:'Pokédex'}[modeBackTo()]||'Home'}</button>`;
function modeLeave(){if(MORE_TOOLS.has(MORE.page)&&NAV.at(-1)?.v==='more'){moreOpen(null);return}if(MORE.page==='cup'&&typeof CUP!=='undefined'&&CUP.view&&!CUP.id&&!CUP.host){CUP.view=null;render();return}const to=modeBackTo();if(NAV.at(-1)?.v===to)NAV.pop();MORE.page=null;go(to,true);window.scrollTo(0,0)}
function hubV(){const A=tcAnalyse(tcMembers('mine')),got=Object.keys(bdgGet().got).filter(k=>BADGES.some(x=>x[0]===k)).length;
 const art=[9,1,2,3,4,5,6,7,8,10,11,12,13,14,15,16,17,0].map(t=>`<i style="--type:${TC[t]}">${TY[t].slice(0,3)}</i>`).join('');
 return `<div class="morePage"><div class="tgHead"><div><span class="dxKicker">Tools</span><h2>More</h2></div></div>
 <div class="hubGrid">
  <button type="button" class="hubTile" data-more="types"><span class="hubArt hubTypes" aria-hidden="true">${art}</span><span class="hubTxt"><b>Type dictionary</b><small>Matchups, chart, type pairs and coverage</small></span>${icon('arrow')}</button>
  <button type="button" class="hubTile" data-more="team"><span class="hubArt hubTeam" aria-hidden="true">${team.slice(0,6).map(b=>sprite(b,false)).join('')}</span><span class="hubTxt"><b>Team coverage</b><small>${A?`${A.sePct}% coverage · ${A.holes.length?A.holes.length+' weak spot'+(A.holes.length===1?'':'s'):'no weak spots'}`:'Weak spots, threats and picks'}</small></span>${icon('arrow')}</button>
  ${[['calc','calc','Damage calculator','What a move does, and how many hits a knockout takes'],['speed','speed','Speed list','Who your Pokémon outrun, and what it takes'],['book','book','Battle guide','Conditions, weather, stats and more, explained']].map(([k,ic,n,s])=>`<button type="button" class="hubTile hubSmall" data-more="${k}"><span class="bdgIco on" aria-hidden="true">${icon(ic)}</span><span class="hubTxt"><b>${n}</b><small>${s}</small></span>${icon('arrow')}</button>`).join('')}
  <button type="button" class="hubTile hubSmall" data-more="badges"><span class="bdgIco on" aria-hidden="true">${icon('trophy')}</span><span class="hubTxt"><b>Badges</b><small>${got} of ${BADGES.length} earned · unlock trainer titles</small></span>${icon('arrow')}</button>
  <button type="button" class="hubTile hubSmall" data-more="settings"><span class="bdgIco on" aria-hidden="true">${icon('gear')}</span><span class="hubTxt"><b>Settings</b><small>Sound, music, text size, backup and help</small></span>${icon('arrow')}</button>
 </div></div>`}

// ---------- Team coverage ----------
// Any team: yours, or one built here (kept on this device). What hits it hard, what it hits, the Pokémon that threaten it, and picks that patch it.
// out: which member the picks replace (null: the least needed one when the team is full, otherwise add; -1: add). tab: the section shown on phones.
const TCV={src:'mine',custom:null,hide:null,limit:12,out:null,tab:'def'};
const tcHide=()=>TCV.hide??cfg.ban??[];
function tcCustom(){if(!TCV.custom){let ids=[];try{ids=JSON.parse(localStorage.getItem('ca6_tcteam')||'[]')}catch(e){}
 TCV.custom=(Array.isArray(ids)?ids:[]).slice(0,6).map(x=>Number.isInteger(x)?(SP[x]?build(x):null):x&&typeof x==='object'?sanitizeBuild(x):null).filter(Boolean)}return TCV.custom}
function tcSave(){TCV.saved=null;try{localStorage.setItem('ca6_tcteam',JSON.stringify(storedTeam(tcCustom())))}catch(e){}TC_MEMO.k=null}
const tcCopy=b=>sanitizeBuild(storedTeam([b])[0]);
const tcMembers=(src=TCV.src)=>(src==='mine'?team.slice(0,6):tcCustom()).filter(Boolean);
const tcTypes=b=>b.ty&&b.ty.length?b.ty:dxTypes(SP[b.sp]);
// How hard type t hits a member: its ability (Levitate, Thick Fat…) and an Air Balloon count, weather and the Adjust window do not.
const TC_O=TG_O0();
const tcDef=(t,b)=>tgMult(t,tcTypes(b),{...TC_O,balloon:b.it==='balloon'},tgAbKey(b.ab));
// Every type pair that some included Pokémon has, with how many have it and the plain multiplier of each attacking type.
function tcPool(off){const w=new Map(),mons=new Map();for(const s of dex){if(!spAllowed(s,off))continue;const k=tgKey(dxTypes(s));w.set(k,(w.get(k)||0)+1);if(!mons.has(k))mons.set(k,[]);mons.get(k).push(s)}
 const pairs=[];for(const[k,n]of w){const ty=dxTypes(mons.get(k)[0]);pairs.push({k,ty,w:n,mons:mons.get(k),m:TG_ALL.map(t=>tgMult(t,ty,TC_O,''))})}
 return {pairs,total:[...w.values()].reduce((a,v)=>a+v,0),idx:new Map(pairs.map((p,i)=>[p.k,i]))}}
// A team's score, used to rank picks: Pokémon hit super effectively (share of all) minus stacked weaknesses.
function tcScore(rows,best,P){let d=0;for(const r of rows){const net=r.weak-r.res;if(net>0)d+=net*net;if(r.weak>=3)d+=1}
 let se=0;for(let i=0;i<best.length;i++)if(best[i]>1.001)se+=P.pairs[i].w;return se/P.total*100-d*4}
const tcRows=M=>TG_ALL.map(t=>{const m=M.map(b=>tcDef(t,b));return {t,m,weak:m.filter(x=>x>1.001).length,res:m.filter(x=>x<.999).length,imm:m.filter(x=>x===0).length,x4:m.filter(x=>x>=3.99).length}});
const tcBest=(U,P)=>P.pairs.map(p=>U.length?Math.max(...U.map(t=>p.m[t])):0);
const TC_MEMO={k:null,v:null};
function tcAnalyse(M){if(!M.length)return null;const off=tcHide(),key=JSON.stringify([M.map(b=>[b.sp,b.ty,b.ab,b.it,b.mv]),off]);if(TC_MEMO.k===key)return TC_MEMO.v;
 const P=tcPool(off);if(!P.total)return null;
 const rows=tcRows(M),holes=rows.filter(r=>r.weak>=2&&r.weak>r.res);
 const moves=M.map(b=>tgMoveTypes(b).types),U=[...new Set(moves.flat())],best=tcBest(U,P);
 const bucket=m=>m===0?'ti':m<.999?'tr':m>1.001?'tse':'tn',cnt={tse:0,tn:0,tr:0,ti:0};P.pairs.forEach((p,i)=>cnt[bucket(best[i])]+=p.w);
 const sePct=Math.round(cnt.tse/P.total*100);
 const walls=P.pairs.map((p,i)=>({p,b:best[i]})).filter(x=>x.b<.999).flatMap(x=>x.p.mons.map(s=>({s,b:x.b}))).sort((a,b)=>a.b-b.b||dxTotal(b.s)-dxTotal(a.s));
 // Threats: strong Pokémon whose own types hit many of the team hard, and that the team cannot hit hard back.
 const thr=[];for(const p of P.pairs){const i=P.idx.get(p.k),back=best[i];
  const hit=M.map((b,j)=>Math.max(...p.ty.map(t=>rows[t].m[j]))),n=hit.filter(x=>x>1.001).length,x4=hit.filter(x=>x>=3.99).length;
  if(!n||(n<Math.min(2,M.length)&&back>1.001))continue;
  for(const s of p.mons){const tot=dxTotal(s);if(tot<470)continue;thr.push({s,n,x4,back,score:n*3+x4+(back<=1.001?2:0)+(back<.999?2:0)+(Math.min(tot,600)-500)/100})}}
 thr.sort((a,b)=>b.score-a.score);const seen=new Set(),threats=[];for(const x of thr){if(seen.has(x.s.dex))continue;seen.add(x.s.dex);threats.push(x);if(threats.length>=6)break}
 // Team build: stats, speed and the kind of moves.
 const sp=M.map(b=>SP[b.sp]),tot=sp.map(dxTotal),spe=sp.map(s=>s.bs[5]),mvs=M.flatMap(b=>(b.mv||[]).map(i=>MV[i]).filter(Boolean));
 const tyCount={};for(const b of M)for(const t of tcTypes(b))tyCount[t]=(tyCount[t]||0)+1;
 const build_={avg:Math.round(tot.reduce((a,v)=>a+v,0)/M.length),fast:Math.max(...spe),slow:Math.min(...spe),fastN:spe.filter(v=>v>=100).length,phys:mvs.filter(m=>m.c==='P').length,spec:mvs.filter(m=>m.c==='S').length,stat:mvs.filter(m=>m.c==='X').length,
  dup:Object.entries(tyCount).filter(([,n])=>n>=3).map(([t,n])=>[+t,n]),fastest:M[spe.indexOf(Math.max(...spe))],slowest:M[spe.indexOf(Math.min(...spe))]};
 const big=Math.min(M.length,Math.max(2,Math.ceil(M.length/2))),v={M,P,big,rows,holes,moves,U,best,cnt,sePct,walls,threats,build:build_,score:tcScore(rows,best,P)};TC_MEMO.k=key;TC_MEMO.v=v;return v}
// Picks: with room on the team, the best Pokémon to add; with six, the best to swap in for the member the team needs least.
// Each pick says what it brings: weak spots it resists, immunities, new move types, speed; and any weak spot it would make worse.
const tcList=ts=>{const n=ts.map(t=>TY[t]);return n.length<3?n.join(' and '):n.slice(0,-1).join(', ')+' and '+n.at(-1)};
function tcPicks(A){const M=A.M,P=A.P,off=tcHide();let auto=-1;
 if(M.length>=2){let bestLoss=Infinity;M.forEach((_,i)=>{const R=M.filter((_,j)=>j!==i),s=tcScore(tcRows(R),tcBest([...new Set(R.flatMap(b=>tgMoveTypes(b).types))],P),P),loss=A.score-s;if(loss<bestLoss){bestLoss=loss;auto=i}})}
 let out=TCV.out;if(out==null||out>=M.length||(out<0&&M.length>=6))out=M.length>=6?auto:-1;const base=out<0?M:M.filter((_,j)=>j!==out);
 const rows=out<0?A.rows:tcRows(base),U0=new Set(base.flatMap(b=>tgMoveTypes(b).types)),best=out<0?A.best:tcBest([...U0],P),now=tcScore(rows,best,P);
 const fastN=base.filter(b=>SP[b.sp].bs[5]>=100).length,have=new Set(M.map(b=>SP[b.sp].dex));
 const cands=[];for(const s of dex){const tot=dxTotal(s);if(have.has(s.dex)||tot<480||!spAllowed(s,off))continue;const b=build(s.id),d=TG_ALL.map(t=>tcDef(t,b)),ts=tgMoveTypes(b).types;
  const r2=rows.map((r,t)=>({weak:r.weak+(d[t]>1.001),res:r.res+(d[t]<.999)})),b2=best.map((x,i)=>Math.max(x,...ts.map(t=>P.pairs[i].m[t]))),sc=tcScore(r2,b2,P);
  let more=0;for(let i=0;i<b2.length;i++)if(b2[i]>1.001&&best[i]<=1.001)more+=P.pairs[i].w;
  const fix=TG_ALL.filter(t=>rows[t].weak>=2&&rows[t].weak>rows[t].res&&d[t]<.999),imm=TG_ALL.filter(t=>d[t]===0&&rows[t].weak>=1&&!fix.includes(t)),
   helps=TG_ALL.filter(t=>rows[t].weak>=1&&rows[t].weak>=rows[t].res&&d[t]<.999&&d[t]>0&&!fix.includes(t)),stack=TG_ALL.filter(t=>d[t]>1.001&&rows[t].weak>=2),newMv=ts.filter(t=>!U0.has(t)),fast=s.bs[5]>=100&&fastN<=1;
  cands.push({s,fix,imm,helps,stack,newMv,more,fast,gain:sc-now+fix.length*3+imm.length+helps.length*.75-stack.length*2.5+newMv.length*.5+(fast?1:0)+(Math.min(tot,600)-480)/40})}
 cands.sort((a,b)=>b.gain-a.gain);const seen=new Set(),picks=[];for(const c of cands){const k=tgKey(dxTypes(c.s));if(seen.has(k))continue;seen.add(k);picks.push(c);if(picks.length>=5)break}
 for(const c of picks){const why=[];if(c.fix.length)why.push(`Resists ${tcList(c.fix)}, your weak spot${c.fix.length>1?'s':''}`);if(c.imm.length)why.push(`Immune to ${tcList(c.imm)}`);
  if(c.helps.length&&why.length<2)why.push(`Takes ${tcList(c.helps.slice(0,3))} well`);if(c.newMv.length&&why.length<2)why.push(`Adds ${tcList(c.newMv)} moves`);
  if(c.more&&why.length<2)why.push(`Hits ${c.more.toLocaleString('en')} more Pokémon super effectively`);if(c.fast&&why.length<2)why.push(`Fast: ${c.s.bs[5]} speed`);
  c.why=why.join(' · ')||'Strong all-round fit';c.con=c.stack.length?`Also weak to ${tcList(c.stack)}`:''}
 return {out,auto,picks}}

function tcV(){const M=tcMembers(),A=tcAnalyse(M),cust=TCV.src==='custom',C=tcCustom();
 const seg=(v,l)=>`<button type="button" data-tcsrc="${v}" class="${TCV.src===v?'on':''}" aria-pressed="${TCV.src===v}">${l}</button>`;
 const slot=i=>{const b=(cust?C:team)[i];if(!b)return cust?`<button type="button" class="tcSlot add" data-tcslot="${i}" aria-label="Add a Pokémon">${icon('plus')}</button>`:`<span class="tcSlot"></span>`;
  return `<button type="button" class="tcSlot" data-info="s:${b.sp}" ${cust?`data-tcslot="${i}"`:`data-tcmon="${b.sp}"`} style="--type:${TC[tcTypes(b)[0]]}" title="${esc(spName(b))}" aria-label="${cust?'Change ':''}${esc(spName(b))}">${sprite(b,false)}</button>`};
 const teamCard=`<section class="card tgPick tcTeam"><div class="dxSeg" role="group" aria-label="Team">${seg('mine','My team')}${seg('custom','Build one')}</div>
  <div class="tcSlots">${[0,1,2,3,4,5].map(slot).join('')}</div>
  ${cust?`<div class="tcTools"><button type="button" data-tccopy="1" aria-label="Copy my team">${icon('copy')}<span>Copy<span class="tcL"> my team</span></span></button><button type="button" class="tcClear" data-tcclear="1" aria-label="Clear" title="Clear" ${C.length?'':'disabled'}>${icon('close')}</button>${TCV.saved?`<span class="tcSaved">${icon('flag')}<span>Saved as <b>${esc(TCV.saved)}</b></span></span>`:`<button type="button" class="pri tcUse" data-tcuse="1" ${C.length===6?'':'disabled title="Add 6 Pokémon first"'}>${icon('plus')}<span>Save<span class="tcL2"> as a</span> team</span></button>`}</div>`:''}
  <button type="button" class="tgWhich" data-tcwhich="1">${icon('ball')}<span>Compared with <b>${groupLeft(tcHide()).toLocaleString('en')}</b> Pokémon</span>${icon('arrow')}</button></section>`;
 const head=`<div class="tgHead"><div>${moreBack()}<h2>Team coverage</h2></div></div>`;
 if(!A)return `<div class="tgPage tcPage" id="tcPage">${head}<div class="tgMatch">${teamCard}<div class="tgRes"><section class="card tgEmpty">${cust?'Tap + to add Pokémon, or copy your team.':'Your team is empty.'}</section></div></div></div>`;
 const cell=(v,l,cls='')=>`<div class="tgStat ${cls}"><b>${v}</b><small>${l}</small></div>`;
 const sum=`<section class="card tgSum tcSum"><div class="tgStats">${cell(A.sePct+'%','Coverage','r')}${cell(A.holes.length,A.holes.length===1?'Weak spot':'Weak spots',A.holes.length?'w':'r')}${cell(A.threats.filter(x=>x.n>=A.big).length,'Big threats',A.threats.some(x=>x.n>=A.big)?'w':'r')}${cell(A.U.length,'Move types','i')}</div>
  ${A.holes.length?`<div class="tcHoles"><span>Weak spots</span>${A.holes.map(r=>tchip(r.t)).join('')}</div>`:''}</section>`;
 // Taking hits: every attacking type against every member.
 const mark=x=>x===0?'<span class="tcC i">0</span>':x>1.001?`<span class="tcC w${x>=3.99?' x4':''}">${tgX(x)}</span>`:x<.999?`<span class="tcC r${x<=.26?' x14':''}">${tgX(x)}</span>`:'<span class="tcC n"></span>';
 const def=`<section class="card tgCard tgWide tcP-def"><h3 class="tgH">${icon('shield')}<span class="tcHT">Taking hits</span><small><span class="tcLegW">↓ weak</span><span class="tcLegR">↑ resist</span></small></h3>
  <div class="tcGrid" style="--n:${M.length}"><span></span>${M.map(b=>`<span class="tcHeadMon" data-info="s:${b.sp}" title="${esc(spName(b))}">${sprite(b,false)}</span>`).join('')}<span></span>
  ${A.rows.map(r=>`<span class="tcRowT${r.weak>=2&&r.weak>r.res?' hole':''}" data-info="y:${r.t}">${tchip(r.t)}</span>${r.m.map(mark).join('')}<span class="tcNet">${r.weak?`<i class="w">↓${r.weak}</i>`:''}${r.res?`<i class="r">↑${r.res}</i>`:''}</span>`).join('')}</div></section>`;
 // Dealing hits: the attacking types each member brings, and what the team hits.
 const tot=A.P.total,bar=(k,l)=>{const n=A.cnt[k];return `<div class="tgBar ${k}"><span class="tgBarL">${l}</span><span class="tgBarT"><i style="width:${(n/tot*100).toFixed(1)}%"></i></span><b>${n.toLocaleString('en')}</b><small>${Math.round(n/tot*100)}%</small></div>`};
 const atk=`<section class="card tgCard tcP-atk"><h3 class="tgH">${icon('swords')}<span class="tcHT">Dealing hits</span><small>${tot.toLocaleString('en')} Pokémon</small></h3>
  <div class="tcMoves">${M.map((b,i)=>`<div class="tcMoveRow"><span class="tcMini" data-info="s:${b.sp}">${sprite(b,false)}</span><span class="chips">${A.moves[i].map(tchip).join('')||'<span class="sm mute">No attacking moves</span>'}</span></div>`).join('')}</div>
  <div class="tgBars">${bar('tse','Super effective')}${bar('tn','Normal')}${bar('tr','Resisted')}${bar('ti','No effect')}</div></section>`;
 const W=A.walls,lim=TCV.limit,mon=(s,sub)=>`<button type="button" class="tgMon" data-tcmon="${s.id}" style="--type:${TC[s.ty[0]]}">${dxImg(s,96)}<b>${esc(dxBase(s))}</b><small>${sub}</small></button>`;
 const walls=`<section class="card tgCard tcP-wall"><h3 class="tgH">${icon('shield')}<span class="tcHT">Hard to hit</span><small>${W.length.toLocaleString('en')}</small></h3>${W.length?`<div class="tgMons">${W.slice(0,lim).map(x=>mon(x.s,(dxForm(x.s)?esc(dxForm(x.s))+' · ':'')+'×'+tgX(x.b))).join('')}</div>${W.length>lim?`<button type="button" class="dxMore" data-tcmore="1">Show more <small>${(W.length-lim).toLocaleString('en')} left</small></button>`:''}`:'<p class="tgNone">Your moves hit every Pokémon at least normally.</p>'}</section>`;
 const thr=`<section class="card tgCard tcP-thr"><h3 class="tgH">${icon('warn')}<span class="tcHT">Threats</span><small>${A.threats.length}</small></h3>${A.threats.length?`<div class="tcList">${A.threats.map(x=>`<button type="button" class="tcRow" data-tcmon="${x.s.id}">${dxImg(x.s,96)}<span class="tcRowM"><b>${esc(x.s.n)}</b><span class="chips">${dxTypes(x.s).map(tchip).join('')}</span><small>${[x.n?`Hits ${x.n} of your team hard${x.x4?` (${x.x4} at ×4)`:''}`:'',x.back<.999?`You only hit it ×${tgX(x.back)}`:x.back<=1.001?'You can’t hit it super effectively':''].filter(Boolean).join(' · ')}</small></span></button>`).join('')}</div>`:'<p class="tgNone">No Pokémon stands out against this team.</p>'}</section>`;
 const K=tcPicks(A),outB=K.out>=0?M[K.out]:null;
 const picks=`<section class="card tgCard"><h3 class="tgH">${icon('sparkle')}${outB?'Swap ideas':'Picks to add'}</h3>
  ${M.length>1||M.length<6?`<div class="tcOut" role="group" aria-label="Find a swap for">${M.length<6?`<button type="button" data-tcswap="-1" class="tcOutAdd${K.out<0?' on':''}" aria-pressed="${K.out<0}">${icon('plus')}<span>Add</span></button>`:''}${M.map((b,i)=>`<button type="button" data-tcswap="${i}" data-info="s:${b.sp}" class="${K.out===i?'on':''}" aria-pressed="${K.out===i}" aria-label="Swap ideas for ${esc(spName(b))}" title="${esc(spName(b))}">${sprite(b,false)}${i===K.auto?'<small>swap out</small>':''}</button>`).join('')}</div>`:''}
  ${outB?`<p class="tcSub">In place of <b>${esc(spName(outB))}</b>${K.out===K.auto?', the one your team needs least':''}</p>`:''}${K.picks.length?`<div class="tcList">${K.picks.map(c=>`<div class="tcRow pick"><button type="button" class="tcRowMain" data-tcmon="${c.s.id}">${dxImg(c.s,96)}<span class="tcRowM"><b>${esc(c.s.n)}</b><span class="chips">${dxTypes(c.s).map(tchip).join('')}</span><small>${c.why}</small>${c.con?`<small class="tcCon">${c.con}</small>`:''}</span></button><button type="button" class="tcTry" data-tctry="${c.s.id}" data-tcout="${K.out}">Try</button></div>`).join('')}</div>`:'<p class="tgNone">No pick improves this team.</p>'}</section>`;
 const B_=A.build,st=(v,l)=>`<div class="tgStat"><b>${v}</b><small>${l}</small></div>`;
 const bld=`<section class="card tgCard"><h3 class="tgH">${icon('ball')}Team build</h3><div class="tgStats tcStats">${st(B_.avg,'Average base total')}${st(B_.fast,'Fastest · '+esc(spName(B_.fastest)))}${st(B_.slow,'Slowest · '+esc(spName(B_.slowest)))}${st(B_.fastN,'Speed 100+')}</div>
  <div class="tcSplit"><span><b>${B_.phys}</b> physical</span><span><b>${B_.spec}</b> special</span><span><b>${B_.stat}</b> status moves</span></div>
  ${B_.dup.length?`<p class="tgNote">${B_.dup.map(([t,n])=>`${n} ${TY[t]} types`).join(', ')}: they share the same weaknesses.</p>`:''}</section>`;
 return `<div class="tgPage tcPage" id="tcPage">${head}<div class="tgMatch">${teamCard}<div class="tgRes tgRes2">${sum}<div class="tcTabbed" data-tct="${TCV.tab}"><div class="bdTabs tcTabBar" role="tablist" aria-label="Team coverage">${[['def','Taking hits','Defence'],['atk','Dealing hits','Attack'],['thr','Threats','Threats'],['wall','Hard to hit','Walls']].map(([k,l,sh])=>`<button type="button" role="tab" data-tctab="${k}" aria-selected="${TCV.tab===k}" aria-label="${l}"><span class="tcL">${l}</span><span class="tcS">${sh}</span></button>`).join('')}</div>${def}${atk}${thr}${walls}</div>${picks}${bld}</div></div></div>`}

// A small picker for a slot of the team built here: search, then tap. The list follows "Compared with".
// A Pokémon your primary team already has joins with your own moves, item and training. out: the slot it goes into.
function tcOwn(id,C,out){const n=C.filter((b,j)=>j!==out&&b?.sp===id).length,own=team.filter(t=>t&&t.sp===id)[n];return own?tcCopy(own):build(id)}
function tcPick(i){const C=tcCustom(),cur=C[i],norm=v=>v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
 modal(`<div class="sectionHead sheetHead"><h2>${cur?'Change':'Add'} a Pokémon</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <input type="search" id="tcq" placeholder="Name or National Dex number" aria-label="Search Pokémon" autocomplete="off"><div class="tcPickL" id="tcPickL"></div>${cur?`<button type="button" id="tcRemove" class="danger" style="margin-top:10px">Remove ${esc(spName(cur))}</button>`:''}`,()=>{
  const draw=()=>{const q=norm($('#tcq').value),l=dex.filter(s=>spAllowed(s,tcHide())&&(!q||(/^\d+$/.test(q)?s.dex===+q:norm(s.n).includes(q)))).slice(0,40);
   $('#tcPickL').innerHTML=l.map(s=>`<button type="button" data-tcpick="${s.id}">${dxImg(s,96)}<span><b>${esc(s.n)}</b><span class="chips">${dxTypes(s).map(tchip).join('')}</span></span></button>`).join('')||'<p class="tgNone">No Pokémon match.</p>'};
  $('#tcq').oninput=draw;draw();searchFocus('#tcq');
  $('#tcPickL').onclick=e=>{const b=e.target.closest('[data-tcpick]');if(!b)return;const nb=tcOwn(+b.dataset.tcpick,C,i);if(cur)C[i]=nb;else C.push(nb);TCV.out=null;tcSave();closeModal();render()};
  const rm=$('#tcRemove');if(rm)rm.onclick=()=>{C.splice(i,1);TCV.out=null;tcSave();closeModal();render()}})}
// Keep the built team in My teams, exactly as it is here.
function tcUse(){const C=tcCustom();if(C.length<6)return;
 askTeamName('Save this team',teamFreeName(),[['save','Save'],['use','Save and use','pri']]).then(r=>{if(!r)return;
  const x=addTeam(C.map(tcCopy),r.name,r.key==='use');if(!x)return;const used=TEAMS.pri===x.id;
  if(used){TCV.src='mine';TCV.out=null;TCV.limit=12;window.scrollTo(0,0)}else TCV.saved=x.name;render();if(r.key==='use'&&!used)teamWaits(x)})}
function bindTeamCov(){const p=$('#tcPage');if(!p)return;if(typeof fitWords==='function')fitWords(p);
 p.onclick=e=>{const t=e.target.closest('button');if(!t)return;const d=t.dataset;
  if(d.tctab){TCV.tab=d.tctab;const w=p.querySelector('.tcTabbed');w.dataset.tct=d.tctab;w.querySelectorAll('[data-tctab]').forEach(x=>x.setAttribute('aria-selected',x===t));return}
  if(d.tcswap!=null){TCV.out=+d.tcswap;render();return}
  if(d.tcsrc){TCV.src=d.tcsrc;TCV.limit=12;TCV.out=null;render();return}
  if(d.tcslot!=null)return tcPick(+d.tcslot);
  if(d.tccopy){TCV.out=null;TCV.custom=team.slice(0,6).map(tcCopy);tcSave();render();return}
  if(d.tcclear){TCV.out=null;TCV.custom=[];tcSave();render();return}
  if(d.tcuse)return tcUse();
  if(d.tcwhich)return groupsModal('Compared with',tcHide,off=>{TCV.hide=off;TC_MEMO.k=null;render()});
  if(d.tcmore){TCV.limit+=24;render();return}
  if(d.tctry!=null){const base=tcMembers().map(b=>TCV.src==='mine'?tcCopy(b):b),o=+d.tcout,nb=tcOwn(+d.tctry,base,o);if(o>=0)base[o]=nb;else base.push(nb);TCV.custom=base.slice(0,6);TCV.src='custom';TCV.out=null;tcSave();render();window.scrollTo(0,0);return}
  if(d.tcmon!=null)dxOpenFrom(+d.tcmon,'Team coverage')}}
// The game modes, as tiles (More page and Home): each opens its page.
function modeTiles(){const run=typeof runGet==='function'?runGet():{},dy=typeof dailyMine==='function'?dailyMine():null,cups=typeof cupsNearby==='function'&&NET.status!=='off'?cupsNearby().filter(c=>c.st==='open').length:0;
 const short={daily:'Daily',run:'Run',tower:'Tower',rivals:'Rivals',draft:'Draft',cup:'Cup'};
 const t=(k,ic,n,sub,cls='')=>`<button type="button" class="modeTile m-${k} ${cls}" data-mode="${k}" aria-label="${n}"><span class="modeIco">${icon(ic)}</span><b data-s="${short[k]}">${n}</b><small>${sub}</small></button>`;
 return t('daily','puzzle','Daily Rift',dy?.ok?'Solved today ✓':'Today’s puzzle',dy?.ok?'':'new')
  +t('run','spiral','Rift Run',run.phase&&!['none','over','won'].includes(run.phase)?`Stage ${(run.stage|0)+1} of 7`:run.best?`Best: ${run.best} of 7`:'7-battle gauntlet')
  +(()=>{const tw=typeof towerGet==='function'?towerGet():{};return t('tower','tower','Rift Tower',tw.phase==='ready'||tw.phase==='boon'?`On floor ${tw.floor|0}`:tw.best?`Best: floor ${tw.best}`:'Endless climb',tw.phase==='ready'||tw.phase==='boon'?'on':'');})()
  +t('rivals','swords','Rivals','6 trainers')+t('draft','grid','Draft','Ban & pick')
  +t('cup','cup','Rift Cup',typeof CUP!=='undefined'&&CUP.id?'You’re in a cup':cups?`${cups} open nearby`:'Wi-Fi tournament',cups?'new':'')}
function bindModeTiles(){document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>openMode(b.dataset.mode))}
