// Pokémon Rift: saved teams. Any number of named teams stay on this device.
// The primary team is the one you battle with and edit on the Team page (the `team` the rest of the game uses).
// The secondary team is your backup: one tap on the Team page swaps it with the primary.
// Loaded as a classic script after online.js (it needs storedTeam, restoreTeam and the loaded team).
const TEAMS_MAX=24;
const teamRows=builds=>JSON.parse(JSON.stringify(storedTeam(builds)));
const teamNameClean=n=>String(n??'').replace(/\s+/g,' ').trim().slice(0,20);
const TEAMS=(()=>{let t=ls.get('teams',null);
 const list=t&&typeof t==='object'&&Array.isArray(t.list)?t.list.filter(x=>x&&typeof x.id==='string'&&Array.isArray(x.rows)&&x.rows.length===6).slice(0,TEAMS_MAX).map(x=>({id:x.id.slice(0,12),name:teamNameClean(x.name)||'Team',rows:x.rows})):[];
 if(!list.length)list.push({id:hex(4),name:'My team',rows:teamRows(team)});
 const pri=list.some(x=>x.id===t?.pri)?t.pri:list[0].id,sec=t?.sec!==pri&&list.some(x=>x.id===t?.sec)?t.sec:null;
 // The team in use was damaged or missing: the copy in this list is the good one, so it comes back instead of being written over.
 const p=list.find(x=>x.id===pri);if(!saveTeamOK&&t?.list)team=restoreTeam(p.rows);p.rows=teamRows(team);
 return {list,pri,sec}})();
const teamById=id=>TEAMS.list.find(x=>x.id===id);
const priTeam=()=>teamById(TEAMS.pri),secTeam=()=>TEAMS.sec?teamById(TEAMS.sec):null;
function teamsStore(){ls.set('teams',TEAMS)}
// Called on every save: the primary entry follows the team being edited.
function teamsSync(){try{const p=priTeam();if(p)p.rows=teamRows(team);teamsStore()}catch{}}
function teamFreeName(base='Team'){const has=new Set(TEAMS.list.map(x=>x.name.toLowerCase()));for(let n=TEAMS.list.length+1;;n++){const s=`${base} ${n}`;if(!has.has(s.toLowerCase()))return s}}
function teamBusy(){if(!B?.live)return false;modal(`<h3>Battle in progress</h3><p>Finish the battle before changing your team.</p><button id="mclose">OK</button>`);return true}

// Make a saved team the primary one. The team it replaces stays saved; if the new one was the secondary, they trade places.
function useTeam(id){const x=teamById(id);if(!x||id===TEAMS.pri||teamBusy())return false;teamsSync();
 const old=TEAMS.pri;team=restoreTeam(x.rows);TEAMS.pri=id;if(TEAMS.sec===id)TEAMS.sec=old;sel=0;teamHist=[];teamsStore();commitTeam();return true}
function swapSecondary(){const s=secTeam();if(s)useTeam(s.id)}
function addTeam(builds,name,primary=false){if(TEAMS.list.length>=TEAMS_MAX){modal(`<h3>Too many teams</h3><p>You can keep up to ${TEAMS_MAX} teams. Delete one first.</p><button id="mclose">OK</button>`);return null}
 const x={id:hex(4),name:teamNameClean(name)||teamFreeName(),rows:teamRows(builds)};TEAMS.list.push(x);teamsStore();if(primary&&!B?.live)useTeam(x.id);return x}
// A new team that was meant to be used at once, while a battle is going on: it is saved, and says what to do next.
function teamWaits(x){if(TEAMS.pri===x.id)return false;closeAllModals();
 modal(`<h3>${esc(x.name)} is saved</h3><p>You can’t change your team during a battle. When it is over, open My teams to use this one.</p><button id="mclose">OK</button>`);return true}
function renameTeam(id,name){const x=teamById(id),n=teamNameClean(name);if(x&&n){x.name=n;teamsStore()}}
function deleteTeam(id){if(id===TEAMS.pri)return;TEAMS.list=TEAMS.list.filter(x=>x.id!==id);if(TEAMS.sec===id)TEAMS.sec=null;teamsStore()}
function markSecondary(id){if(id===TEAMS.pri)return;TEAMS.sec=TEAMS.sec===id?null:id;teamsStore()}
const teamBuilds=x=>x.id===TEAMS.pri?team:restoreTeam(x.rows);
const teamBadge=id=>id===TEAMS.pri?'<span class="teamTag pri">Primary</span>':id===TEAMS.sec?'<span class="teamTag sec">Secondary</span>':'';

// The bar on the Team page: which team this is, the list of teams, and the swap to the secondary.
function teamBarV(){const p=priTeam(),s=secTeam();
 return `<div class="teamBar"><button type="button" class="teamPick" id="teamsBtn" aria-label="My teams. Primary: ${esc(p.name)}">${icon('list')}<b>${esc(p.name)}</b><span class="teamTag pri">Primary</span></button>${s?`<button type="button" class="teamSec" id="teamSec" aria-label="Switch to ${esc(s.name)}" title="Switch to ${esc(s.name)}">${icon('swap')}<b>${esc(s.name)}</b><span class="teamTag sec">Secondary</span></button>`:''}<button type="button" class="iconBtn teamShareB" id="teamShare" aria-label="Share ${esc(p.name)}" title="Share team">${icon('qr')}</button></div>`}
function bindTeamBar(){const b=$('#teamsBtn');if(b)b.onclick=teamsModal;const s=$('#teamSec');if(s)s.onclick=swapSecondary;const q=$('#teamShare');if(q)q.onclick=()=>shareTeam(team,priTeam().name)}

// The list of teams: primary first, then the secondary, then the rest as they were made.
function teamsModal(){const order=[priTeam(),secTeam(),...TEAMS.list.filter(x=>x.id!==TEAMS.pri&&x.id!==TEAMS.sec)].filter(Boolean);
 modal(`<div class="sectionHead sheetHead"><h2 class="teamsH">My teams<small>${TEAMS.list.length} of ${TEAMS_MAX}</small></h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="teamList">${order.map(x=>`<button type="button" class="teamRow${x.id===TEAMS.pri?' on':''}" data-teamrow="${x.id}"><span class="teamRowName"><b>${esc(x.name)}</b>${teamBadge(x.id)}</span><span class="teamRowMons">${teamBuilds(x).map(b=>sprite(b,false)).join('')}</span></button>`).join('')}</div>
 <div class="teamListTools"><button type="button" id="teamNew" ${TEAMS.list.length>=TEAMS_MAX?'disabled':''}>${icon('plus')}<span>New team</span></button><button type="button" id="teamImp" ${TEAMS.list.length>=TEAMS_MAX?'disabled':''}>${icon('qr')}<span>Add from code</span></button></div>`,()=>{
  $('#teamImp').onclick=()=>{MPEEK=true;try{importTeam()}finally{MPEEK=false}};
  $('#modalc').querySelectorAll('[data-teamrow]').forEach(b=>b.onclick=()=>teamMenu(b.dataset.teamrow));
  $('#teamNew').onclick=async()=>{const r=await askTeamName('New team',teamFreeName(),[['use','Create and use','pri']],'Starts from the default team.');if(!r)return;const x=addTeam(DEF_TEAM(),r.name,true);if(!x)teamsModal();else if(!teamWaits(x))closeAllModals()}})}
// What can be done with one team. Opens over the list; closing it goes back to the list.
function teamMenu(id){const x=teamById(id);if(!x)return;const pri=id===TEAMS.pri,sec=id===TEAMS.sec;
 MPEEK=true;try{modal(`<h3 class="teamsH">${esc(x.name)}${teamBadge(id)}</h3><div class="teamRowMons big">${teamBuilds(x).map(b=>sprite(b,false)).join('')}</div>
 <div class="teamActs">${pri?'':`<button type="button" class="pri" data-ta="pri">${icon('flag')}<span>Set primary</span></button><button type="button" data-ta="sec">${icon('swap')}<span>${sec?'Not secondary':'Set secondary'}</span></button>`}
 <button type="button" data-ta="ren">${icon('edit')}<span>Rename</span></button><button type="button" data-ta="dup" ${TEAMS.list.length>=TEAMS_MAX?'disabled':''}>${icon('copy')}<span>Duplicate</span></button>
 <button type="button" data-ta="cov">${icon('shield')}<span>Coverage</span></button><button type="button" data-ta="share">${icon('qr')}<span>Share</span></button>${pri?'':`<button type="button" class="danger" data-ta="del">${icon('trash')}<span>Delete</span></button>`}</div>`,()=>{
  $('#modalc').querySelector('.teamActs').onclick=async e=>{const a=e.target.closest('[data-ta]')?.dataset.ta;if(!a)return;
   const back=()=>{closeAllModals();teamsModal()};
   if(a==='pri'){if(useTeam(id))closeAllModals();return}
   if(a==='sec'){markSecondary(id);back();render();return}
   if(a==='share'){MPEEK=true;try{shareTeam(teamBuilds(x),x.name)}finally{MPEEK=false}return}
   if(a==='ren'){const r=await askTeamName('Rename team',x.name,[['ok','Save','pri']]);if(r){renameTeam(id,r.name);back();render()}return}
   if(a==='dup'){addTeam(teamBuilds(x),teamNameClean(x.name.slice(0,15)+' copy'));back();return}
   if(a==='cov'){if(!pri)TCV.custom=teamBuilds(x).map(tcCopy);TCV.src=pri?'mine':'custom';TCV.out=null;tcSave();closeAllModals();openMode('team');return}
   if(a==='del'){if(await askYesNo(`Delete ${x.name}?`,'This team will be gone for good.','Delete','danger')){deleteTeam(id);teamsModal();render()}else teamsModal()}}})}
 finally{MPEEK=false}}
// A name box over the current window. Resolves {key,name}, or null when cancelled.
function askTeamName(title,value,buttons,note=''){return new Promise(res=>{let done=false;const end=v=>{if(done)return;done=true;res(v)};
 MPEEK=true;try{modal(`<h3>${esc(title)}</h3>${note?`<p class="mute sm">${esc(note)}</p>`:''}<label class="teamNameL"><span>Name</span><input id="teamNameIn" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(value)}"></label>
  <div class="row askRow teamNameRow"><button type="button" id="tnNo">Cancel</button>${buttons.map(([k,l,c])=>`<button type="button" class="${c||''}" data-tn="${k}">${esc(l)}</button>`).join('')}</div>`,()=>{
  const inp=$('#teamNameIn'),go_=k=>{const n=teamNameClean(inp.value);if(!n){inp.focus();return}end({key:k,name:n});closeModal()};
  $('#tnNo').onclick=()=>{end(null);closeModal()};$('#modalc').querySelectorAll('[data-tn]').forEach(b=>b.onclick=()=>go_(b.dataset.tn));
  inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();go_(buttons.at(-1)[0])}};setTimeout(()=>{inp.focus();inp.select()},30);
  const m=$('#modal'),watch=new MutationObserver(()=>{if(!m.classList.contains('on')||!$('#teamNameIn')){watch.disconnect();end(null)}});watch.observe(m,{attributes:true,childList:true,subtree:true})})}
 finally{MPEEK=false}})}
