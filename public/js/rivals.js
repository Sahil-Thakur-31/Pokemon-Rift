// Pokémon Rift: rival trainers with a personality, and ghosts of friends.
// Each rival has a team built around one plan, plays to that plan (engine styleBias), talks during the battle and
// remembers you: your record against them and the Pokémon you like to lead with. A ghost copies a friend from the
// battles you played together on the same Wi-Fi: their last team, favourite lead, how often they switch and their moves.
const RIVALS=[
 {id:'marin',n:'Marin',t:'Tide Caller',k:'rain',c:'#4aa8ff',plan:'Rain team',ic:'🌧️',
  team:[['Pelipper','drizzle','damprock',['hurricane','surf','uturn','roost']],['Kingdra','swiftswim','glasses',['hydropump','dracometeor','hurricane','icebeam']],['Barraskewda','swiftswim','band',['liquidation','closecombat','psychicfangs','aquajet']],
   ['Ludicolo','swiftswim','satchel',['hydropump','gigadrain','icebeam','raindance']],['Zapdos','static','satchel',['thunder','hurricane','heatwave','roost']],['Swampert','damp','satchel',['earthquake','waterfall','icepunch','stealthrock']]],
  hi:['The tide’s coming in. I hope you can swim.','Rain or shine? Rain. It’s always rain.','Let’s see how you handle a downpour.'],
  ko:['Washed away.','Another one swept off its feet!','The current takes everything.'],lost:['A ripple. Nothing more.','The storm isn’t over yet.','You’re only drying off for a moment.'],
  win:'Told you. The rain always wins in the end.',lose:'…The skies cleared. Well fought.'},
 {id:'brann',n:'Brann',t:'Iron Wall',k:'stall',c:'#9aa7b8',plan:'Walls & poison',ic:'🛡️',
  team:[['Blissey','naturalcure','satchel',['softboiled','seismictoss','toxic','thunderwave']],['Toxapex','regenerator','sludge',['toxic','recover','haze','liquidation']],['Ferrothorn','ironbarbs','satchel',['stealthrock','spikes','powerwhip','protect']],
   ['Corviknight','pressure','satchel',['roost','bravebird','bulkup','defog']],['Gliscor','poisonheal','toxicorb',['earthquake','toxic','protect','knockoff']],['Clefable','magicguard','satchel',['moonblast','softboiled','calmmind','thunderwave']]],
  hi:['Take your time. I have all day.','Hit me. Go on. It won’t matter.','Patience wins battles. Let’s find out if you have any.'],
  ko:['Worn down, just like I planned.','That’s what poison does, slowly.','Another one ran out of steam.'],lost:['Hm. A crack in the wall.','I’ll patch that up.','One brick. The wall stands.'],
  win:'You ran out of answers before I ran out of patience.',lose:'You broke through. Not many do.'},
 {id:'vex',n:'Vex',t:'Blitz Queen',k:'allout',c:'#ff5d6c',plan:'All-out attack',ic:'⚡',
  team:[['Garchomp','roughskin','scarf',['outrage','earthquake','stoneedge','firefang']],['Dragapult','infiltrator','glasses',['dracometeor','shadowball','fireblast','thunderbolt']],['Weavile','pressure','band',['knockoff','iciclecrash','iceshard','lowkick']],
   ['Infernape','ironfist','orb',['closecombat','flareblitz','machpunch','thunderpunch']],['Gengar','cursedbody','glasses',['shadowball','sludgewave','focusblast','thunderbolt']],['Mamoswine','thickfat','band',['iciclecrash','earthquake','iceshard','knockoff']]],
  hi:['No switching. No waiting. Just hits.','I don’t do defence. Try to keep up.','Blink and you’ll lose.'],
  ko:['Too slow!','Next!','That’s what happens when you stand still.'],lost:['Ugh. Fine. Next one hits harder.','Lucky. Won’t happen twice.','You’ll pay for that one.'],
  win:'Fast, loud and over. Just how I like it.',lose:'Okay… you hit harder. This time.'},
 {id:'solenne',n:'Solenne',t:'Sunforge',k:'sun',c:'#ffb347',plan:'Sun team',ic:'☀️',
  team:[['Torkoal','drought','heatrock',['eruption','solarbeam','earthpower','stealthrock']],['Venusaur','chlorophyll','satchel',['gigadrain','sludgebomb','earthpower','growth']],['Charizard','solarpower','glasses',['fireblast','airslash','solarbeam','focusblast']],
   ['Ninetales','drought','satchel',['fireblast','solarbeam','nastyplot','willowisp']],['Heatran','flashfire','satchel',['lavaplume','earthpower','flashcannon','stealthrock']],['Lilligant','chlorophyll','satchel',['quiverdance','gigadrain','sleeppowder','alluringvoice']]],
  hi:['Feel that heat? That’s me.','Under my sun, everything burns brighter.','Let’s turn up the temperature.'],
  ko:['Scorched.','Too hot to handle.','Burned to a crisp!'],lost:['Just a cloud passing by.','The sun will be back.','A little shade. Nothing more.'],
  win:'Nothing grows in the dark. The sun always rises.',lose:'Eclipsed… I didn’t see that coming.'},
 {id:'hollis',n:'Hollis',t:'Twisted Clock',k:'room',c:'#c08bff',plan:'Trick Room',ic:'⏳',
  team:[['Hatterene','magicbounce','satchel',['trickroom','psychic','drainingkiss','mysticalfire']],['Porygon2','download','evio',['trickroom','triattack','icebeam','recover']],['Conkeldurr','guts','flameorb',['drainpunch','machpunch','knockoff','icepunch']],
   ['Rhyperior','solidrock','policy',['earthquake','stoneedge','megahorn','protect']],['Reuniclus','magicguard','orb',['trickroom','psychic','focusblast','shadowball']],['Snorlax','thickfat','satchel',['bodyslam','crunch','earthquake','curse']]],
  hi:['Fast? In my rooms, slow moves first.','Tick… tock… backwards.','Let me twist things a little.'],
  ko:['Out of time.','The clock caught up with you.','Too fast for your own good.'],lost:['Time slips sometimes.','I’ll wind it back.','Just a skipped second.'],
  win:'Funny how time works when I hold the clock.',lose:'You beat the clock. Impressive.'},
 {id:'pike',n:'Pike',t:'Trapmaster',k:'hazard',c:'#7bd389',plan:'Hazards & chip',ic:'🪤',
  team:[['Skarmory','sturdy','satchel',['spikes','bravebird','roost','whirlwind']],['Garchomp','roughskin','satchel',['stealthrock','earthquake','outrage','firefang']],['Forretress','sturdy','satchel',['toxicspikes','spikes','rapidspin','voltswitch']],
   ['Glimmora','toxicdebris','charm',['stealthrock','powergem','sludgewave','earthpower']],['Excadrill','moldbreaker','satchel',['rapidspin','earthquake','ironhead','rockslide']],['Hippowdon','sandstream','satchel',['stealthrock','earthquake','whirlwind','slackoff']]],
  hi:['Watch your step.','Every switch costs you. Let’s count.','I’ve already set the traps.'],
  ko:['Death by a thousand cuts.','Should have watched the ground.','The spikes did their job.'],lost:['One trap sprung. Plenty more.','Hm. I’ll reset.','Doesn’t matter. The field is mine.'],
  win:'You never stood a chance once the traps were down.',lose:'You danced right through my traps. Well played.'}];
const rivalById=id=>RIVALS.find(r=>r.id===id);
const RV_STYLE={rain:'Sets up rain and outspeeds in it',stall:'Walls, poison and recovery',allout:'Never switches, always attacks',sun:'Sets up sun and burns',room:'Sets Trick Room: slow hits first',hazard:'Lays traps, then forces switches'};
const spByName=n=>{const s=SP.find(x=>x.n===n&&!x.alt)||SP.find(x=>x.n===n);return s?s.id:null};
const mvByKey=k=>MV.find(m=>m.key===k);
// A rival's builds: the listed ability, item and moves where the Pokémon can have them, its usual set otherwise.
function rivalTeam(r){return r.team.map(([n,ab,it,mv])=>{const id=spByName(n);if(id==null)return null;const b=build(id),s=SP[id];
 if(s.abs.includes('pk_'+ab))b.ab='pk_'+ab;if(IT[it])b.it=it;const ms=mv.map(mvByKey).filter(Boolean).map(m=>m.id);if(ms.length===4)b.mv=ms;return b}).filter(Boolean)}
// What a rival remembers: record and your leads. ls 'rivalMem': {id:{w,l,d,leads:{pid:n},n}}
const rvMem=()=>{const m=ls.get('rivalMem',{});return m&&typeof m==='object'?m:{}};
const rvOne=id=>({w:0,l:0,d:0,n:0,leads:{},...(rvMem()[id]||{})});
const rvPick=a=>a[Math.floor(Math.random()*a.length)];
function rvFavLead(m){const e=Object.entries(m.leads||{}).sort((a,b)=>b[1]-a[1])[0];return e&&m.n>=2&&e[1]/m.n>=.6&&dexIndex.has(+e[0])?SP[dexIndex.get(+e[0])]:null}
function rvIntro(r){const m=rvOne(r.id),lead=rvFavLead(m),o=[];
 if(lead)o.push(rvPick([`You always lead with ${lead.n}. I came ready for it.`,`${lead.n} first again? I know your habits.`,`Let me guess: ${lead.n} leads. Thought so.`]));
 else if(m.n&&m.w>m.l)o.push(rvPick([`${m.w}–${m.l} to you so far. That ends today.`,`You’ve had my number. Not this time.`]));
 else if(m.n&&m.l>m.w)o.push(rvPick([`${m.l}–${m.w} to me. Back for more?`,`Here to change our record? Good luck.`]));
 else o.push(rvPick(r.hi));return o[0]}
// Their lead answers yours: if you keep leading with the same Pokémon, the member that matches up best against it goes first.
function rvOrder(team,lead){if(!lead)return team;const lt=dxTypes(lead),score=b=>{const s=SP[b.sp],atk=Math.max(...b.mv.map(i=>MV[i]).filter(m=>m.c!=='X'&&m.t>=0).map(m=>eff(m.t,lt)),1),def=Math.max(...lt.map(t=>eff(t,s.ty)));return atk-def};
 const best=team.slice().sort((a,b)=>score(b)-score(a))[0];return [best,...team.filter(b=>b!==best)]}
// Speech bubble over the arena, and the same line in the log.
function rivalSay(name,text,pid,color){if(!B||!text)return;feed(`${name}: “${text}”`,'t');const ar=$('#arena');if(!ar||B.S.cfg.speed===.15)return;
 ar.querySelector('.rvSay')?.remove();const b=document.createElement('div');b.className='rvSay';b.style.setProperty('--rv',color||'#ffbc54');
 const sp=pid&&dexIndex.has(pid)?sprite({sp:dexIndex.get(pid)},true):'';b.innerHTML=`<span class="rvSayPic">${sp}</span><span><b>${esc(name)}</b>${esc(text)}</span>`;ar.append(b);setTimeout(()=>b.remove(),3400)}
function rivalLead(acts){const a=acts?.[0]?.[0];const l=!a?[]:a.k==='multi'?a.a:[a];return l.find(x=>x?.k==='switch')?.to}
// A battle with a rival, on the Rivals page or in a Rift Run: wins, losses and the leads you used.
function rvRecord(id,S){const all=rvMem(),x=rvOne(id),res=S.winner===-1?'d':S.winner===0?'w':'l';x[res]++;x.n++;
 const to=rivalLead(B?.rec?.acts);if(to!=null){const p=SP[S.sides[0].team[to]?.sp]?.pid;if(p)x.leads[p]=(x.leads[p]||0)+1}all[id]=x;ls.set('rivalMem',all)}
// sv: a saved battle to carry on with (resume.js).
function startRival(id,ok,sv){const r=rivalById(id);if(!r)return;if(!sv)soloBack();if(B?.live)return leaveLive(B.mode?.k==='rival'&&B.mode.id===id,()=>startRival(id,ok));if(!ok&&cfg.ban.length)return rulesCheck(()=>startRival(id,1));const mine=battleTeam(),m=rvOne(r.id),lead=rvFavLead(m);
 const foe=sv?sv.rec.teams[1].map(sanitizeBuild):rvOrder(rivalTeam(r),lead).slice(0,Math.max(mine.length,1)),pid=SP[foe[0].sp].pid;let said=-1;
 const say=t=>rivalSay(r.n,t,pid,r.c);
 startBattle({mine,foe,name:r.n,style:{k:r.k},...sv,intro:`${r.n} the ${r.t} wants to battle!`,mode:{k:'rival',id:r.id,label:r.n+' · '+r.t,againLabel:'Rematch',sub:`${r.ic} ${r.plan} · ${RV_STYLE[r.k]}`,
  start:()=>setTimeout(()=>say(rvIntro(r)),900),
  faint:mine=>{if(!B||B.S.phase==='over'||said===B.S.turn||Math.random()<.45)return;said=B.S.turn;setTimeout(()=>say(rvPick(mine?r.ko:r.lost)),500)},
  end:S=>rvRecord(r.id,S),
  endHTML:S=>`<p class="rvEnd" style="--rv:${r.c}"><span class="rvSayPic">${sprite({sp:foe[0].sp},true)}</span><span><b>${esc(r.n)}</b>“${esc(S.winner===1?r.win:S.winner===0?r.lose:'A draw. We’ll settle this next time.')}”</span></p>`,
  again:()=>startRival(id)}})}

// ---------- ghosts of friends ----------
// ls 'ghosts': {peer:{nm,n,turns,sw,lowT,lowSw,leads:{pid:n},moves:{key:n},team:[stored builds],at}}
const ghMap=()=>{const g=ls.get('ghosts',{});return g&&typeof g==='object'?g:{}};
function ghostLearn(peer,name,S,s,team){if(!peer||!/^[0-9a-f]{16}$/.test(peer))return;const h=(typeof COACH!=='undefined'&&COACH.get(S))||[],all=ghMap();
 const g=all[peer]||{n:0,turns:0,sw:0,lowT:0,lowSw:0,leads:{},moves:{}};g.nm=String(name||'Friend').slice(0,20);g.n++;g.at=Date.now();
 if(Array.isArray(team)&&team.length)g.team=team.slice(0,6);
 for(const r of h){const p=r.pre,a=r.acts?.[s];if(!a)continue;const list=a.k==='multi'?a.a:[a];
  if(p.phase==='lead'){for(const x of list)if(x?.k==='switch'){const m=p.sides[s].team[x.to];const pid=m&&SP[m.sp]?.pid;if(pid)g.leads[pid]=(g.leads[pid]||0)+1}continue}
  if(p.phase!=='choose'||!p.need[s])continue;
  list.forEach((x,k)=>{const i=p.sides[s].on[k],m=i>=0?p.sides[s].team[i]:null;if(!m||m.fainted||!x||x.k==='pass')return;g.turns++;const low=m.hp/m.maxhp<.35;if(low)g.lowT++;
   if(x.k==='switch'){g.sw++;if(low)g.lowSw++}else if(x.k==='move'&&x.i>=0){const key=MV[m.mv[x.i]]?.key;if(key)g.moves[key]=(g.moves[key]||0)+1}})}
 // Only the strongest habits are kept: top moves.
 g.moves=Object.fromEntries(Object.entries(g.moves).sort((a,b)=>b[1]-a[1]).slice(0,24));all[peer]=g;
 const keys=Object.keys(all).sort((a,b)=>(all[b].at||0)-(all[a].at||0));for(const k of keys.slice(20))delete all[k];ls.set('ghosts',all)}
function ghostStyle(g){const t=Math.max(1,g.turns),sw=g.sw/t,low=g.lowT>=2?g.lowSw/g.lowT:sw,tot=Object.values(g.moves).reduce((a,v)=>a+v,0)||1;
 return{k:'ghost',sw:Math.min(.6,sw),low:Math.min(.85,low),fav:Object.fromEntries(Object.entries(g.moves).map(([k,v])=>[k,v/tot*4]))}}
function ghostTraits(g){const t=Math.max(1,g.turns),sw=g.sw/t,lead=Object.entries(g.leads).sort((a,b)=>b[1]-a[1])[0],L=lead&&dexIndex.has(+lead[0])?SP[dexIndex.get(+lead[0])].n:null,
 low=g.lowT>=2?g.lowSw/g.lowT:null,top=Object.entries(g.moves).sort((a,b)=>b[1]-a[1])[0];
 return [L&&`Leads with ${L}`,sw>.25?'Switches a lot':sw<.08?'Rarely switches':'Switches sometimes',low!=null&&(low>.5?'Retreats when hurt':low<.15?'Fights to the end':null),top&&mvByKey(top[0])&&`Loves ${mvByKey(top[0]).n}`].filter(Boolean)}
function startGhost(peer,ok,sv){const g=ghMap()[peer];if(!g?.team?.length)return;if(!sv)soloBack();if(B?.live)return leaveLive(B.mode?.k==='ghost'&&B.mode.id===peer,()=>startGhost(peer,ok));if(!ok&&cfg.ban.length)return rulesCheck(()=>startGhost(peer,1));let team=g.team.map(sanitizeBuild);
 const lead=Object.entries(g.leads).sort((a,b)=>b[1]-a[1])[0];if(lead){const i=team.findIndex(b=>SP[b.sp].pid===+lead[0]);if(i>0)team=[team[i],...team.filter((_,j)=>j!==i)]}
 const name=g.nm+'’s ghost',pid=SP[team[0].sp].pid,say=t=>rivalSay(name,t,pid,'#b9a6ff'),tr=ghostTraits(g);
 startBattle({foe:team.slice(0,Math.max(battleTeam().length,1)),name,style:sv?sv.rec.style:ghostStyle(g),...sv,intro:`👻 A ghost of ${g.nm} appears! It learned from ${g.n} battle${g.n===1?'':'s'} with you.`,
  mode:{k:'ghost',id:peer,label:'Ghost · '+g.nm,againLabel:'Rematch',sub:tr.length?'👻 '+tr.slice(0,3).join(' · '):'',start:()=>setTimeout(()=>say(tr.length?tr.slice(0,2).join(' · ')+'. Just like the real me.':'Let’s see if you can beat me twice.'),900),again:()=>startGhost(peer)}})}

// ---------- the Rivals page (More → Rivals) ----------
function rivalsV(){const ghosts=Object.entries(ghMap()).filter(([,g])=>g.team?.length).sort((a,b)=>(b[1].at||0)-(a[1].at||0));
 const card=r=>{const m=rvOne(r.id),lead=rvFavLead(m),foe=rivalTeam(r);return `<article class="rvCard" style="--rv:${r.c}">
  <div class="rvTop"><span class="rvAva">${sprite({sp:foe[0].sp},true)}</span><div class="rvWho"><b>${esc(r.n)}</b><small>${esc(r.t)}</small><span class="rvPlan">${r.ic} ${esc(r.plan)}</span></div>
  <button type="button" class="pri rvGo" data-rival="${r.id}" aria-label="Battle ${esc(r.n)}">${icon('swords')}</button></div>
  <p class="rvStyle">${esc(RV_STYLE[r.k])}</p>
  <div class="rvTeam">${foe.map(b=>`<span data-info="${infoB(b)}"${tapInfo(b.nick)}>${sprite(b,true)}</span>`).join('')}</div>
  <div class="rvFoot"><span class="rvRec">${m.n?`<b>${m.w}–${m.l}</b>${m.d?` · ${m.d} draw${m.d===1?'':'s'}`:''}`:'Not met yet'}</span>${lead?`<span class="rvKnows">${icon('eye')}Knows you lead ${esc(lead.n)}</span>`:''}</div></article>`};
 const ghost=([peer,g])=>{const tr=ghostTraits(g),team=g.team.map(sanitizeBuild);return `<article class="rvCard ghost">
  <div class="rvTop"><span class="rvAva">${sprite(team[0],true)}</span><div class="rvWho"><b>👻 ${esc(g.nm)}</b><small>Learned from ${g.n} battle${g.n===1?'':'s'}</small></div>
  <button type="button" class="pri rvGo" data-ghost="${esc(peer)}" aria-label="Battle ${esc(g.nm)}’s ghost">${icon('swords')}</button></div>
  <div class="rvTeam">${team.map(b=>`<span data-info="${infoB(b)}"${tapInfo(b.nick)}>${sprite(b,true)}</span>`).join('')}</div>
  ${tr.length?`<div class="rvTraits">${tr.map(t=>`<span>${esc(t)}</span>`).join('')}</div>`:''}</article>`};
 return `<div class="morePage rvPage"><div class="tgHead"><div>${modeBack()}<h2>Rivals</h2></div></div>
 <div class="rvGrid">${RIVALS.map(card).join('')}</div>
 <h3 class="rvSub">${icon('friends')}Ghosts of friends</h3>
 ${ghosts.length?`<div class="rvGrid">${ghosts.map(ghost).join('')}</div>`:`<p class="rvNone">${icon('eye')}Battle friends nearby and their ghosts appear here: same team, same habits.</p>`}</div>`}
function bindRivals(){document.querySelectorAll('[data-rival]').forEach(b=>b.onclick=()=>startRival(b.dataset.rival));document.querySelectorAll('[data-ghost]').forEach(b=>b.onclick=()=>startGhost(b.dataset.ghost))}
