// Pokémon Rift: teams as text in the format of Pokémon Showdown and Poképaste, in both directions. No page of its own: qr.js shows it.
const psKey=v=>String(v??'').normalize('NFD').replace(/♀/g,'f').replace(/♂/g,'m').toLowerCase().replace(/[^a-z0-9]/g,'');
const PS_ST=['HP','Atk','Def','SpA','SpD','Spe'];
let PS_IX=null;
// Lookup tables from a name without spaces and signs. Made the first time they are needed.
function psIndex(){if(PS_IX)return PS_IX;const sp=new Map(),mv=new Map(),it=new Map(),ab=new Map();
 for(const s of dex)if(!sp.has(psKey(s.n)))sp.set(psKey(s.n),s.id);for(const m of MV)mv.set(psKey(m.n),m.id);
 for(const k of Object.keys(IT))if(k!=='none')it.set(psKey(itemName({},k)),k);for(const[k,v]of Object.entries(AB))if(!ab.has(psKey(v[0])))ab.set(psKey(v[0]),[]),ab.get(psKey(v[0])).push(k);else ab.get(psKey(v[0])).push(k);
 for(const[a,b]of[['zygarde10','Zygarde-10%'],['mausholdfour','Maushold'],['ogerponteal','Ogerpon']]){const x=sp.get(psKey(b));if(x!=null&&!sp.has(a))sp.set(a,x)}
 return PS_IX={sp,mv,it,ab}}
// The species for a name. A form this game doesn't have (a Vivillon pattern, say) falls back to the Pokémon without it.
function psSpecies(n){const{sp}=psIndex();let t=String(n).trim();for(;;){const id=sp.get(psKey(t));if(id!=null)return{id,exact:t===String(n).trim()};const i=t.lastIndexOf('-');if(i<1)return null;t=t.slice(0,i)}}
// The name other programs know it by.
function psName(s){if(s.n.includes('♀'))return s.n.replace('♀','-F');if(s.n.includes('♂'))return s.n.replace('♂','-M');if(/^Zygarde (10|50)/.test(s.n))return s.n.includes(' 10')?'Zygarde-10%':'Zygarde';
 if(s.alt&&s.n.includes(' ')&&!s.n.includes('-')){const b=dex.find(x=>x.dex===s.dex&&!x.alt);if(b)return b.n}return s.n.replace(/’/g,"'")}
function pasteText(builds){return builds.map(b=>{const s=SP[b.sp],n=psName(s),nick=String(b.nick||'').replace(/[()@\r\n]/g,'').trim(),L=[];
 L.push((nick&&nick!==s.n&&nick!==n?`${nick} (${n})`:n)+(s.gr>0&&s.gr<8?` (${genderOf(b)})`:'')+(b.it&&b.it!=='none'?` @ ${itemName(b)}`:''));L.push('Ability: '+AB[b.ab][0]);
 if(cfg.lvl!==100)L.push('Level: '+cfg.lvl);if(b.shiny)L.push('Shiny: Yes');const row=(v,skip)=>v.map((x,i)=>x===skip?'':`${x} ${PS_ST[i]}`).filter(Boolean).join(' / '),ev=row(b.ev,0),iv=row(b.iv,31);
 if(ev)L.push('EVs: '+ev);const nt=natureName(b);if(nt)L.push(nt+' Nature');if(iv)L.push('IVs: '+iv);for(const m of b.mv)L.push('- '+MV[m].n);return L.join('\n')}).join('\n\n')+'\n'}
// Text into a team, like readTeamCode: {name,team,filled,notes} or null when it isn't a team. notes: what had to be left out.
function readPaste(text){const X=psIndex(),notes=[],team=[];let name='',m;const t=String(text||'').slice(0,20000).replace(/\r/g,'');if((m=t.match(/^===\s*(?:\[[^\]]*\]\s*)?(.*?)\s*===\s*$/m)))name=m[1].split('/').pop();
 const blocks=t.replace(/^===.*===\s*$/gm,'\n').split(/\n\s*\n/).map(b=>b.split('\n').map(l=>l.trim()).filter(Boolean)).filter(b=>b.length);let more=0;
 for(const b of blocks){let head=b[0],item='',g='',nick='';const at=head.lastIndexOf(' @ ');if(at>0){item=head.slice(at+3).trim();head=head.slice(0,at).trim()}
  if((m=head.match(/\s*\(([MFN])\)$/))){g=m[1];head=head.slice(0,m.index).trim()}
  let sp=null,asked=head;if((m=head.match(/^(.*)\(([^()]+)\)$/))){const x=psSpecies(m[2]);if(x){sp=x;nick=m[1].trim();asked=m[2].trim()}}sp??=psSpecies(head);
  const lines=b.slice(1),looks=item||lines.some(l=>/^(-|~)\s*\S|^(Ability|EVs|IVs|Level|Shiny|Tera Type):|Nature$/i.test(l));
  if(!sp){if(looks&&psKey(asked))notes.push(`${asked.slice(0,30)} isn’t in this game`);continue}if(!looks)continue;if(team.length>=6){more++;continue}
  let s=SP[sp.id];const label=()=>s.n,r={ev:[0,0,0,0,0,0],iv:[31,31,31,31,31,31],nat:[1,1],mv:[],it:'none'};
  if(!sp.exact)notes.push(`${asked.slice(0,30)} joins as ${s.n}`);
  if(item&&!/^\(?no item\)?$/i.test(item)){const k=X.it.get(psKey(item));if(k)r.it=k;else{const st=item.match(/ite(?: ([XYZ]))?$/i),mg=st&&(X.sp.get(psKey(s.n+'-Mega'+(st[1]?'-'+st[1]:''))));
    // Mega Evolutions are Pokémon of their own here, so a Mega Stone picks that Pokémon.
    if(mg!=null){notes.push(`${s.n} with ${item} joins as ${SP[mg].n}`);s=SP[mg]}else notes.push(`${label()}: ${item.slice(0,30)} isn’t in this game`)}}
  for(const l of lines){if((m=l.match(/^Ability:\s*(.+)$/i))){const k=(X.ab.get(psKey(m[1]))||[]).find(k=>s.abs.includes(k));if(k)r.ab=k;else if(!s.n.includes('-Mega'))notes.push(`${label()} can’t have ${m[1].slice(0,30)}`)}
   else if((m=l.match(/^(EVs|IVs):\s*(.+)$/i))){const to=m[1].toLowerCase()==='evs'?r.ev:r.iv,cap=to===r.ev?252:31;for(const p of m[2].split('/')){const q=p.trim().match(/^(\d+)\s+(\w+)/),i=q?PS_ST.findIndex(x=>x.toLowerCase()===q[2].toLowerCase()):-1;if(i>=0)to[i]=clamp(+q[1],0,cap)}}
   else if((m=l.match(/^(\w+)\s+Nature$/i))){const k=Object.keys(NATURES).find(n=>n.toLowerCase()===m[1].toLowerCase());if(k)r.nat=[...NATURES[k]]}
   else if(/^Shiny:\s*Yes/i.test(l))r.shiny=true;
   else if((m=l.match(/^[-~]\s*(.+)$/))&&r.mv.length<4){const id=X.mv.get(psKey(m[1].split('[')[0].split(' / ')[0]));if(id==null)notes.push(`${label()}: ${m[1].slice(0,30)} isn’t in this game`);else if(!s.learn.includes(id))notes.push(`${label()} can’t learn ${MV[id].n} here`);else if(!r.mv.includes(id))r.mv.push(id)}}
  if(!r.mv.length)notes.push(`${label()} gets its usual moves`);
  team.push(sanitizeBuild({pid:s.pid,...r,mv:r.mv,moveNums:r.mv.map(i=>MV[i].num),ab:r.ab||s.ab,g:g==='M'||g==='F'?g:undefined,...(nick?{nick}:{})}))}
 if(!team.length)return notes.length?{none:true,notes}:null;if(more)notes.push(`Only the first 6 Pokémon were read`);
 const filled=6-team.length;for(const d of DEF_TEAM()){if(team.length>=6)break;if(!team.some(x=>SP[x.sp].dex===SP[d.sp].dex))team.push(sanitizeBuild(d))}
 return{name:teamNameClean(name),team,filled,notes}}
