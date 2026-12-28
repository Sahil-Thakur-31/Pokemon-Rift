// Pokémon Rift: badges. Goals across every mode (battles, rivals, Rift Run, Rift Tower, Daily Rift, quizzes, cups), each worked out
// from what the game already keeps, so earlier progress counts too. Many badges unlock a trainer title, shown on Home, on your
// profile and to players nearby. ls 'badges': {got:{id:time}, n:{counter:count}, title:id}
const BADGES=[
 // [id, group, icon, name, what to do, goal, how far (x: everything bdgData() collects), title]
 ['win1','Battles','swords','First victory','Win a battle',1,x=>x.wins,'Rookie'],
 ['win25','Battles','swords','Seasoned','Win 25 battles',25,x=>x.wins,'Veteran'],
 ['win100','Battles','swords','Centurion','Win 100 battles',100,x=>x.wins,'Centurion'],
 ['hard1','Battles','star','Hard-won','Beat a Hard rival',1,x=>x.n.hard,'Tactician'],
 ['clean','Battles','shield','Untouchable','Win 3 v 3 or bigger without losing a Pokémon',1,x=>x.n.clean,'Untouchable'],
 ['last','Battles','sparkle','Last one standing','Win 3 v 3 or bigger with one Pokémon left',1,x=>x.n.last,'Survivor'],
 ['fmt','Battles','grid','All formats','Win a single, a double and a triple battle',3,x=>[1,2,3].filter(f=>x.n['f'+f]).length],
 ['friend','Battles','friends','Good company','Win against a player nearby',1,x=>x.online,'Challenger'],
 ['rival1','Rivals','swords','Rival down','Beat one of the rivals',1,x=>x.rivals],
 ['rivals','Rivals','trophy','Rival master','Beat every rival',x=>x.nRivals,x=>x.rivals,'Rival Master'],
 ['run3','Rift Run','spiral','Into the Rift','Clear stage 3 of a Rift Run',3,x=>x.run],
 ['run7','Rift Run','spiral','Rift cleared','Win a whole Rift Run',1,x=>x.runWins,'Rift Walker'],
 ['tow5','Rift Tower','tower','First landing','Reach floor 5 of the Rift Tower',5,x=>x.tower],
 ['tow10','Rift Tower','tower','Above the clouds','Reach floor 10 of the Rift Tower',10,x=>x.tower,'Climber'],
 ['tow20','Rift Tower','tower','Summit fever','Reach floor 20 of the Rift Tower',20,x=>x.tower,'Tower Legend'],
 ['day1','Daily Rift','puzzle','Puzzle solved','Solve a Daily Rift',1,x=>x.days],
 ['day7','Daily Rift','puzzle','Seven in a row','Solve the Daily Rift 7 days in a row',7,x=>x.streak,'Riftsolver'],
 ['day30','Daily Rift','puzzle','Thirty riddles','Solve 30 Daily Rifts',30,x=>x.days,'Mastermind'],
 ['quiz8','Quizzes','quiz','Sharp eye','Score 8 of 10 in a quiz',8,x=>x.quiz],
 ['quiz10','Quizzes','quiz','Perfect ten','Score 10 of 10 in a quiz',10,x=>x.quiz,'Professor'],
 ['cup','Rift Cup','cup','Champion','Win a Rift Cup',1,x=>x.cups,'Champion'],
 ['all4','Everything','star','All-rounder','Beat a rival, clear a Run stage, reach Tower floor 2, solve a Daily and score 5 in a quiz',5,x=>(x.rivals>0)+(x.run>0)+(x.tower>1)+(x.days>0)+(x.quiz>4),'All-Rounder']];
const bdgGet=()=>{const b=ls.get('badges',null),o=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};return b&&typeof b==='object'?{got:o(b.got),n:o(b.n),title:typeof b.title==='string'?b.title:''}:{got:{},n:{},title:''}};
const bdgSet=b=>ls.set('badges',b);
// Longest row of solved days, not only the one still going.
function bdgStreak(days){const l=Object.keys(days).filter(k=>days[k]?.ok).sort();let best=0,n=0,prev=0;for(const k of l){const t=Date.parse(k+'T12:00:00Z');n=t-prev===864e5?n+1:1;prev=t;best=Math.max(best,n)}return best}
function bdgData(b=bdgGet()){const s=myStats(),r=runGet(),mem=rvMem(),d=dGet().days;
 return{n:b.n,wins:(s.wins|0)+(s.practice?.w|0),online:s.wins|0,rivals:RIVALS.filter(x=>mem[x.id]?.w>0).length,nRivals:RIVALS.length,run:r.best|0,runWins:r.wins|0,tower:towerGet().best|0,
  days:Object.values(d).filter(x=>x?.ok).length,streak:bdgStreak(d),quiz:Math.max(qzBest().best|0,rqBest().best|0),cups:myTrophies().length}}
const bdgGoal=(x,d)=>typeof x[5]==='function'?x[5](d):x[5];
// Looks for badges just reached. quiet: no message (at start-up, for progress made before badges existed).
function bdgCheck(quiet){let b;try{b=bdgGet();const d=bdgData(b),fresh=BADGES.filter(x=>!b.got[x[0]]&&(x[6](d)|0)>=bdgGoal(x,d));if(!fresh.length)return[];
 for(const x of fresh)b.got[x[0]]=Date.now();bdgSet(b);if(!quiet)bdgShow(fresh);return fresh}catch(e){console.error('badges',e);return[]}}
// After every battle: what only this moment knows.
function bdgBattle(S,me,practice){if(!practice&&S.winner===me){const b=bdgGet(),up=k=>b.n[k]=(b.n[k]|0)+1,t=S.sides[me].team,left=t.filter(m=>!m.fainted).length,real=S.forfeit==null;
  if(real){up('f'+S.n);if(B?.ai&&S.cfg.diff==='hard')up('hard');if(t.length>2&&S.sides[1-me].team.length>2){if(left===t.length)up('clean');if(left===1)up('last')}}bdgSet(b)}
 bdgCheck()}
// A strip at the top for a few seconds. It never covers a button and needs no tap.
function bdgShow(list){if(typeof document==='undefined'||!document.body?.append)return;const x=list[0],el=document.createElement('div');document.querySelector('.bdgToast')?.remove?.();el.className='bdgToast';el.setAttribute('role','status');
 el.innerHTML=`<span class="bdgIco on">${icon(x[2])}</span><span><small>${list.length>1?list.length+' new badges':'New badge'}</small><b>${list.map(y=>esc(y[3])).join(', ')}</b>${x[7]?`<small>Title unlocked: ${list.filter(y=>y[7]).map(y=>esc(y[7])).join(', ')}</small>`:''}</span>`;
 document.body.append(el);feelTap(true);setTimeout(()=>el.remove(),4500)}
const titleOf=id=>BADGES.find(x=>x[0]===id&&x[7])?.[7]||'';
// The title chosen on this device, if its badge is really earned.
const myTitle=()=>{const b=bdgGet();return b.title&&b.got[b.title]?b.title:''};
function badgesV(){const b=bdgGet(),d=bdgData(b),n=BADGES.filter(x=>b.got[x[0]]).length,t=myTitle(),titles=BADGES.filter(x=>x[7]&&b.got[x[0]]);
 return `<div class="morePage bdgPage"><div class="tgHead"><div>${moreBack()}<h2>Badges</h2></div><div class="bdgSum"><b>${n}</b><span>of ${BADGES.length}</span></div></div>
 <section class="card bdgTitles"><h3>Your title</h3><p class="sm mute">${titles.length?'Shown on Home, on your profile and to players nearby.':'Badges marked with a title unlock one to show on Home, on your profile and to players nearby.'}</p>${titles.length?`<div class="bdgTl" role="group" aria-label="Title"><button type="button" data-btitle="" aria-pressed="${!t}" class="${t?'':'on'}">None</button>${titles.map(x=>`<button type="button" data-btitle="${x[0]}" aria-pressed="${t===x[0]}" class="${t===x[0]?'on':''}">${esc(x[7])}</button>`).join('')}</div>`:''}</section>
 ${[...new Set(BADGES.map(x=>x[1]))].map(g=>`<section class="bdgGroup"><h3 class="segLabel">${g}</h3><div class="bdgGrid">${BADGES.filter(x=>x[1]===g).map(x=>{const goal=bdgGoal(x,d),got=!!b.got[x[0]],v=got?goal:Math.min(goal,x[6](d)|0);
  return `<div class="bdg${got?' on':''}"><span class="bdgIco${got?' on':''}">${icon(x[2])}</span><span class="bdgT"><b>${esc(x[3])}</b><small>${esc(x[4])}</small>${x[7]&&!got?`<small class="bdgWin">Title: ${esc(x[7])}</small>`:''}${got?`<em>Earned ${esc(new Date(b.got[x[0]]).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}))}${x[7]?' · title '+esc(x[7]):''}</em>`:goal>1?`<span class="bdgBar" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${v}" aria-label="${esc(x[3])}"><i style="width:${v/goal*100}%"></i></span><em>${v} of ${goal}</em>`:''}</span></div>`}).join('')}</div></section>`).join('')}</div>`}
function bindBadges(){document.querySelectorAll('[data-btitle]').forEach(e=>e.onclick=()=>{const b=bdgGet();b.title=e.dataset.btitle;bdgSet(b);lobbyPresence();render()})}
