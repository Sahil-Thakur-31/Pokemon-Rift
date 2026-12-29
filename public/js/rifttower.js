// Pokémon Rift: Rift Tower. An endless climb — one team, floor after floor of trainers, and nothing heals between
// fights: HP, status and PP all carry over. Pokémon that faint drop out; bring them back only with a boon. Pick a
// difficulty and a climbing perk at the start. Every 5th floor is a type-gym Specialist, every 7th an Elite Ace,
// every 10th a Guardian (two boons). Pick your lead each floor. Climb until your whole team has fainted.
// State in ls 'tower': {phase: none|perk|ready|boon|over, floor, diffMode, perk, perkOffer, team:[stored builds],
//  carry:[{hp,maxhp,status,slp,tox,pp}], fallen:[stored builds], foe:{name,title,c,boss,kind,ty,team}, boon, boonN,
//  reached, best, bestBy:{easy,normal,hard}, prevBest, runs, beaten, guardians, flawless, anyFaint, log, cv,
//  live:{bid, rec}: the floor battle being fought, with its record, so it carries on after the app was closed}
const towerGet=()=>{const t=ls.get('tower',null);return t&&typeof t==='object'?towerFix(t):{phase:'none',best:0,runs:0,log:[]}};
// Climbs from older versions counted HP at the level set in Rules, while floors are fought at level 100: scale it once.
function towerFix(r){if(r.cv===2||!Array.isArray(r.team)||!Array.isArray(r.carry))return r;r.cv=2;
 r.carry=r.team.map((b,i)=>{const f=towerFull(b),c=r.carry[i];return c?{...c,...towerScaleHp(c.hp,c.maxhp,f.maxhp)}:f;});towerSet(r);return r;}
const towerScaleHp=(hp,max,to)=>({hp:max===to?Math.max(1,Math.min(to,hp|0)):Math.max(1,Math.min(to,Math.round(hp/Math.max(1,max)*to)||1)),maxhp:to});
const towerSet=t=>ls.set('tower',t);
const towerRand=n=>Math.floor(Math.random()*n);
const TOWER_NAMES=['Ava','Bram','Cass','Dov','Esme','Finn','Gale','Hollis','Isa','Jax','Kerr','Lio','Mira','Noor','Opal','Pax','Quill','Rafe','Soren','Tove','Uma','Vero','Wyn','Xan','Yared','Zeph'];
const TOWER_TIERS=['Rookie','Challenger','Veteran','Elite','Ace','Expert','Master'];
const TOWER_DIFFS={easy:'Casual',normal:'Standard',hard:'Hard'};
// One bonus chosen for the whole climb. Each climb offers three of these at random.
const TOWER_PERKS=[
 {k:'medic',name:'Field Medic',sub:'Pick a boon after every floor, not every two',ic:'plus'},
 {k:'momentum',name:'Momentum',sub:'Your lead regains 12% HP after every win',ic:'sparkle'},
 {k:'warden',name:"Guardian's Grace",sub:'Clearing a Guardian fully heals your team',ic:'shield'},
 {k:'pact',name:'Team Spirit',sub:'When one faints, the rest recover 10% HP',ic:'userPlus'},
 {k:'lucky',name:'Lucky Charm',sub:'Revive boons always bring them back at full HP',ic:'trophy'},
 {k:'scout',name:'Scout',sub:"See each foe's whole team before you fight",ic:'star'}];
const towerPerkOffer=()=>{const p=TOWER_PERKS.map(x=>x.k),out=[];while(out.length<3&&p.length)out.push(p.splice(towerRand(p.length),1)[0]);return out;};
// A climber's rank, by their best floor ever.
const towerRank=f=>f>=30?'Rift Master':f>=22?'Tower Ace':f>=16?'Elite Climber':f>=11?'Tower Veteran':f>=6?'Tower Challenger':f>=1?'Rift Rookie':'Newcomer';
// The shape of a floor: team size, stat range, arena harshness, and its kind. Every 5th floor is a Specialist
// type-gym, every 7th an Elite, every 10th a Guardian (which takes precedence). Gentle early, tightens high up.
function towerScale(f,mode){mode=mode||(ls.get('tower',null)||{}).diffMode||'normal';
 const boss=f%10===0,specialist=!boss&&f>=5&&f%5===0,elite=!boss&&!specialist&&f>=7&&f%7===0;
 const hard=mode==='hard',easy=mode==='easy';
 const size=boss?6:Math.min(6,(elite?4:3)+Math.floor((f-1)/(hard?4:easy?6:5)));
 const base=Math.min(560,370+(f-1)*9)+(hard?45:easy?-35:0);
 const lo=boss?Math.min(620,460+f*3+(hard?30:easy?-30:0)):Math.max(300,Math.min(600,base+(elite?40:0))),hi=lo+(boss?120:110);
 const diff=boss||elite||f>=(hard?6:easy?12:10)?'hard':'normal';
 const every=f>=(hard?13:easy?18:16)?1:f>=(hard?9:easy?13:11)?2:3;
 const surge=boss||f>=(hard?8:easy?13:11),clearHz=f<(hard?11:easy?16:14),keepScreens=f<(hard?13:easy?18:16);
 const name=boss?'Tower Guardian':specialist?'Type Specialist':elite?'Ace Trainer':TOWER_TIERS[Math.min(TOWER_TIERS.length-1,Math.floor((f-1)/4))];
 const kind=boss?'guardian':specialist?'specialist':elite?'elite':'normal';
 return{boss,specialist,elite,kind,size,bst:[lo,hi],diff,every,surge,clearHz,keepScreens,name};}
// Of the species in a pool, a type shared by at least `size` of them (for a mono-type team), or -1 if none.
function towerTypeFor(pool,size){const cnt={};pool.forEach(s=>s.ty.forEach(t=>{cnt[t]=(cnt[t]||0)+1;}));
 const ok=Object.keys(cnt).filter(t=>cnt[t]>=size).map(Number);return ok.length?ok[towerRand(ok.length)]:-1;}
// The foe for a floor: a normal challenger, a mono-type Specialist (type gym), an Elite ace, or a Guardian.
function towerFoe(r){const f=r.floor,st=towerScale(f),mine=r.team.map(b=>SP[sanitizeBuild(b).sp].dex);
 const nm=()=>TOWER_NAMES[towerRand(TOWER_NAMES.length)];
 // The Guardian is the only trainer with a varied, mixed-type team.
 if(st.boss){const team=dressTeam(runPick(runPool(st.bst[0]-30,st.bst[1]+40,mine),st.size).map(s=>build(s.id)));
  return{name:'The Tower Guardian',title:`Keeper of Floor ${f}`,c:'#b46cff',boss:true,kind:'guardian',team:storedTeam(team)};}
 // Every other trainer specialises in a single type (Water Trainer, Fire Ace, Grass Specialist…).
 const pool=runPool(st.bst[0]-40,st.bst[1]+50,mine),t=towerTypeFor(pool,st.size);
 if(t>=0){const team=dressTeam(runPick(pool.filter(s=>s.ty.includes(t)),st.size).map(s=>build(s.id)));
  const name=st.specialist?`${TY[t]} Specialist`:st.elite?`${TY[t]} Ace`:`${TY[t]} Trainer`;
  const title=st.specialist?`Floor ${f} · type gym`:st.elite?`Floor ${f} · elite ace`:`${st.name} · Floor ${f}`;
  return{name,title,c:TC[t],boss:false,kind:st.kind,ty:t,team:storedTeam(team)};}
 // Rare fallback when no single type has enough members in range: a mixed team.
 const team=dressTeam(runPick(pool,st.size).map(s=>build(s.id)));
 return{name:`${st.name} ${nm()}`,title:`Floor ${f}`,c:'#89a6ff',boss:false,kind:st.kind,team:storedTeam(team)};}
const towerLive=()=>B?.live&&B.mode?.k==='tower';
// A floor battle that was going when the app closed.
const towerPaused=r=>r.phase==='ready'&&!towerLive()&&!!r.live?.rec?.acts;
// Full-HP condition for a fresh build. Every floor is fought at level 100, whatever the Rules say.
// With "Official stats only" on, edited stats don't count here either, as in the battle itself.
function towerFull(b){const x=sanitizeBuild(b);if(cfg.std)x.bs=[...SP[x.sp].bs];const m=mkMon(x,100);return{hp:m.maxhp,maxhp:m.maxhp,status:null,slp:0,tox:0,pp:m.pp.slice()};}
// What a Pokémon takes to the next floor. A form or Transform it ended the battle in is undone: its own HP scale and its own moves' PP.
function towerCond(b,m){return{...towerScaleHp(m.hp,m.maxhp,towerFull(b).maxhp),status:m.status||null,slp:m.slp|0,tox:m.tox|0,pp:(m.original?.pp||m.pp||[]).slice()};}
// Record the highest floor reached, overall and per difficulty.
function towerMark(r,f){r.best=Math.max(r.best||0,f);r.bestBy=r.bestBy||{};const dm=r.diffMode||'normal';r.bestBy[dm]=Math.max(r.bestBy[dm]||0,f);}
function towerStart(){if(towerLive()){view='battle';render();return}
 let roster=team.filter(b=>spAllowed(SP[b.sp],cfg.ban)).slice(0,6);
 if(!roster.length)roster=randomParty([]).slice(0,6);
 const t0=towerGet(),teamB=storedTeam(roster.map(b=>sanitizeBuild(b)));
 towerSet({...t0,phase:'perk',floor:1,reached:0,cv:2,team:teamB,carry:teamB.map(towerFull),fallen:[],foe:null,boon:null,live:null,
  perk:null,perkOffer:towerPerkOffer(),boonN:0,beaten:0,guardians:0,flawless:0,anyFaint:false,prevBest:t0.best||0,justLost:[]});
 render();}
// The perk chosen at the start of a climb, then on to floor 1.
function towerPerk(k){const r=towerGet();if(r.phase!=='perk')return;
 r.perk=k;r.phase='ready';r.floor=1;r.foe=towerFoe(r);towerSet(r);render();}
// Difficulty is chosen before a climb starts and remembered for next time.
function towerSetDiff(k){if(!TOWER_DIFFS[k])return;const r=towerGet();if(r.phase&&r.phase!=='none'&&r.phase!=='over')return;r.diffMode=k;towerSet(r);render();}
// Choose which Pokémon leads the next floor (send it out first). Only between fights.
function towerSetLead(i){const r=towerGet();if(r.phase!=='ready'||towerLive()||towerPaused(r)||!r.team||i<=0||i>=r.team.length)return;
 const t=r.team.splice(i,1)[0];r.team.unshift(t);
 if(r.carry){const c=r.carry.splice(i,1)[0];r.carry.unshift(c);}
 towerSet(r);render();}
function towerBattle(){if(towerLive()){view='battle';render();return}const r=towerGet();if(r.phase!=='ready'||!r.team?.length)return;
 if(!r.foe){r.foe=towerFoe(r);towerSet(r);}
 r.reached=Math.max(r.reached||0,r.floor);towerMark(r,r.floor);towerSet(r);
 // A floor battle that was going when the app closed carries on from its last turn (or counts, if that turn ended it).
 if(r.live?.rec&&!RECORD_OK(r.live.rec.v)){r.live=null;towerSet(r);modal('<h3>Battle restarts</h3><p>The game was updated while this floor was paused, so the battle starts again from the beginning. Your team is as it was.</p><button id="mclose">OK</button>');}
 if(r.live?.bid&&r.live.rec?.acts){let sv;try{sv=soloBuild(r.live.rec);}catch{sv=null;}
  if(sv)return towerFight(r,sv,r.live);}
 return towerFight(r,null,null);}
// The HP carried, on today's scale (the "Official stats only" rule can change between floors).
const towerCarry=r=>r.team.map((b,i)=>{const c=r.carry?.[i],f=towerFull(b);return!c?f:c.maxhp===f.maxhp?c:{...c,...towerScaleHp(c.hp,c.maxhp,f.maxhp)}});
function towerFight(r,sv,live){const state=sv?.state,st=towerScale(r.floor),foe=r.foe,mine=r.team.map(sanitizeBuild),bid=live?.bid||Date.now();if(!live){r.live={bid};towerSet(r);}
 const keep=()=>{const x=towerGet();if(x.phase==='ready'&&x.live?.bid===bid&&B?.rec){x.live={bid,rec:B.rec};towerSet(x);}};
 startBattle({mine,foe:foe.team.map(sanitizeBuild),name:foe.name,...sv,carry:sv?null:towerCarry(r),
  cfg:{fmt:1,size:6,ban:[],bag:0,lvl:100,rotate:true,every:st.every,surge:st.surge,clearHz:st.clearHz,keepScreens:st.keepScreens,diff:st.diff,pool:FIELDS.map((_,i)=>i)},
  intro:state?`Rift Tower, floor ${r.floor}: back to your battle with ${foe.name}.`:`Rift Tower, floor ${r.floor}${st.boss?' — a Guardian blocks the climb':st.specialist?' — a type gym':st.elite?' — an elite trainer':''}: ${foe.name}${foe.title?', '+foe.title+',':''} stands in your way! Nothing has healed since your last fight.`,
  mode:{k:'tower',ok:()=>{const x=towerGet();return x.phase==='ready'&&x.live?.bid===bid},
   label:`Rift Tower · Floor ${r.floor}`,
   get againLabel(){const x=towerGet().phase;return x==='boon'?'Choose a boon':x==='over'?'New climb':'Next floor';},
   start:keep,step:keep,
   end:S=>towerAfter(S,bid),again:()=>openMode('tower'),
   endHTML:S=>{const x=towerGet();return `<p class="runEnd">${icon('tower')}${x.phase==='over'?x.spent?`Floor ${x.floor} cleared, but nobody is left to climb on.`:`Your climb ends on floor ${x.reached}.`:x.phase==='boon'?`Floor ${x.floor} cleared! Claim a boon.`:`Floor ${x.floor} cleared — on to floor ${x.floor+1}.`}${x.justLost?.length?` <span class="mute">Fainted: ${x.justLost.map(esc).join(', ')}</span>`:''}</p>`;}}});}
function towerAfter(S,bid){const r=towerGet();if(r.phase!=='ready'||!bid||r.live?.bid!==bid)return;r.live=null;
 const st=towerScale(r.floor),side=S.sides[0].team,keep=[],carry=[],fell=[],justLost=[];
 r.team.forEach((b,i)=>{const m=side[i];if(m&&(m.fainted||m.ffd)){fell.push(b);justLost.push(sanitizeBuild(b).nick);}
  else if(m){keep.push(b);carry.push(towerCond(b,m));}
  else{keep.push(b);carry.push(r.carry?.[i]||towerFull(b));}});
 r.team=keep;r.carry=carry;r.fallen=[...(r.fallen||[]),...fell];r.justLost=justLost;
 // A floor won while the last climber went down still counts, but nobody is left to climb on.
 const win=S.winner===0;r.spent=win&&!keep.length;
 if(win){r.beaten=(r.beaten||0)+1;if(st.boss)r.guardians=(r.guardians||0)+1}
 if(r.spent){r.anyFaint=true;towerMark(r,r.floor+1)}
 if(win&&keep.length){
  if(fell.length)r.anyFaint=true;else r.flawless=(r.flawless||0)+1;
  if(r.perk==='pact'&&fell.length)for(let i=0;i<carry.length;i++)carry[i]={...carry[i],hp:Math.min(carry[i].maxhp,(carry[i].hp|0)+Math.floor(carry[i].maxhp*.1))};
  if(r.perk==='momentum'&&carry.length)carry[0]={...carry[0],hp:Math.min(carry[0].maxhp,(carry[0].hp|0)+Math.floor(carry[0].maxhp*.12))};
  if(r.perk==='warden'&&st.boss)for(let i=0;i<carry.length;i++)carry[i]={...carry[i],hp:carry[i].maxhp,status:null,slp:0,tox:0};
  towerMark(r,r.floor+1);
  const cad=r.perk==='medic'?1:2;
  if(st.boss||st.specialist||st.elite||r.floor%cad===0){r.phase='boon';r.boonN=st.boss?2:1;r.boon=towerBoons(r);}
  else{r.floor++;r.foe=towerFoe(r);r.phase='ready';}}
 else{const f=r.floor+(r.spent?1:0);r.phase='over';r.climbDiff=r.diffMode||'normal';r.reached=Math.max(r.reached||0,f);r.runs=(r.runs||0)+1;r.log=[...(r.log||[]),f].slice(-8);}
 towerSet(r);}
// The boons offered at a rest stop. Field potion always; Guardians always offer Full recovery; the revive slot
// brings a fallen Pokémon back when there's room; the rest fill from a varied pool.
function towerBoons(r){const boss=towerScale(r.floor).boss;
 const canRev=(r.fallen||[]).length&&r.team.length<6,hurt=(r.carry||[]).some(c=>c.hp<c.maxhp);
 const heal={k:'heal',name:'Field potion',sub:'Restore half HP to every Pokémon',ic:'plus'};
 const full={k:'full',name:'Full recovery',sub:'Heal the whole team to full and cure status',ic:'shield'};
 const pool=[{k:'rest',name:'Short rest',sub:'Refill all PP and cure every status',ic:'sparkle'},
  {k:'herb',name:'Herbal brew',sub:'Cure status and heal 30% to the team',ic:'plus'}];
 if(!boss)pool.push(full);
 if(hurt)pool.push({k:'mend',name:'Energy root',sub:'Fully heal your most-hurt Pokémon',ic:'plus'});
 const out=[heal];
 if(boss)out.push(full);
 if(canRev)out.push((r.perk==='lucky'||Math.random()<.5)?{k:'rally',name:'Rally cry',sub:'Revive a fainted Pokémon at full HP',ic:'trophy'}
  :{k:'revive',name:'Second wind',sub:'Revive a fainted Pokémon at half HP',ic:'userPlus'});
 while(out.length<3&&pool.length)out.push(pool.splice(towerRand(pool.length),1)[0]);
 return out.slice(0,3);}
function towerAdvance(r){r.floor++;r.foe=towerFoe(r);r.phase='ready';r.boon=null;r.boonN=0;r.justLost=[];towerSet(r);render();}
// After a boon is claimed: at a Guardian you claim two, one at a time, before climbing on.
function towerClaim(r){r.boonN=(r.boonN||1)-1;if(r.boonN>0){r.boon=towerBoons(r);r.phase='boon';towerSet(r);render();}else towerAdvance(r);}
function towerBoon(k){const r=towerGet();if(r.phase!=='boon')return;
 if(k==='heal'){r.carry=r.carry.map(c=>({...c,hp:Math.min(c.maxhp,(c.hp|0)+Math.floor(c.maxhp*.5))}));towerClaim(r);}
 else if(k==='herb'){r.carry=r.carry.map(c=>({...c,hp:Math.min(c.maxhp,(c.hp|0)+Math.floor(c.maxhp*.3)),status:null,slp:0,tox:0}));towerClaim(r);}
 else if(k==='rest'){r.carry=r.carry.map((c,i)=>({...c,status:null,slp:0,tox:0,pp:towerFull(r.team[i]).pp}));towerClaim(r);}
 else if(k==='full'){r.carry=r.carry.map(c=>({...c,hp:c.maxhp,status:null,slp:0,tox:0}));towerClaim(r);}
 else if(k==='mend'){let bi=-1,lo=2;(r.carry||[]).forEach((c,i)=>{const fr=c.hp/c.maxhp;if(fr<lo){lo=fr;bi=i;}});
  if(bi>=0)r.carry[bi]={...r.carry[bi],hp:r.carry[bi].maxhp,status:null,slp:0,tox:0};towerClaim(r);}
 else if(k==='revive')towerDoRevive(.5);
 else if(k==='rally')towerDoRevive(1);}
function towerDoRevive(frac){const r=towerGet(),fallen=r.fallen||[];if(!fallen.length||r.team.length>=6){towerClaim(r);return;}
 if(fallen.length===1){towerRevive(0,frac);return;}
 modal(`<h3>Bring who back?</h3><p class="mute">They return at ${frac>=1?'full':'half'} HP.</p><div class="runSwap">${fallen.map((b,j)=>{const m=sanitizeBuild(b);return `<button type="button" data-rev="${j}">${sprite(m,true)}<b>${esc(m.nick)}</b></button>`;}).join('')}</div><button id="mclose">Cancel</button>`,
  ()=>document.querySelectorAll('[data-rev]').forEach(x=>x.onclick=()=>{closeModal();towerRevive(+x.dataset.rev,frac);}));}
function towerRevive(j,frac=.5){const r=towerGet(),fallen=r.fallen||[],b=fallen[j];if(!b){towerClaim(r);return;}
 const full=towerFull(b),hp=frac>=1?full.maxhp:Math.max(1,Math.floor(full.maxhp*frac));
 r.team=[...r.team,b];r.carry=[...r.carry,{...full,hp}];r.fallen=fallen.filter((_,i)=>i!==j);towerClaim(r);}
function towerQuit(){askYesNo('Leave the climb?','Your progress in this climb is lost.','Leave','danger').then(y=>{if(!y)return;
 if(towerLive()){B.mode.end=null;forfeit(B.me);B.live=false;B=null;}
 const r=towerGet();if(r.phase==='ready'||r.phase==='boon'){r.runs=(r.runs||0)+1;r.log=[...(r.log||[]),r.floor].slice(-8);}
 r.phase='none';r.live=null;towerSet(r);render();});}
// A team member with a live HP bar reflecting what it carries into the next fight. The lead goes out first;
// on the ready screen any other member can be tapped to lead instead.
function towerMon(b,c,i,canLead){const m=sanitizeBuild(b),pct=c?Math.max(0,Math.min(100,Math.round(c.hp/c.maxhp*100))):100,
 col=pct>50?'#2fbf4e':pct>20?'#e7a500':'#dc3c3d',st=c&&c.status?c.status.toUpperCase().slice(0,3):'';
 const btn=canLead&&i>0?`<button type="button" class="twLead" data-lead="${i}" aria-label="Lead with ${esc(m.nick)}" title="Send ${esc(m.nick)} out first">${icon('up')}</button>`:'';
 const tag=i===0?`<span class="twLeadTag">👑 Lead</span>`:'';
 return `<div class="runMon twMon${i===0?' isLead':''}" data-info="${infoB(m)}">${btn}<span class="runPic"${tapInfo(m.nick)}>${sprite(m,true)}</span><b>${esc(m.nick)}</b>
  <span class="chips">${m.ty.map(t=>tchip(t)).join('')}</span>
  <span class="twHpBar"><i style="width:${pct}%;background:${col}"></i></span>
  <small class="twHpTx">${pct}%${st?` · <span class="twSt">${st}</span>`:''}</small>${tag}</div>`;}
const towerPauseTurn=r=>{try{return rpStateAt(r.live.rec,r.live.rec.acts.length).turn;}catch{return 1;}};
// A one-line look ahead to the next floor and the next Guardian.
function towerNextLine(r){const f=r.floor,ng=(Math.floor(f/10)+1)*10,ns=towerScale(f+1);
 const label=ns.boss?'a Guardian':ns.specialist?'a type gym':ns.elite?'an Elite Ace':'a challenger';
 return `<p class="twNext">${icon('up')}Up next: ${label}${ns.boss?'':` · Guardian on floor ${ng}`}</p>`;}
// The difficulty buttons: before a climb, and on the page shown when one ends.
function towerDiffPick(r){const dm=r.diffMode||'normal';
 return `<div class="twDiffWrap"><span class="micro">Difficulty</span><div class="segBtns diff twDiff" role="radiogroup" aria-label="Difficulty">${Object.entries(TOWER_DIFFS).map(([v,n])=>{const on=dm===v;return `<button type="button" role="radio" aria-checked="${on}" class="${on?'on':''}" data-tdiff="${v}">${n}</button>`;}).join('')}</div></div>
   <p class="twDiffBest mute"><small>Best on ${TOWER_DIFFS[dm]}: ${(r.bestBy||{})[dm]||'—'}</small></p>`;}
const towerRecent=r=>{const l=(r.log||[]).slice(-5).reverse();return l.length?`<p class="twLog"><small>Recent climbs:</small> ${l.map(f=>`<span>Floor ${f}</span>`).join('')}</p>`:'';};
function towerV(){const r=towerGet();
 const head=`<div class="tgHead"><div>${modeBack()}<h2>Rift Tower</h2></div>${r.phase==='ready'||r.phase==='boon'||r.phase==='perk'?`<button type="button" class="iconBtn quiet" id="twQuit" aria-label="Leave the climb" title="Leave the climb">${icon('flag')}</button>`:''}</div>`;
 let body='';
 if(r.phase==='none'||!r.phase){
  body=`<div class="runHero"><span class="runSpin">${icon('tower')}</span><h3>One team. No healing. How high can you climb?</h3>
   <ul class="runRules"><li>${icon('swords')}A trainer battle every floor</li><li>${icon('warn')}HP, status and PP carry between fights</li><li>${icon('ghost')}Fainted Pokémon drop out of the climb</li><li>${icon('shield')}Pick a perk; face type gyms and Elites</li><li>${icon('sparkle')}A boon to choose every 2 floors</li><li>${icon('trophy')}A Guardian every 10th floor — two boons</li></ul>
   <div class="runStats"><span><small>Best floor</small><b>${r.best||'—'}</b></span><span><small>Climbs</small><b>${r.runs||0}</b></span></div>
   ${r.best?`<p class="twRank">${icon('trophy')}${esc(towerRank(r.best))}</p>`:''}
   ${towerRecent(r)}${towerDiffPick(r)}
   <button type="button" class="pri runGo" id="twStart">${icon('play')}Start the climb</button></div>`;}
 else if(r.phase==='perk'){const offer=(r.perkOffer||[]).map(k=>TOWER_PERKS.find(p=>p.k===k)).filter(Boolean),perks=offer.length?offer:TOWER_PERKS.slice(0,3);
  body=`<div class="runWin">${icon('sparkle')}<div><b>Choose a climbing perk</b><small>One bonus for the whole climb.</small></div></div>
   <div class="twBoons">${perks.map(p=>`<button type="button" class="twBoon" data-perk="${p.k}"><span class="twBoonIc">${icon(p.ic)}</span><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></button>`).join('')}</div>
   <h3 class="runSub">Your climbers <span class="mute">${r.team.length} ready</span></h3>
   <div class="runGrid">${r.team.map((b,i)=>towerMon(b,r.carry?.[i],i,false)).join('')}</div>`;}
 else if(r.phase==='ready'){const st=towerScale(r.floor),f=r.foe||{team:[],name:'—'},live=towerLive()||towerPaused(r);
  body=`<div class="twFloor ${st.boss?'boss':st.specialist?'gym':st.elite?'elite':''}"><span class="twFloorN">${st.boss?'👑':st.specialist?icon('star'):st.elite?icon('swords'):icon('tower')}</span><div><span class="micro">${st.boss?'Guardian floor':st.specialist?'Specialist floor':st.elite?'Elite floor':st.name}</span><b>Floor ${r.floor}</b></div><span class="twBest">Best ${r.best||0}</span></div>
   ${towerNextLine(r)}
   <div class="runFoe" style="--rv:${f.c||'#89a6ff'}"><span class="runFoePic">${f.team[0]?sprite(sanitizeBuild(f.team[0]),true):''}</span><div><span class="micro">${f.team.length} Pokémon${f.ty!=null?` · ${TY[f.ty]}-type`:''}</span><b>${esc(f.name)}</b><small>${esc(f.title||'')}</small></div><button type="button" class="pri rvGo" id="twFight" aria-label="${live?'Resume battle':'Battle'}">${icon(live?'play':'swords')}</button></div>
   ${r.perk==='scout'&&f.team?.length?`<div class="twScout"><small>Scouted team</small><div class="twScoutRow">${f.team.map(b=>`<span>${sprite(sanitizeBuild(b),true)}</span>`).join('')}</div></div>`:''}
   <div class="runRuleChips">${[(r.diffMode==='hard'&&'Hard mode')||(r.diffMode==='easy'&&'Casual'),st.specialist&&'🏷️ Type gym',st.elite&&'⚔️ Elite',st.every===1?'Arena changes every turn':`Arena changes every ${st.every} turns`,st.surge&&'🌀 Rift Surges',!st.clearHz&&'Hazards stay',!st.keepScreens&&'Screens fall',st.diff==='hard'&&'Sharp foe'].filter(Boolean).map(t=>`<span>${t}</span>`).join('')}</div>
   <h3 class="runSub">Your climbers <span class="mute">${r.team.length} standing${r.fallen?.length?` · ${r.fallen.length} down`:''}</span></h3>
   ${towerPaused(r)?`<p class="twHint">${icon('play')}Your battle on this floor is paused at turn ${towerPauseTurn(r)}. Resume to finish it.</p>`:''}
   ${r.team.length>1&&!live?`<p class="twHint">${icon('up')}Tap a Pokémon to send it out first.</p>`:''}
   <div class="runGrid">${r.team.map((b,i)=>towerMon(b,r.carry?.[i],i,!live)).join('')}</div>
   ${r.fallen?.length?`<p class="runFallen">${icon('ghost')}Fainted: ${r.fallen.map(b=>esc(sanitizeBuild(b).nick)).join(', ')}</p>`:''}`;}
 else if(r.phase==='boon'){const boons=r.boon||towerBoons(r);
  body=`<div class="runWin">${icon('trophy')}<div><b>Floor ${r.floor} cleared!</b><small>${r.boonN>1?`Guardian reward — claim ${r.boonN} boons, one at a time`:'Pick one boon before you climb on.'}</small></div></div>
   ${r.justLost?.length?`<p class="runFallen">${icon('ghost')}Fainted: ${r.justLost.map(esc).join(', ')}</p>`:''}
   <div class="twBoons">${boons.map(bn=>`<button type="button" class="twBoon" data-boon="${bn.k}"><span class="twBoonIc">${icon(bn.ic)}</span><b>${esc(bn.name)}</b><small>${esc(bn.sub)}</small></button>`).join('')}</div>
   <h3 class="runSub">Your climbers <span class="mute">${r.team.length} standing</span></h3>
   <div class="runGrid">${r.team.map((b,i)=>towerMon(b,r.carry?.[i],i,false)).join('')}</div>`;}
 else{const reached=r.reached||r.floor||1,best=r.best||0,cleared=Math.max(0,reached-1),newBest=reached>(r.prevBest||0),
   dm=r.climbDiff||r.diffMode||'normal',flawlessRun=cleared>0&&!r.anyFaint;
  body=`<div class="runHero lost"><span class="runSpin">${icon('tower')}</span><h3>${r.spent?`Floor ${cleared} cleared, but nobody is left`:`Climb over on floor ${reached}`}</h3>
   <p class="twRank">${icon('trophy')}${esc(towerRank(best))}<span class="twDim">· ${TOWER_DIFFS[dm]} · best ${best}</span>${newBest?`<span class="twNew">New best!</span>`:''}${flawlessRun?`<span class="twNew">Flawless!</span>`:''}</p>
   <div class="runStats twSum"><span><small>Floors cleared</small><b>${cleared}</b></span><span><small>Foes beaten</small><b>${r.beaten||0}</b></span><span><small>Flawless floors</small><b>${r.flawless||0}</b></span><span><small>Guardians</small><b>${r.guardians||0}</b></span></div>
   ${towerRecent(r)}${towerDiffPick(r)}
   <button type="button" class="pri runGo" id="twStart">${icon('play')}Climb again</button></div>`;}
 return `<div class="morePage runPage towerPage">${head}${body}</div>`;}
function bindTower(){const c=(id,f)=>{const e=$(id);if(e)e.onclick=f;};
 c('#twStart',towerStart);c('#twFight',towerBattle);c('#twQuit',towerQuit);
 document.querySelectorAll('[data-perk]').forEach(b=>b.onclick=()=>towerPerk(b.dataset.perk));
 document.querySelectorAll('[data-tdiff]').forEach(b=>b.onclick=()=>towerSetDiff(b.dataset.tdiff));
 document.querySelectorAll('[data-lead]').forEach(b=>b.onclick=e=>{e.stopPropagation();towerSetLead(+b.dataset.lead);});
 document.querySelectorAll('[data-boon]').forEach(b=>// A second tap in the same moment is not a second choice: at a Guardian the next boon appears under the finger.
b.onclick=()=>{const t=Date.now();if(t-(towerBoon.at||0)<600)return;towerBoon.at=t;towerBoon(b.dataset.boon);});}
