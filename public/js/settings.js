// Pokémon Rift: settings for this device (sound, music, vibration, text size), backup and restore, and the first-time guide.

// ---------- music ----------
// Two short pieces played live with the Web Audio API, written for this game: a calm one for the pages and a driving one for battles.
// Nothing runs while music is off, the volume is 0 or the app is in the background.
const MUSIC={on:ls.get('music',false)===true,vol:clamp(+ls.get('musicVol',50)||0,0,100),timer:null,tune:null,i:0,at:0,out:null};
const TUNES={
 // bpm; bass and chord roots per bar (semitones from A2); lead: notes per eighth, null = rest
 calm:{bpm:84,bars:[[0,3,7],[-4,0,3],[3,7,10],[-2,2,5]],lead:[12,null,15,null,19,null,15,null,20,null,15,null,12,null,null,null,15,null,19,null,22,null,19,null,17,null,14,null,10,null,null,null],arp:[0,2,1,2],w:'triangle',drums:false},
 battle:{bpm:148,bars:[[0,3,7],[0,3,7],[-4,0,3],[-2,2,5],[0,3,7],[3,7,10],[5,8,12],[7,11,14]],lead:[12,null,12,15,null,12,19,null,17,null,15,17,null,15,12,null,20,null,19,15,null,12,15,null,14,null,17,14,null,10,14,null,12,null,12,15,null,19,24,null,22,null,19,22,null,19,15,null,20,null,17,20,null,24,20,null,23,null,19,23,null,26,23,null],arp:[0,1,2,1],w:'square',drums:true}};
function musicStep(){const ac=FEEL.ac,T=TUNES[MUSIC.tune];if(!ac||!T||!MUSIC.out)return;const e=30/T.bpm,hz=n=>110*2**(n/12);
 // Notes are written a little ahead of time, so a busy moment on screen doesn't make the music stumble.
 if(MUSIC.at<ac.currentTime)MUSIC.at=ac.currentTime+.06;
 while(MUSIC.at<ac.currentTime+.5){const at=MUSIC.at-ac.currentTime,i=MUSIC.i++,bar=T.bars[Math.floor(i/8)%T.bars.length],o=MUSIC.out,k=i%8;
  try{if(k%2===0)fv(ac,o,{f:hz(bar[0]),w:'triangle',d:e*(T.drums?.9:3),v:.34,at,atk:.01});
   fv(ac,o,{f:hz(bar[T.arp[k%4]]+12),w:'sine',d:e*1.4,v:.13,at,atk:.012});
   const n=T.lead[i%T.lead.length];if(n!=null)fv(ac,o,{f:hz(n+12),w:T.w,d:e*(T.drums?1.1:2.4),v:T.w==='square'?.055:.13,at,atk:.015,flt:'lowpass',ff:2400});
   if(T.drums){if(k%4===0)fv(ac,o,{f:120,f2:42,d:.12,v:.4,at});if(k%4===2)fv(ac,o,{noise:1,flt:'highpass',ff:1800,d:.07,v:.14,at});fv(ac,o,{noise:1,flt:'highpass',ff:7000,d:.025,v:.05,at})}}catch{}
  MUSIC.at+=e}}
// Starts, changes or stops the music to fit where the player is.
function musicSync(){const want=MUSIC.on&&MUSIC.vol>0&&!document.hidden&&navigator.userActivation?.hasBeenActive!==false?(view==='battle'&&B?.live&&!B.replay?'battle':'calm'):null;
 if(!want){if(MUSIC.timer){clearInterval(MUSIC.timer);MUSIC.timer=null}if(MUSIC.out){try{MUSIC.out.disconnect()}catch{}MUSIC.out=null}MUSIC.tune=null;return}
 const ac=feelAudio();if(!ac)return;
 if(MUSIC.tune!==want||!MUSIC.out){if(MUSIC.out)try{const o=MUSIC.out;o.gain.linearRampToValueAtTime(.0001,ac.currentTime+.3);setTimeout(()=>{try{o.disconnect()}catch{}},400)}catch{}
  MUSIC.out=ac.createGain();MUSIC.out.connect(ac.destination);MUSIC.tune=want;MUSIC.i=0;MUSIC.at=ac.currentTime+.15}
 MUSIC.out.gain.value=(MUSIC.vol/100)**1.6*.55;if(!MUSIC.timer)MUSIC.timer=setInterval(musicStep,150)}
function musicSet(on,vol=MUSIC.vol){MUSIC.on=!!on;MUSIC.vol=clamp(Math.round(vol),0,100);ls.set('music',MUSIC.on);ls.set('musicVol',MUSIC.vol);musicSync()}
if(typeof document!=='undefined'&&document.addEventListener){document.addEventListener('visibilitychange',musicSync);document.addEventListener('click',()=>{if(MUSIC.on&&!MUSIC.timer)musicSync()})}

// ---------- text size ----------
const TEXT_SIZES=[['1','Normal'],['1.12','Large'],['1.25','Largest']];
const textSize=()=>{const v=String(ls.get('textSize','1'));return TEXT_SIZES.some(x=>x[0]===v)?v:'1'};
function textApply(){const r=document.documentElement;if(r?.style?.setProperty)r.style.setProperty('--fs',textSize());if(r?.dataset)r.dataset.text=textSize()==='1'?'':'big'}

// ---------- backup ----------
// One file with everything this device keeps: teams, records, runs, badges and settings. Things that belong to a battle or cup
// going on right now stay out: they mean nothing on another phone.
const BK_KEYS={save:'o',teams:'o',tcteam:'a',profile:'o',friends:'',battles:'a',battlesOld:'',run:'o',tower:'o',daily:'o',quiz:'o',riftquiz:'o',rivalMem:'o',ghosts:'',trophies:'a',badges:'o',guestTag:'',feelBuzz:'b',feelSound2:'b',feelVol:'n',music:'b',musicVol:'n',textSize:'s',guided:''};
const bkKind=v=>Array.isArray(v)?'a':v===null?'x':({object:'o',boolean:'b',number:'n',string:'s'})[typeof v]||'x';
function backupText(){const data={};for(const k of Object.keys(BK_KEYS)){const v=ls.get(k,undefined);if(v!==undefined)data[k]=v}return JSON.stringify({app:'pokemon-rift',v:1,at:Date.now(),data})}
// Reads a backup file. Unknown entries are left out; anything of the wrong kind makes the file unusable, so nothing is half restored.
function backupRead(text){let o;try{o=JSON.parse(text)}catch{return{err:'This is not a Pokémon Rift backup.'}}
 if(o?.app!=='pokemon-rift'||!o.data||typeof o.data!=='object'||Array.isArray(o.data))return{err:'This is not a Pokémon Rift backup.'};if(o.v!==1)return{err:'This backup comes from a newer version of the game. Update the game first.'};
 const data={};for(const k of Object.keys(BK_KEYS)){if(!Object.hasOwn(o.data,k))continue;const v=o.data[k],need=BK_KEYS[k];if(need&&bkKind(v)!==need)return{err:'This backup is damaged, so nothing was changed.'};data[k]=v}
 if(!Object.keys(data).length)return{err:'This backup is empty.'};return{at:+o.at||0,data}}
// Everything goes in, or everything stays as it was (a phone can run out of space half-way).
// check: tries the restored data out; if a page can't be drawn from it, everything goes back too (the answer is then 'bad').
function backupApply(data,check){const old=new Map(Object.keys(BK_KEYS).map(k=>[k,localStorage.getItem('ca6_'+k)])),put=(k,v)=>v==null?localStorage.removeItem('ca6_'+k):localStorage.setItem('ca6_'+k,v);
 // This device keeps its own id, so an old and a new phone on the same Wi-Fi still see each other as two players.
 if(data.profile)data={...data,profile:{...data.profile,id:ME.id}};
 try{for(const k of old.keys())put(k,null);for(const k of Object.keys(data))put(k,JSON.stringify(data[k]));if(check)try{check()}catch(e){console.warn('backup check',e);const x=Error('bad');x.bad=1;throw x}return true}catch(e){try{for(const k of old.keys())put(k,null);for(const[k,v]of old)put(k,v)}catch{}return e.bad?'bad':false}}
const backupTry=()=>{myStats();myHistory();publicMe();homeV();runV();towerV();rivalsV();badgesV();bdgData();dStreak();if(Array.isArray(ls.get('teams',null)?.list))ls.get('teams').list.forEach(x=>restoreTeam(x?.rows))};
const bkSummary=d=>{const l=[],n=(v,a,b)=>v&&l.push(`${v} ${v===1?a:b}`);n(Array.isArray(d.teams?.list)?d.teams.list.length:0,'saved team','saved teams');n(d.battles?.length,'battle in the record','battles in the record');n(d.badges?.got&&typeof d.badges.got==='object'?Object.keys(d.badges.got).length:0,'badge','badges');if(d.tower?.best)l.push('best Tower floor '+(d.tower.best|0));if(d.run?.best)l.push('best Rift Run '+(d.run.best|0)+'/7');return l};
const setMsg=(t,bad)=>{const e=$('#setMsg');if(e){e.textContent=t;e.classList.toggle('bad',!!bad)}};
async function backupSave(){const text=backupText(),d=new Date(),name=`pokemon-rift-backup-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.json`;
 const N_=window.Capacitor?.isNativePlatform?.()&&window.Capacitor.Plugins?.Nearby;
 try{if(N_){const r=await N_.saveFile({name,text});setMsg(r?.saved?'Backup saved. Keep the file somewhere safe, such as your cloud drive.':'Nothing was saved.');return}
  const u=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);setMsg('Backup saved to your downloads.')}
 catch(e){console.error('backup',e);setMsg('The backup could not be saved. Check the free space and try again.',true)}}
async function backupLoad(file){if(!file)return;if(file.size>20e6)return setMsg('This file is too big to be a backup.',true);let text;try{text=await file.text()}catch{return setMsg('The file could not be read.',true)}
 const r=backupRead(text);if(r.err)return setMsg(r.err,true);if(B?.live)return setMsg('Finish your battle first, then restore.',true);
 const has=bkSummary(r.data);if(!await askYesNo('Restore this backup?',`Saved ${r.at?new Date(r.at).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'at an unknown time'}${has.length?': '+has.join(', '):''}. It replaces everything on this device now.`,'Restore','danger'))return;
 const did=backupApply(r.data,backupTry);if(did==='bad')return setMsg('This backup is damaged, so nothing was changed.',true);
 if(!did)return setMsg('There is not enough space to restore. Nothing was changed.',true);location.reload()}

// ---------- the page ----------
function settingsV(){const row=(k,b,s,on)=>`<label class="ruleRow"><span><b>${b}</b>${s?`<small>${s}</small>`:''}</span><input type="checkbox" class="switch" data-set="${k}" ${on?'checked':''}></label>`;
 const vol=(k,b,v,on)=>`<label class="setVol${on?'':' off'}"><span>${b}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${k}" ${on?'':'disabled'}><b id="vol-${k}">${v}%</b></label>`;
 return `<div class="morePage setPage"><div class="tgHead"><div>${moreBack()}<h2>Settings</h2></div></div>
 <div class="setGrid">
 <section class="card setCard"><h3>Sound</h3>${row('sound','Hit sounds','Each type sounds different',FEEL.sound)}${vol('sound','Sound volume',FEEL.vol,FEEL.sound)}${row('music','Music','Calm on the pages, faster in battle',MUSIC.on)}${vol('music','Music volume',MUSIC.vol,MUSIC.on)}${row('buzz','Vibration','Critical hits and knockouts',FEEL.buzz)}</section>
 <section class="card setCard"><h3>Text size</h3><div class="seg" role="group" aria-label="Text size">${TEXT_SIZES.map(([v,n])=>`<button type="button" data-text="${v}" aria-pressed="${textSize()===v}" class="${textSize()===v?'on':''}">${n}</button>`).join('')}</div><p class="setSample">Thunderbolt is super effective against Gyarados.</p></section>
 <section class="card setCard"><h3>Backup</h3><p class="mute sm">Your teams, records, runs and badges are kept only on this device. Save a copy before you change phones or remove the game.</p><div class="setBtns"><button type="button" class="pri" id="bkSave">${icon('down')}Save a backup</button><button type="button" id="bkOpen">${icon('undo')}Restore a backup</button></div><input type="file" id="bkFile" accept="application/json,.json" hidden><p id="setMsg" class="setMsg" role="status"></p></section>
 <section class="card setCard"><h3>Help</h3><div class="setBtns"><button type="button" id="setGuide">${icon('quiz')}How to play</button><button type="button" id="setBook">${icon('book')}Battle guide</button><button type="button" data-go2="rules">${icon('rules')}Battle rules</button></div></section>
 </div></div>`}
function bindSettings(){document.querySelectorAll('[data-set]').forEach(e=>e.onchange=()=>{const k=e.dataset.set;if(k==='music')musicSet(e.checked);else{feelSet(k,e.checked);if(k==='buzz'&&e.checked)feelBuzz(40)}
  const r=document.querySelector(`[data-vol="${k}"]`);if(r){r.disabled=!e.checked;r.closest('.setVol').classList.toggle('off',!e.checked)}});
 document.querySelectorAll('[data-vol]').forEach(e=>{const k=e.dataset.vol;e.oninput=()=>{$('#vol-'+k).textContent=e.value+'%';if(k==='music')musicSet(MUSIC.on,+e.value);else feelVol(+e.value)};if(k==='sound')e.onchange=()=>feelHit(0,false,1,true)});
 document.querySelectorAll('[data-text]').forEach(e=>e.onclick=()=>{ls.set('textSize',e.dataset.text);textApply();document.querySelectorAll('[data-text]').forEach(x=>{const on=x===e;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})});
 $('#bkSave').onclick=backupSave;$('#bkOpen').onclick=()=>$('#bkFile').click();$('#bkFile').onchange=e=>{const f=e.target.files?.[0];e.target.value='';backupLoad(f)};$('#setBook').onclick=()=>openMode('book');$('#setGuide').onclick=()=>guideOpen()}

// ---------- first-time guide ----------
const GUIDE=[
 ['swords','Knock out the other team','Each turn, pick a move or switch Pokémon. The faster Pokémon usually goes first. You win when every rival Pokémon has fainted.'],
 ['sparkle','Types decide battles','Water beats Fire, Fire beats Grass, Grass beats Water. Every move button shows it: 2× hits hard, ½× is weak, 0× does nothing.'],
 ['search','Hold for details','Press and hold any move, Pokémon, item or arena to read what it does. On a computer, right-click.'],
 ['arena','The battlefield shifts','The arena changes every few turns. Its weather and terrain help some types, so read the line at the top and plan ahead.'],
 ['trophy','Plenty to do','Try the Daily Rift puzzle, start a Rift Run or climb the Rift Tower. Badges and settings are under More.']];
function guideOpen(i=0){const[ic,h,t]=GUIDE[i],end=i===GUIDE.length-1;ls.set('guided',1);MPEEK=false;
 modal(`<div class="guide"><span class="guideIco">${icon(ic)}</span><h3>${h}</h3><p>${t}</p><div class="guideDots" aria-label="Step ${i+1} of ${GUIDE.length}">${GUIDE.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</div><div class="row askRow">${i?'<button id="gBack">Back</button>':'<button id="mclose">Skip</button>'}<button class="pri" id="gNext">${end?'Let’s play':'Next'}</button></div></div>`,()=>{
  $('#gNext').onclick=()=>end?closeModal():guideOpen(i+1);if(i)$('#gBack').onclick=()=>guideOpen(i-1);$('#gNext').focus()})}
// Only for someone new: no saved team or battle, and not shown before.
const guideDue=()=>!ls.get('guided',0)&&!ls.get('save',null)&&!myBattles().length;
