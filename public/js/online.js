// Pokémon Rift: playing nearby. Players on the same Wi-Fi (or on one phone's hotspot) find each other
// and battle with no server. Profiles, stats, battle history and friends stay on each device.
// Loaded as a classic script; the files share one global scope, in the order index.html lists them.
// ===================== NEARBY =====================
const NET={room:null,peers:[],players:[],incoming:[],game:null,status:'starting',native:typeof window!=='undefined'&&!!window.Capacitor?.isNativePlatform?.()};
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
// This device's own profile. Its id is how other players and their friend lists know this player.
const ME=(()=>{let p=ls.get('profile',null);
 if(!p||typeof p!=='object'||!/^[0-9a-f]{16}$/.test(p.id))p={id:hex(8),about:'',joined:Date.now()};
 p.about=typeof p.about==='string'?p.about.slice(0,160):'';p.joined=+p.joined||Date.now();ls.set('profile',p);return p})();
// In a browser every tab is a separate player (for trying it out on one computer).
let PEER=(()=>{if(NET.native)return ME.id;try{let t=sessionStorage.getItem('ca6_tabPeer');if(!/^[0-9a-f]{16}$/.test(t||'')){t=hex(8);sessionStorage.setItem('ca6_tabPeer',t)}return t}catch{return hex(8)}})();
function guestTag(){let t=ls.get('guestTag','');if(!/^[0-9A-F]{4}$/.test(t)){t=hex(2).toUpperCase();ls.set('guestTag',t)}return t}
const guestLabel=()=>'Guest '+guestTag();
// The trainer name is the one in Rules. Left at "Guest", the player shows up as "Guest" and a tag.
const myName=()=>!cfg.me||cfg.me===DEF_CFG.me?guestLabel():cfg.me;

// ---------- saved on this device ----------
function storedTeam(roster=team){return roster.map(b=>({...b,pid:SP[b.sp].pid,moveNums:b.mv.map(i=>MV[i].num)}))}
function snapshot(){return {team:storedTeam(),cfg:{...cfg},dv:2}}
// A challenge still waiting: the team you battle with is the one you have now, not the one you had when it was sent.
function saveLocal(){if(NET.game&&!NET.game.started&&!NET.game.draft)NET.game.g.presence({team:packTeam()}).catch(()=>{});ls.set('save',snapshot());if(typeof teamsSync==='function')teamsSync()}
let saveTeamOK=false; // the saved team was readable (teams.js uses the copy in the team list when it was not)
function loadLocal(){
 const s=ls.get('save',null);if(!s||typeof s!=='object')return;
 try{
  if(Array.isArray(s.team)){team=restoreTeam(s.team);saveTeamOK=s.team.length===6&&s.team.every(b=>b&&typeof b==='object'&&(b.pid!=null||b.sp!=null))}
  const c=s.cfg&&typeof s.cfg==='object'?s.cfg:{},o={...DEF_CFG};
  for(const k of Object.keys(DEF_CFG))if(typeof c[k]===typeof DEF_CFG[k]&&Array.isArray(c[k])===Array.isArray(DEF_CFG[k]))o[k]=c[k];
  o.lvl=clamp(o.lvl|0,1,100);o.size=clamp(o.size|0,1,6);o.every=clamp(o.every|0,1,20);o.start=clamp(o.start|0,0,FIELDS.length-1);o.swCD=clamp(o.swCD|0,0,10);
  o.fmt=clamp(o.fmt|0||1,1,3);o.bag=[0,4,6,8].includes(o.bag)?o.bag:DEF_CFG.bag;o.ban=o.ban.filter(k=>SP_KEYS.includes(k));o.pool=o.pool.map(x=>+x|0).filter(x=>FIELDS[x]);
  o.speed=[.15,.5,1,1.6].includes(o.speed)?o.speed:1;o.me=o.me.slice(0,16)||DEF_CFG.me;o.rival=o.rival.slice(0,16)||DEF_CFG.rival;
  // The arena used to change every 2 turns and wipe hazards, which made weather and hazards nearly useless. Rules still set to that move to the new default, once.
  if(!s.dv&&o.every===2&&o.clearHz){o.every=DEF_CFG.every;o.clearHz=DEF_CFG.clearHz}
  if(c.kit)o.kit=cleanBag(c.kit,8);cfg=o;
 }catch{}
}
loadLocal();
// Damaged rows (a hand-edited or half-written backup) are left out, so they can't stop a page, or the game, from opening.
function myBattles(){const l=ls.get('battles',[]);if(!Array.isArray(l))return[];const ok=o=>!!o&&typeof o==='object'&&!Array.isArray(o),row=l.filter(ok);for(const b of row){for(const k of['mine','theirs'])if(b[k]!=null)b[k]=Array.isArray(b[k])?b[k].filter(ok):[];if(b.d!=null&&!ok(b.d))delete b.d;if(b.rp!=null&&!ok(b.rp))delete b.rp}return row}
// Up to 200 battles are kept. Only the latest 25 keep their turn-by-turn log and coach advice, the largest parts.
// Battles older than the 200 kept still count in the totals (ls 'battlesOld').
const oldTotals=()=>{const x=ls.get('battlesOld',null),o=x&&typeof x==='object'?x:{},n=v=>Math.max(0,+v|0),f={};for(const i of[1,2,3]){const y=o.fmt?.[i];if(y&&typeof y==='object')f[i]={w:n(y.w),l:n(y.l),d:n(y.d)}}
 return{w:n(o.w),l:n(o.l),d:n(o.d),pw:n(o.pw),pl:n(o.pl),pd:n(o.pd),fmt:f}};
function addBattle(x){const l=myBattles();if(x.id&&l.some(b=>b.id===x.id))return;l.push(x);const k=l.slice(-200);
 const drop=l.slice(0,-200),o=drop.length?oldTotals():null;if(o){for(const b of drop){const res=b.result==='win'?'w':b.result==='loss'?'l':'d';if(b.kind==='online'){o[res]++;const f=(o.fmt[b.fmt]??={w:0,l:0,d:0});f[res]++}else o['p'+res]++}}for(const b of k.slice(0,-25))if(b.d){delete b.d.log;delete b.d.coach}for(const b of k.slice(0,-12))delete b.rp;
 let ok=ls.set('battles',k);if(!ok){for(const b of k.slice(0,-3)){delete b.rp;if(b.d){delete b.d.log;delete b.d.coach}}ok=ls.set('battles',k)} // little space left: the replays and logs go first
 // The dropped battles move to the totals only once the shorter list is really saved, or a full device would count them again each time.
 if(ok&&o)ls.set('battlesOld',o)}
function myStats(){
 const s={played:0,wins:0,losses:0,draws:0,streak:0,best:0,fmt:{1:{w:0,l:0,d:0},2:{w:0,l:0,d:0},3:{w:0,l:0,d:0}},practice:{w:0,l:0,d:0},top:[]};
 const used=new Map();let run=0;
 for(const r of myBattles()){
  const res=r.result==='win'?'w':r.result==='loss'?'l':'d';
  if(!/^(Rift Run|Draft|Rift Cup · Draft|What if|Daily)/.test(r.md||''))for(const x of r.mine||[])if(x.p&&(x.r!=null||x.in>0||x.out>0||x.ko>0))used.set(x.p,(used.get(x.p)||0)+1);
  if(r.kind!=='online'){s.practice[res]++;continue}
  s.played++;if(s.fmt[r.fmt])s.fmt[r.fmt][res]++;
  if(res==='w'){s.wins++;run=run>0?run+1:1}else if(res==='l'){s.losses++;run=run<0?run-1:-1}else{s.draws++;run=0}
  s.best=Math.max(s.best,run);
 }
 const o=oldTotals();s.wins+=o.w;s.losses+=o.l;s.draws+=o.d;s.played+=o.w+o.l+o.d;s.practice.w+=o.pw;s.practice.l+=o.pl;s.practice.d+=o.pd;for(const f of[1,2,3])if(o.fmt[f])for(const k of['w','l','d'])s.fmt[f][k]+=o.fmt[f][k]|0;
 s.streak=run;s.top=[...used].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([p,n])=>({p,n}));
 return s;
}
const myHistory=(n=30)=>myBattles().slice(-n).reverse().map(({id,rp,...x})=>x);
const liteSide=t=>t.map(m=>({p:SP[m.sp].pid,n:m.name}));

// ---------- friends ----------
// A friend is a player this device remembers. They show as available whenever they are nearby.
function myFriends(){const l=ls.get('friends',[]);return Array.isArray(l)?l.filter(f=>f&&typeof f.id==='string'):[]}
const isFriend=id=>myFriends().some(f=>f.id===id);
function addFriend(p){if(!p?.peer||p.peer===PEER||isFriend(p.peer))return;if(myFriends().length>=200){modal('<h3>Friends list is full</h3><p>You can keep 200 friends. Remove one to add another.</p><button id="mclose">OK</button>');return}ls.set('friends',[...myFriends(),{id:p.peer,nm:String(p.nm||p.name||'Trainer').slice(0,20),lead:+p.lead||0,sh:!!p.sh,at:Date.now()}]);refreshLists()}
function removeFriend(id){ls.set('friends',myFriends().filter(f=>f.id!==id));refreshLists()}
// Friends who are nearby keep their name and lead Pokémon up to date here.
function touchFriends(){
 let changed=false;const l=myFriends();
 for(const f of l){const p=(NET.players||[]).find(x=>x.peer===f.id);if(p&&(p.nm!==f.nm||p.lead!==f.lead||!!p.sh!==!!f.sh)){f.nm=p.nm;f.lead=p.lead;f.sh=!!p.sh;changed=true}}
 if(changed)ls.set('friends',l);
}
function refreshLists(){if(view==='online')renderOnlineLists();else if(view==='profile'||view==='account')render()}

// ---------- the network ----------
// The raw link. In the app: UDP on the phone's Wi-Fi. In a browser that opened the game from a computer running
// the game server: that computer passes messages on to phones and other browsers on the same Wi-Fi
// (server/nearby.js). Otherwise, in a browser: only other tabs of the same browser.
function nearbyLink(){
 const P=NET.native&&window.Capacitor?.Plugins?.Nearby;
 if(P){NET.via='app';return {start:()=>P.start(),send:(host,text)=>P.send({host,text}),sweep:P.sweep?text=>P.sweep({text}):null,
  listen(fn){const h=P.addListener('packet',d=>{if(d)fn(d.host,d.text)});return()=>{Promise.resolve(h).then(x=>x?.remove?.()).catch(()=>{})}}}}
 if(NET.native||typeof window==='undefined')return null;
 const fns=new Set(),deliver=(from,text)=>fns.forEach(f=>f(from,text));
 let mode=null,ws=null,wait=1000,timer=0,closed=false,ch=null;
 const canBridge=typeof WebSocket==='function'&&/^https?:$/.test(location.protocol)&&!!location.host;
 function connect(first){
  return new Promise(resolve=>{
   let sock;try{sock=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/nearby')}catch{return resolve(false)}
   let ready=false;const t=setTimeout(()=>{if(!ready){try{sock.close()}catch{}resolve(false)}},first?3000:8000);
   sock.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}
    if(!ready&&m&&typeof m.hello==='string'){ready=true;clearTimeout(t);ws=sock;wait=1000;resolve(true);return}
    if(ready&&m&&typeof m.from==='string'&&typeof m.text==='string')deliver(m.from,m.text)};
   sock.onclose=()=>{clearTimeout(t);if(!ready)return resolve(false);if(ws===sock)ws=null;if(!closed)again()};
   sock.onerror=()=>{};
  });
 }
 function again(){clearTimeout(timer);timer=setTimeout(()=>connect(false).then(ok=>{if(!ok&&!closed){wait=Math.min(wait*2,8000);again()}}),wait)}
 function tabsOnly(){
  if(typeof BroadcastChannel!=='function')return;
  ch=new BroadcastChannel('rift-nearby');
  ch.onmessage=e=>{const m=e.data;if(m&&m.from!==PEER&&(m.to==='*'||m.to===PEER))deliver(m.from,m.text)};
 }
 return {
  async start(){
   if(canBridge&&await connect(true)){mode='wifi';NET.via='wifi';lanInfo();return}
   mode='tabs';NET.via='tabs';tabsOnly();if(!ch)throw Error('Not supported.');
  },
  async send(to,text){
   if(mode==='wifi'){if(!ws||ws.readyState!==1)throw Error('No connection.');ws.send(JSON.stringify({to,text}))}
   else if(ch)ch.postMessage({from:PEER,to,text});else throw Error('No connection.');
  },
  listen(fn){fns.add(fn);return()=>{fns.delete(fn);if(!fns.size){closed=true;clearTimeout(timer);try{ws?.close()}catch{}try{ch?.close()}catch{}}}}
 };
}
// The links other devices on this Wi-Fi can open the game at (shown on the Friends page in a browser).
function lanInfo(){
 fetch('lan-info',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(d=>{
  const urls=(Array.isArray(d?.urls)?d.urls:[]).filter(u=>typeof u==='string'&&/^https?:\/\/[\d.]+:\d+$/.test(u)).slice(0,4);
  NET.lanUrls=urls;if(view==='online')render();
 }).catch(()=>{});
}
// Every device tells the others what it is doing: one small state per room it is in (the list of nearby
// players is the room ''). The state goes out whenever it changes and every 1.5 s, to everyone on the network
// and straight to each player already known. A player not heard from for 6.5 s has left.
// Battles are built on the same rooms: each side's choices are part of its state.
// Anyone on the Wi-Fi can send anything, so: a player is held to the address they were first heard from for as long as they are
// there (another phone can't speak for them), there is a limit to how many players one address can be, and what arrives is checked.
const PROTO='rift1',GONE_AFTER=6500,MAX_PEERS=64,MAX_HOST=12;
// Names that would break reading a value (+x, String(x)) are left out, and nothing is nested deeper than the game ever sends.
const netKey=(k,v)=>k==='toString'||k==='valueOf'||k==='toJSON'||k==='constructor'||k==='__proto__'?undefined:v;
const netFlat=(v,n=18)=>!v||typeof v!=='object'||n>0&&Object.values(v).every(x=>netFlat(x,n-1));
function netRead(text){if(typeof text!=='string'||text.length>65000)return null;try{const d=JSON.parse(text,netKey);return d&&typeof d==='object'&&netFlat(d)?d:null}catch{return null}}
function lanRoom(){
 const link=nearbyLink(),rooms=new Map(),others=new Map(),waiting=new Map(),sigs=new Map();
 let dead=false,ver=0,seq=0,soonT=0,online=null,onConn=()=>{},ticked=Date.now();const boot=hex(4);
 const packet=(t,o)=>JSON.stringify({r:PROTO,t,id:PEER,...o});
 const setOnline=v=>{if(online!==v){online=v;onConn(v)}};
 function send(host,text){if(dead||!link)return;link.send(host,text).then(()=>{if(host==='*'){NET.denied=false;setOnline(true)}},e=>{if(host==='*'){NET.denied=e?.code==='LOCAL_NETWORK';setOnline(false)}})}
 // An iPhone may not send to the whole network at once, so it also knocks on every address with an empty state. v is 1: a phone that
 // already knows this one keeps what it has, and a new one answers straight back. From then on both send to each other directly.
 let knocks=0;function knock(){if(!dead&&link?.sweep&&knocks++%3===0)link.sweep(packet('s',{v:1,b:boot,rooms:{}})).catch(()=>{})}
 function publish(){
  if(dead)return;ver=Math.max(Date.now(),ver+1);const r={};for(const [n,x] of rooms)r[n]=x.pres;
  const m=packet('s',{v:ver,b:boot,rooms:r});send('*',m);for(const o of others.values())send(o.host,m);emit();
 }
 function soon(){if(!soonT)soonT=setTimeout(()=>{soonT=0;publish()},25)}
 // Tell each room's listeners, only when something in it changed.
 function emit(){
  for(const [n,r] of rooms){
   const peers=[{peer:PEER,isMe:true,sameTab:true,presence:r.pres}];
   for(const [id,o] of others){const p=o.rooms[n];if(p&&typeof p==='object'&&!Array.isArray(p))peers.push({peer:id,isMe:false,sameTab:false,host:o.host,presence:p})}
   const sig=JSON.stringify(peers);if(sigs.get(n)===sig)continue;sigs.set(n,sig);r.peers=peers;for(const f of [...r.handlers])try{f({peers})}catch(e){console.error('nearby',e)}
  }
 }
 async function answer(op,data){if(op==='profile')return publicMe();if(op==='watch'&&typeof watchAnswer==='function')return watchAnswer(data);throw Error('Unknown request.')}
 // Another phone with this phone's id: Android copied the game to a new phone and both are in use. Neither would see the other,
 // so one of them (the lower b, which both can tell) takes a new id, once it is not in a battle or a cup and has no battle to
 // rejoin (the opponent waits for the old id). If that one can't, the other does it a little later.
 let twinB='',twinN=0;
 function twin(b){if(!NET.native||typeof b!=='string'||b===boot)return;if(b!==twinB){twinB=b;twinN=0}
  if(++twinN<(boot<b?3:12)||NET.game||B?.online&&B.live||CUP.id||savedBattle(true))return;
  twinN=0;ME.id=PEER=hex(8);ls.set('profile',ME);publish()}
 function receive(host,text){
  if(dead)return;const d=netRead(text);
  if(!d||d.r!==PROTO||typeof d.id!=='string'||!/^[0-9a-f]{16}$/.test(d.id))return;
  if(d.id===PEER){if(d.t==='s')twin(d.b);return}
  if(d.t==='s'){
   // b changes when their app restarts: its count of states starts again, whatever their clock says.
   const o=others.get(d.id),v=+d.v||0,b=typeof d.b==='string'?d.b.slice(0,16):'';if(o){if(o.host!==host)return;o.seen=Date.now();if(b===o.b&&v<=o.v)return}
   else if(others.size>=MAX_PEERS||[...others.values()].filter(x=>x.host===host).length>=MAX_HOST)return;
   others.set(d.id,{host,v,b,seen:Date.now(),rooms:d.rooms&&typeof d.rooms==='object'?d.rooms:{}});
   if(!o)soon();emit();
  }else if(others.get(d.id)?.host!==host)return;
  else if(d.t==='x'){if(others.delete(d.id))emit()}
  else if(d.t==='q'&&d.to===PEER)answer(d.op,d.data).then(data=>send(host,packet('a',{to:d.id,q:d.q,data})),e=>send(host,packet('a',{to:d.id,q:d.q,error:String(e?.message||e)})));
  else if(d.t==='a'&&d.to===PEER){const w=waiting.get(d.q);if(w&&w.peer===d.id){waiting.delete(d.q);clearInterval(w.timer);if(d.error)w.reject(new Error(d.error));else w.resolve(d.data)}}
 }
 // Ask one player something (their profile). Packets can get lost, so it asks again until it hears back.
 function ask(peer,op,data){
  return new Promise((resolve,reject)=>{
   if(!others.has(peer))return reject(new Error('That player is not nearby any more.'));
   const q=++seq,m=packet('q',{to:peer,q,op,data});let tries=0;
   const w={peer,resolve,reject,timer:setInterval(()=>{const o=others.get(peer);
    if(++tries>6||!o){clearInterval(w.timer);waiting.delete(q);reject(new Error('Could not reach that player. Check that you are both on the same Wi-Fi.'))}else send(o.host,m)},1000)};
   waiting.set(q,w);send(others.get(peer).host,m);
  });
 }
 const unlisten=link?link.listen(receive):()=>{};
 // A phone that slept heard nobody meanwhile: that time doesn't count against the others.
 const tick=setInterval(()=>{const late=Date.now()-ticked-1500;ticked=Date.now();if(late>2500)for(const o of others.values())o.seen+=late;let gone=false;for(const [id,o] of others)if(Date.now()-o.seen>GONE_AFTER){others.delete(id);gone=true}publish();knock();if(gone)emit()},1500);
 function mk(name){
  if(rooms.has(name))return rooms.get(name).api;
  const r={pres:{},peers:[],handlers:new Set()};rooms.set(name,r);soon();
  r.api={name,peers:()=>r.peers,onPeers(fn){r.handlers.add(fn);return()=>r.handlers.delete(fn)},
   async presence(patch){
    for(const [k,v] of Object.entries(patch))if(v===null)delete r.pres[k];else r.pres[k]=v;
    if(JSON.stringify(r.pres).length>12000)throw Error('Team is too large.');
    soon();
   },async leave(){if(rooms.get(name)===r){rooms.delete(name);sigs.delete(name);soon()}}};
  return r.api;
 }
 const lobby=mk('');
 Object.assign(lobby,{join:async n=>mk(n),ask,me:()=>PEER,onConnection(fn){onConn=fn},
  close(){if(dead)return;send('*',packet('x',{}));dead=true;clearInterval(tick);clearTimeout(soonT);unlisten();for(const w of waiting.values()){clearInterval(w.timer);w.reject(new Error('Closed.'))}}});
 if(!link)setTimeout(()=>setOnline(false));
 else link.start().then(()=>{publish();knock()},()=>setOnline(false));
 return lobby;
}
function startNet(){
 if(NET.room)return;
 const room=lanRoom();NET.room=room;
 room.onPeers(c=>{NET.peers=c.peers;onLobby()});
 room.onConnection(on=>{const was=NET.status;NET.status=on?'on':'off';
  netNote();updateStatus();if(view==='online'&&was!==NET.status)render()});
 lobbyPresence();
}
function updateStatus(){
 const button=$('#accountBtn');if(button){const n=myName(),k=myLead()+'|'+myLeadShiny();button.classList.add('signed','meBtn');if(button.dataset.k!==k){button.dataset.k=k;button.innerHTML=`${avatar(myLead(),myLeadShiny())}<i class="aDot"></i>`}button.setAttribute('aria-label',`My profile: ${n}`);button.title=n;button.querySelector('.aDot')?.classList.toggle('off',NET.status!=='on')}
 const indicator=$('#syncState');
 if(indicator){indicator.classList.add('ok');indicator.classList.remove('warn');indicator.textContent=myName()+' · Saved on this device'}
}
function feedback(msg){const el=$('#friendMessage')||$('#accountMessage');if(el)el.textContent=msg}

// ---------- players nearby ----------
function onlineNow(){
 const list=[];
 for(const p of NET.peers)try{const pr=p.presence||{};if(typeof pr.nm!=='string'||!pr.nm)continue;
  list.push({peer:p.peer,me:!!p.isMe,nm:pr.nm.slice(0,20),st:pr.st==='battle'?'battle':'idle',lead:+pr.lead||0,sh:pr.sh===1,w:Math.max(0,+pr.w|0),l:Math.max(0,+pr.l|0),old:pr.bv!==BATTLE_VERSION,tt:titleOf(pr.tt),inv:pr.inv,dec:pr.dec})}catch{}
 return list;
}
const shownName=p=>p.nm;
function onLobby(){
 const list=onlineNow();NET.players=list;NET.declined??=new Set();touchFriends();endedSettle();
 // How long a challenge has been there goes by this device's clock: the other one's may be minutes off.
 const seen=NET.invSeen??=new Map(),fresh=rm=>{if(!seen.has(rm)){if(seen.size>200)seen.clear();seen.set(rm,Date.now())}return Date.now()-seen.get(rm)<5*60e3};
 NET.incoming=list.filter(p=>!p.me&&p.inv&&typeof p.inv==='object'&&p.inv.to===PEER&&typeof p.inv.rm==='string'&&fresh(p.inv.rm)&&!NET.declined.has(p.inv.rm)&&!(NET.game&&NET.game.code===p.inv.rm.slice(0,12)))
  .map(p=>({peer:p.peer,nm:p.nm,rm:p.inv.rm.slice(0,12),bn:Array.isArray(p.inv.bn)?SP_KEYS.filter(k=>p.inv.bn.includes(k)):[],dr:p.inv.dr===1,f:clamp(+p.inv.f|0,0,3),z:clamp(+p.inv.z|0,0,6),lv:clamp(+p.inv.lv|0,0,100),sd:p.inv.sd===1}));
 // A challenge the other player declined. (One to a player who left: inviteTick.)
 const no=NET.inv&&list.find(p=>p.peer===NET.inv.to&&p.dec?.rm===NET.inv.rm);
 if(no&&NET.game&&!NET.game.started){const who=NET.inv.nm;leaveGame();modal(`<h3>Challenge declined</h3><p>${esc(who)} can’t battle right now. Try again later or challenge someone else.</p><button id="mclose">OK</button>`)}

 const o=$('#modalc [data-toast]'),ot=o?.dataset?.toast;if(ot&&!NET.incoming.some(x=>x.rm===ot))closeModal();
 friendsPing();
 if(typeof cupLobby==='function')cupLobby();
 if(view==='online')renderOnlineLists();else if(NET.incoming.length&&!B?.live)toast();
 if(view==='profile'&&NET.viewing?.data){const sig=NET.incoming.map(x=>x.rm).join();if(sig!==NET.inSig){NET.inSig=sig;if(!$('#modal')?.classList.contains('on'))render()}}
 if(view==='more'&&MORE.page==='daily'){const sig=JSON.stringify((NET.peers||[]).map(p=>[p.peer,p.presence?.dl]));if(sig!==NET.dlSig){NET.dlSig=sig;if(!$('#modal')?.classList.contains('on'))render()}}
}
// Your challenge ends when the other player has been away for 30 seconds. Only time with this app open and on the Wi-Fi counts, so
// looking at another app for a moment, or a dimmed screen on either phone, doesn't cancel it.
function inviteTick(dt){const inv=NET.inv;if(!inv||!NET.game||NET.game.started)return;if((NET.players||[]).some(p=>p.peer===inv.to)){inv.gone=0;return}
 if(document.hidden||NET.status==='off')return;inv.gone=(inv.gone||0)+dt;if(inv.gone<30)return;
 leaveGame();modal(`<h3>${esc(inv.nm)} left</h3><p>They are not on this Wi-Fi any more, so the challenge was cancelled.</p><button id="mclose">OK</button>`)}
// A dot on the Friends tab while a challenge waits (yours or someone else's), so a missed popup isn't lost.
function friendsPing(){const on=!!(NET.incoming?.length||NET.inv);document.querySelectorAll('[data-go="online"]').forEach(b=>b.classList.toggle('ping',on))}
// The rules of a challenge, as chips: format, size, level, and what the challenger's rules switch off.
function chalRules(n){const off=n.bn||[],how=chalHow(n);
 return (how.length?`<div class="chips tChips">${how.map(t=>`<span class="chip">${t}</span>`).join('')}`:'<div class="chips tChips">')+off.map(k=>`<span class="chip offChip">${SP_GROUPS.find(g=>g[0]===k)?.[1]||k} off</span>`).join('')+'</div>'}
const chalHow=n=>[n.f?fmtName(n.f):'',n.z?`${n.z} v ${n.z}`:'',n.lv?'Level '+n.lv:'',n.sd?'Official stats':''].filter(Boolean);
function liteTeam(){return team.slice(0,6).map(b=>({p:SP[b.sp].pid,n:b.nick,ab:b.ab,it:b.it,g:b.g,sh:b.shiny?1:0,m:b.mv.map(i=>MV[i].num)}))}
function lobbyPresence(){
 if(!NET.room)return;
 const inv=NET.inv?{to:NET.inv.to,rm:NET.inv.rm,at:NET.inv.at,bn:NET.inv.bn||cfg.ban,f:NET.inv.f,z:NET.inv.z,lv:NET.inv.lv,...(NET.inv.dr?{dr:1}:{}),...(NET.inv.sd?{sd:1}:{})}:null,st=myStats(),cp=typeof cupPresence==='function'?cupPresence():{};
 NET.room.presence({nm:myName(),st:B?.live||NET.game&&!NET.inv?'battle':'idle',inv,dec:NET.dec||null,lead:myLead(),sh:myLeadShiny()?1:0,w:st.wins,l:st.losses,dl:typeof dailyMine==='function'?dailyMine():null,tr:typeof myTrophies==='function'?myTrophies().length:0,bv:BATTLE_VERSION,tt:myTitle()||null,en:endedMine().length?endedMine().map(x=>x.slice(0,4)):null,...cp}).catch(()=>{});
}
function toast(){const n=NET.incoming[0];if(!n||NET.toasted===n.rm)return;NET.toasted=n.rm;
 // The challenger's rules count: say which groups are switched off and who on your team sits out.
 const off=n.bn||[],z=n.z||cfg.size,out=n.dr?[]:team.slice(0,z).filter(b=>!spAllowed(SP[b.sp],off)),none=!team.some(b=>spAllowed(SP[b.sp],off));
 const how=chalHow(n);
 MPEEK=$('#modal')?.classList.contains('on');try{modal(`<h3 data-toast="${esc(n.rm)}">${esc(n.nm)} challenges you!</h3><p>${n.dr?'A draft battle: you both ban 2, then pick your teams from a shared pool.':'Battle now? You keep your own team.'}</p>${how.length?`<div class="chips tChips">${how.map(t=>`<span class="chip">${t}</span>`).join('')}</div>`:''}${off.length?`<div class="ruleNote"><span class="segLabel">${n.dr?'Left out of the pool':'Their rules switch off'}</span><div class="chips">${off.map(k=>`<span class="chip offChip">${SP_GROUPS.find(g=>g[0]===k)[1]}</span>`).join('')}</div>${out.length?`<p class="sm">${none?'None of your Pokémon are allowed, so your whole team battles anyway.':esc(out.map(b=>b.nick||SP[b.sp].n).join(', '))+(out.length>1?' sit':' sits')+' out; your bench fills in.'}</p>`:''}</div>`:''}
 <div class="row"><button class="pri" id="tacc">Accept</button><button id="tview">View profile</button><button id="tno">Decline</button></div>`,()=>{
  $('#tacc').onclick=()=>{closeAllModals();acceptChallenge(n)};$('#tno').onclick=()=>{closeModal();declineChallenge(n)};
  $('#tview').onclick=()=>{closeAllModals();openProfile({peer:n.peer})}})}finally{MPEEK=false}}
function acceptChallenge(n){if(!NET.incoming.some(x=>x.rm===n.rm)){modal('<h3>Challenge over</h3><p>That challenge was cancelled.</p><button id="mclose">OK</button>');return}joinGame(n.rm,false,{draft:n.dr});if(view!=='online'&&!n.dr)go('online')}
function declineChallenge(n){NET.declined.add(n.rm);NET.dec={to:n.peer,rm:n.rm,at:Date.now()};lobbyPresence();onLobby();
 setTimeout(()=>{if(NET.dec?.rm===n.rm){NET.dec=null;lobbyPresence()}},60e3)}
function newCode(){return Array.from({length:5},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random()*32)]).join('')}
function challenge(peer){
 if(B?.live||NET.game)return;
 if(NET.status==='off'){modal('<h3>Offline</h3><p>Join the same Wi-Fi as the other player.</p><button id="mclose">OK</button>');return}
 const p=(NET.players||[]).find(x=>x.peer===peer&&!x.me);
 if(!p){modal('<h3>Not nearby</h3><p>That player is not on this Wi-Fi right now.</p><button id="mclose">OK</button>');return}
 if(p.st==='battle'){modal(`<h3>${esc(p.nm)} is in a battle</h3><p>Try again when it is over.</p><button id="mclose">OK</button>`);return}
 if(p.old){modal(`<h3>Different game versions</h3><p>${esc(p.nm)} plays another version of the game. Update it on both devices to battle each other.</p><button id="mclose">OK</button>`);return}
 const rm=newCode(),n=Math.min(cfg.fmt|0||1,cfg.size);NET.inv={to:peer,rm,at:Date.now(),nm:p.nm,bn:[...cfg.ban],dr:!!cfg.draft,f:n,z:cfg.size,lv:cfg.lvl,sd:!!cfg.std};lobbyPresence();friendsPing();
 Promise.resolve(joinGame(rm,true,{draft:!!cfg.draft})).catch(()=>{}).then(()=>{if(!NET.game&&NET.inv?.rm===rm){NET.inv=null;lobbyPresence();friendsPing();if(view==='online')renderOnlineLists()}});if(view!=='online')go('online');
 // No answer in 5 minutes: the challenge ends (their game stops showing it then too).
 setTimeout(()=>{if(NET.inv?.rm!==rm||!NET.game||NET.game.started)return;const who=NET.inv.nm;leaveGame();modal(`<h3>No answer</h3><p>${esc(who)} didn’t answer your challenge, so it was cancelled.</p><button id="mclose">OK</button>`)},5*60e3+2e3)}
const avatar=(pid,sh)=>`<span class="avatar">${pid&&dexIndex.has(pid)?sprite({sp:dexIndex.get(pid),shiny:!!sh},true,false,true):''}</span>`;
// The profile Pokémon: any Pokémon the player picked, otherwise the first one on the team.
function myLead(){const p=ME.pick?.p;return p&&dexIndex.has(p)?p:SP[team[0]?.sp]?.pid||0}
function myLeadShiny(){const p=ME.pick?.p;return p&&dexIndex.has(p)?!!ME.pick.sh:!!team[0]?.shiny}
// Small square buttons with a picture; the name of each shows on hover and is read out by screen readers.
const iconBtn=(name,attrs,label,cls='')=>`<button class="iconBtn ${cls}" ${attrs} aria-label="${esc(label)}" title="${esc(label)}">${icon(name)}</button>`;
const chalBtn=(peer,nm,busy,waiting)=>iconBtn(waiting?'wait':'swords',`data-chal="${esc(peer)}" ${busy?'disabled':''}`,waiting?'Waiting for '+nm:'Challenge '+nm,'blu');
const stWord=st=>st==='battle'?'In a battle':st==='idle'?'Available':'Not nearby';
function playerRow(p){
 const busy=p.st==='battle'||!!NET.game||!!B?.live,waiting=NET.inv?.to===p.peer,friend=!p.me&&isFriend(p.peer);
 return `<div class="playerRow${p.me?' me':''}"><button type="button" class="pOpen" data-pv="${esc(p.peer)}" aria-label="View ${esc(p.nm)}’s profile"><span class="avWrap">${avatar(p.lead,p.sh)}<i class="aDot ${p.st}"></i></span>
  <span class="pInfo"><b>${esc(p.nm)}${friend?`<span class="fMark" title="Friend">${icon('friends')}</span>`:''}</b>${p.tt?`<span class="titleTag">${esc(p.tt)}</span>`:''}
   <span class="pMeta"><span class="status ${p.st}"><i></i>${p.old&&!p.me?'Different version':stWord(p.st)}</span><span class="rec">${p.w}W · ${p.l}L</span></span></span></button>
  <div class="pBtns">${chalBtn(p.peer,p.nm,busy,waiting)+(friend?'':iconBtn('userPlus',`data-add="${esc(p.peer)}"`,'Add '+p.nm+' as a friend'))}</div></div>`;
}
function friendRow(f){
 const p=(NET.players||[]).find(x=>x.peer===f.id&&!x.me),st=p?p.st:'off',busy=!p||p.st==='battle'||!!NET.game||!!B?.live,waiting=NET.inv?.to===f.id;
 const who=`<span class="avWrap">${avatar(f.lead,f.sh)}<i class="aDot ${st}"></i></span><span class="pInfo"><b>${esc(f.nm)}</b><span class="status ${st}"><i></i>${stWord(st)}</span></span>`;
 // Nearby: tap for the profile (Remove friend is there). Away: a hold on the row offers to remove them.
 return `<div class="playerRow friendRow${st==='off'?' away':''}">${p?`<button type="button" class="pOpen" data-pv="${esc(f.id)}" aria-label="View ${esc(f.nm)}’s profile">${who}</button>`:`<span class="pOpen">${who}</span>`}
  <div class="pBtns">${p?chalBtn(f.id,f.nm,busy,waiting):''}${typeof ghMap==='function'&&ghMap()[f.id]?.team?.length?iconBtn('ghost',`data-ghost="${esc(f.id)}"`,'Battle '+f.nm+'’s ghost','ghostBtn'):''}${p?'':iconBtn('userMinus',`data-unfriend="${esc(f.id)}"`,'Remove '+f.nm+' from friends')}</div></div>`;
}
const liveCount=()=>{const off=NET.status==='off',wait=NET.status==='starting',n=(NET.players||[]).filter(p=>!p.me).length;return `<span class="dot ${off||wait?'':'on'}"></span>${off?'Offline':wait?'Searching…':n+' nearby'}`};
function browserCard(){
 if(NET.native)return '';
 if(NET.via==='tabs')return `<section class="card fCard offlineCard"><div class="fHead"><span class="rIco">${icon('friends')}</span><div><h3>Playing in a browser</h3><small>Only tabs on this computer show up here.</small></div></div></section>`;
 const urls=NET.via==='wifi'&&NET.status!=='off'?(NET.lanUrls||[]):[];
 if(!urls.length)return '';
 return `<section class="card fCard inviteCard"><div class="fHead"><span class="rIco">${icon('userPlus')}</span><div><h3>Invite on this Wi-Fi</h3><small>Friends open this link in a browser on the same Wi-Fi.</small></div></div>
 ${urls.map(u=>`<div class="inviteLink"><b>${esc(u)}</b><button type="button" class="iconBtn" data-copy="${esc(u)}" aria-label="Copy link" title="Copy link">${icon('copy')}</button></div>`).join('')}</section>`;
}
// Which list shows on a phone: players nearby or your friends. Computers show both side by side.
let fTab='players';
function onlineV(){
 const off=NET.status==='off',tab=(k,ic,label,id)=>`<button type="button" role="tab" id="ftab-${k}" data-ftab="${k}" aria-selected="${fTab===k}" aria-controls="fpane-${k}">${icon(ic)}<span>${label}</span><b class="fTabN" id="${id}"></b></button>`;
 return `<div class="sectionHead pageTop"><h2>Friends</h2><span class="liveCount" id="liveCount">${liveCount()}</span></div>
 <div class="fPage"><div id="ilist"></div><div id="gstat">${NET.game?gameStatus():rejoinBox()}</div>
 ${off&&NET.via==='wifi'?`<section class="card fCard offlineCard"><div class="fHead"><span class="rIco">${icon('warn')}</span><div><h3>Can’t reach the game computer</h3><small>Check the game is still running on that computer.</small></div></div></section>`:off?`<section class="card fCard offlineCard"><div class="fHead"><span class="rIco">${icon('warn')}</span><div><h3>${NET.denied?'Allow Local Network':'Connect to Wi-Fi'}</h3><small>${NET.denied?'In the iPhone’s Settings, open Pokémon Rift and switch on Local Network.':'Join the same Wi-Fi or hotspot as other players.'}</small></div></div></section>`:''}
 <div class="fBoard" id="fBoard" data-tab="${fTab}">
  <div class="fTabs" role="tablist" aria-label="Lists">${tab('players','friends','Nearby','pcountT')}${tab('friends','userPlus','Friends','fcountT')}</div>
  <section class="card fCard playersCard" id="fpane-players" role="tabpanel" aria-labelledby="ftab-players"><div class="fHead"><span class="rIco">${icon('friends')}</span><h3>Players nearby</h3><span class="fCount" id="pcount"></span>
   <label class="fSearch">${icon('search')}<input id="psearch" type="search" placeholder="Search players" aria-label="Search players" autocomplete="off" value="${esc(NET.search||'')}"></label></div><div id="plist" class="playerList"></div></section>
  <section class="card fCard friendsCard" id="fpane-friends" role="tabpanel" aria-labelledby="ftab-friends"><div class="fHead"><span class="rIco">${icon('userPlus')}</span><h3>My friends</h3><span class="fCount" id="fcount"></span></div><div id="flist" class="playerList"></div></section>
 </div><p id="friendMessage" role="status" class="sm fMsg"></p>
 ${browserCard()}</div>`
}
const fEmpty=(ic,t,sub)=>`<div class="fEmpty"><span class="rIco">${icon(ic)}</span><b>${t}</b><small>${sub}</small></div>`;
function renderOnlineLists(){
 const pl=$('#plist');if(!pl)return;
 const lc=$('#liveCount');if(lc)lc.innerHTML=liveCount();
 const q=(NET.search||'').trim().toLowerCase(),rank=p=>p.st==='battle'?3:isFriend(p.peer)?1:2;
 const list=(NET.players||[]).filter(p=>!p.me&&(!q||p.nm.toLowerCase().includes(q))).sort((a,b)=>rank(a)-rank(b)||a.nm.localeCompare(b.nm));
 pl.innerHTML=list.map(playerRow).join('')||(NET.status==='off'&&!q?'':fEmpty('friends',q?'No player matches “'+esc(q)+'”':'No one else nearby yet',q?'Try another name.':'Players on the same Wi-Fi show up here.'));
 const pc=$('#pcount');if(pc)pc.textContent=list.length||'';const pt=$('#pcountT');if(pt)pt.textContent=list.length||'';
 const il=$('#ilist');
 if(il)il.innerHTML=(NET.incoming||[]).map(n=>`<div class="challengeRow"><span class="rIco">${icon('swords')}</span><span class="chText"><b>${esc(n.nm)}</b> challenges you${n.dr?' to a draft':''}!${chalRules(n)}</span><div class="pBtns">${iconBtn('swords',`data-acc="${esc(n.rm)}"`,'Accept','pri')}${iconBtn('eye',`data-pv="${esc(n.peer)}"`,'View profile')}${iconBtn('close',`data-no="${esc(n.rm)}"`,'Decline')}</div></div>`).join('');
 const fl=$('#flist'),fr=myFriends();
 if(fl){const avail=f=>(NET.players||[]).some(p=>p.peer===f.id)?0:1;
  fl.innerHTML=fr.sort((a,b)=>avail(a)-avail(b)||a.nm.localeCompare(b.nm)).map(friendRow).join('')||fEmpty('userPlus','No friends yet','Add players nearby with the + button.');const fc=$('#fcount');if(fc)fc.textContent=fr.length||'';const ft=$('#fcountT');if(ft)ft.textContent=fr.length||''}
 bindLists();
}
// Buttons in player lists, friend lists and battle history.
function bindLists(){friendsPing();
 document.querySelectorAll('[data-pv]').forEach(b=>b.onclick=()=>openProfile({peer:b.dataset.pv}));
 document.querySelectorAll('[data-ghost]').forEach(b=>b.onclick=()=>startGhost(b.dataset.ghost));
 document.querySelectorAll('[data-chal]').forEach(b=>b.onclick=()=>challenge(b.dataset.chal));
 document.querySelectorAll('[data-acc]').forEach(b=>b.onclick=()=>{const n=NET.incoming.find(x=>x.rm===b.dataset.acc);if(n)acceptChallenge(n)});
 document.querySelectorAll('[data-no]').forEach(b=>b.onclick=()=>{const n=NET.incoming.find(x=>x.rm===b.dataset.no);if(n)declineChallenge(n)});
 document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const p=(NET.players||[]).find(x=>x.peer===b.dataset.add);if(p){addFriend(p);feedback(p.nm+' is now your friend.')}});
 document.querySelectorAll('[data-unfriend]').forEach(b=>b.onclick=()=>{const f=myFriends().find(x=>x.id===b.dataset.unfriend);if(f)askYesNo('Remove friend?',f.nm+' will no longer be in your friends list.','Remove').then(yes=>{if(yes)removeFriend(f.id)})});
 document.querySelectorAll('[data-go2]').forEach(b=>{if(!b.onclick)b.onclick=()=>go(b.dataset.go2)});
}
function bindOnline(){
 if($('#gcancel'))$('#gcancel').onclick=leaveGame;if($('#gdraft'))$('#gdraft').onclick=()=>openMode('draft');
 if($('#rejoin'))$('#rejoin').onclick=rejoinBattle;
 document.querySelectorAll('[data-ftab]').forEach(b=>b.onclick=()=>{fTab=b.dataset.ftab;$('#fBoard').dataset.tab=fTab;document.querySelectorAll('[data-ftab]').forEach(x=>x.setAttribute('aria-selected',x===b))});
 const s=$('#psearch');if(s)s.oninput=()=>{NET.search=s.value;renderOnlineLists()};
 document.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{const t=b.dataset.copy;let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch(_){const x=document.createElement('textarea');x.value=t;x.style.cssText='position:fixed;opacity:0';document.body.appendChild(x);x.select();try{ok=document.execCommand('copy')}catch(__){}x.remove()}
  b.classList.toggle('done',ok);b.title=ok?'Copied':'Copy link';b.setAttribute('aria-label',b.title);if(ok)setTimeout(()=>{b.classList.remove('done');b.title='Copy link';b.setAttribute('aria-label','Copy link')},1600)});
 renderOnlineLists();
}

// ---------- profiles ----------
// What other players see: asked for straight from this device.
function publicMe(){return {name:myName(),about:ME.about,joined:ME.joined,team:liteTeam(),stats:myStats(),history:myHistory(15).map(({d,...x})=>d?{...x,d:{...d,log:undefined,coach:undefined}}:x),lead:myLead(),sh:myLeadShiny()?1:0,cups:typeof myTrophies==='function'?myTrophies().length:0,tt:myTitle()}}
function selfData(){return {...publicMe(),history:myHistory(30),peer:PEER}}
// A profile that came over the network: keep only what the screens expect.
const num=(v,lo=-1e6,hi=1e6)=>clamp(Math.round(+v)||0,lo,hi),str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const cleanLite=l=>(Array.isArray(l)?l:[]).slice(0,6).filter(x=>x&&typeof x==='object').map(x=>({p:num(x.p,0,1e5),n:str(x.n,40),ab:typeof x.ab==='string'&&/^pk_[a-z0-9]{1,40}$/.test(x.ab)?x.ab:Number.isInteger(x.ab)?x.ab:undefined,it:str(x.it,30),g:str(x.g,2),sh:x.sh===1?1:0,m:(Array.isArray(x.m)?x.m:[]).slice(0,4).map(n=>num(n,0,1e5))}));
const rate1=v=>v==null||!isFinite(+v)?null:Math.round(clamp(+v,1,10)*10)/10;
// A battle side: each Pokémon, with how it did when the battle saved it (hp missing on older battles).
const cleanBSide=l=>(Array.isArray(l)?l:[]).filter(x=>x&&typeof x==='object').slice(0,6).map(x=>{const m=cleanLite([x])[0];if(x.hp==null)return m;
 return{...m,hp:num(x.hp,0,100),ko:num(x.ko,0,6),out:num(x.out,0,1e6),in:num(x.in,0,1e6),r:rate1(x.r),role:str(x.role,12)}});
const cleanHit=(o,p)=>o&&typeof o==='object'?{k:num(o.k,0,1),i:num(o.i,0,5),p:num(o.p,...p),...(o.mv!=null?{mv:str(o.mv,40),on:str(o.on,40)}:{})}:null;
const cleanDetail=d=>!d||typeof d!=='object'?undefined:{lv:num(d.lv,1,100),diff:['easy','normal','hard'].includes(d.diff)?d.diff:'',ff:num(d.ff,-1,1),start:str(d.start,40),
 rt:(Array.isArray(d.rt)?d.rt:[]).slice(0,2).map(rate1),hit:cleanHit(d.hit,[0,1000]),close:cleanHit(d.close,[1,100]),ar:d.ar&&typeof d.ar==='object'?{n:str(d.ar.n,40),ko:num(d.ar.ko,0,12)}:null,mo:Array.isArray(d.mo)&&d.mo.length>1?d.mo.slice(0,300).map(p=>Array.isArray(p)?[num(+p[0]*100,-600,600)/100,num(p[1],0,6),num(p[2],0,6)]:[0,0,0]):null};
function cleanProfile(d){
 d=d&&typeof d==='object'?d:{};const s=d.stats&&typeof d.stats==='object'?d.stats:{},wld=o=>({w:num(o?.w,0),l:num(o?.l,0),d:num(o?.d,0)});
 const stats={played:num(s.played,0),wins:num(s.wins,0),losses:num(s.losses,0),draws:num(s.draws,0),streak:num(s.streak),best:num(s.best,0),
  fmt:{1:wld(s.fmt?.[1]),2:wld(s.fmt?.[2]),3:wld(s.fmt?.[3])},practice:wld(s.practice),top:(Array.isArray(s.top)?s.top:[]).slice(0,3).map(t=>({p:num(t?.p,0,1e5),n:num(t?.n,0)}))};
 const history=(Array.isArray(d.history)?d.history:[]).slice(0,30).map(x=>({at:num(x?.at,0,1e14),kind:x?.kind==='online'?'online':'rival',fmt:num(x?.fmt,1,3),turns:num(x?.turns,0,9999),
  result:['win','loss','draw'].includes(x?.result)?x.result:'draw',opp:str(x?.opp,24)||'Trainer',md:str(x?.md,24),mine:cleanBSide(x?.mine),theirs:cleanBSide(x?.theirs),d:cleanDetail(x?.d)}));
 return {name:str(d.name,24)||'Trainer',about:str(d.about,160),joined:num(d.joined,0,1e14),team:cleanLite(d.team),stats,history,lead:num(d.lead,0,1e5),sh:d.sh===1?1:0,cups:num(d.cups,0,999),tt:titleOf(d.tt)?d.tt:''};
}
// Back from a profile returns to where it was opened, without leaving a step that leads back into it.
function profileBack(){const to=NET.viewing?.back||'online';if(NAV.at(-1)?.v===to)NAV.pop();go(to,true)}
function openProfile(by){
 if(by.peer===PEER)return go('account');
 NET.viewing={by,data:null,error:'',back:view==='profile'?NET.viewing?.back||'online':view==='battle'?'home':view};
 go('profile');loadProfile();
}
async function loadProfile(){
 const v=NET.viewing;if(!v)return;
 try{
  if(!NET.room)throw Error('Not connected.');
  const d=cleanProfile(await NET.room.ask(v.by.peer,'profile'));if(NET.viewing!==v)return;v.data={...d,peer:v.by.peer};v.error='';
 }catch(e){if(NET.viewing!==v)return;v.error=e.message||'Could not load this profile.'}
 if(view==='profile')render();
}
function accountView(){return profileBody(selfData(),true)}
function bindAccount(){bindProfile()}
function profileV(){
 const v=NET.viewing||{},d=v.data;
 if(!d)return `<div class="sectionHead pageTop"><button class="quiet" id="pBack">${icon('back')}Back</button></div><section class="card"><p class="${v.error?'':'mute'}">${esc(v.error||'Loading profile…')}</p>${v.error?'<button id="pRetry">Try again</button>':''}</section>`;
 return profileBody(d,false)
}
const ago=t=>{const s=(Date.now()-t)/1000;if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+' min ago';if(s<86400)return Math.floor(s/3600)+' h ago';if(s<7*86400)return Math.floor(s/86400)+' d ago';return new Date(t).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})};
const monOf=x=>x&&dexIndex.has(x.p)?{sp:dexIndex.get(x.p),shiny:x.sh===1}:null;
const tinyTeam=list=>`<span class="tinyTeam">${(list||[]).map(x=>{const b=monOf(x);return b?`<span class="tiny" title="${esc(x.n||SP[b.sp].n)}">${sprite(b,true)}</span>`:''}).join('')}</span>`;
function monCard(x){
 const b=monOf(x);if(!b)return '';const s=SP[b.sp],moves=(x.m||[]).map(n=>MV[moveIndex.get(n)]).filter(Boolean),it=x.it&&x.it!=='none'&&IT[x.it];
 return `<div class="pfMon" data-info="s:${b.sp}" style="--type:${TC[s.ty[0]]}"><div class="pfMonTop">${sprite(b,true,false,true)}<div class="pfMonName"><b>${esc(x.n||s.n)}${b.shiny?icon('sparkle'):''}</b><span class="chips">${s.ty.map(tchip).join('')}</span></div></div>
 <p class="pfMonMeta">${AB[x.ab]?`<span>${esc(AB[x.ab][0])}</span>`:''}${it?`<span class="monIt">${itemIcon(x.it)}${esc(itemName({},x.it))}</span>`:''}</p>
 ${moves.length?`<div class="pfMoves">${moves.map(m=>`<span style="--type:${TC[m.t]}">${esc(m.n)}</span>`).join('')}</div>`:''}</div>`
}
const fmtName=f=>{const n=FMT[f]||'';return n&&n[0].toUpperCase()+n.slice(1)};
// The record in detail: streaks, each battle type and the most used Pokémon. The headline numbers sit in the header.
function statsCard(st){
 const streak=st.streak>1?st.streak+' wins':st.streak<-1?(-st.streak)+' losses':st.streak===1?'1 win':st.streak===-1?'1 loss':'—';
 const rec=r=>r.w+'W '+r.l+'L'+(r.d?' '+r.d+'D':'');
 const fmtRow=f=>{const r=st.fmt[f],n=r.w+r.l+r.d;return n?`<div class="fmtRow"><span>${fmtName(f)}</span><span class="bar"><i style="width:${Math.round(r.w*100/n)}%"></i></span><span class="sm">${rec(r)}</span></div>`:''};
 const fm=[1,2,3].map(fmtRow).join(''),cell=(v,l)=>`<div class="pfCell"><b>${v}</b><small>${l}</small></div>`;
 return `<section class="card pfRecord" data-pane="record"><div class="fHead"><span class="rIco">${icon('trophy')}</span><h3>Record</h3></div>
 <div class="pfCells three">${cell(streak,'Streak')}${cell(st.best||'—','Best streak')}${cell(st.played?st.wins+'–'+st.losses+(st.draws?'–'+st.draws:''):'0',st.draws?'W–L–D':'W–L')}</div>
 ${fm?`<h4>Against players, by battle type</h4><div class="fmtList">${fm}</div>`:st.played?'':'<p class="pfNone">No battles against players yet. Challenge someone nearby from the Friends page.</p>'}
 ${st.top.length?`<h4>Most used</h4><div class="pfTop3">${st.top.map(t=>{const b=monOf(t);return b?`<div class="pfTopMon" data-info="s:${b.sp}">${sprite(b,true)}<span><b>${esc(SP[b.sp].n)}</b><small>${t.n} battle${t.n===1?'':'s'}</small></span></div>`:''}).join('')}</div>`:''}</section>`
}
function historyCard(h){
 return `<section class="card pfHist" data-pane="history"><div class="fHead"><span class="rIco">${icon('clock')}</span><h3>Battle history</h3><span class="fCount">${h.length||''}</span></div>
 ${h.length?`<div class="pfHList">${h.map((x,i)=>`<button type="button" class="pfH ${x.result}${i>7?' hMore':''}" data-hi="${i}" aria-label="Battle details: ${x.result==='win'?'won':x.result==='loss'?'lost':'draw'} against ${esc(x.opp)}, ${ago(x.at)}"><span class="pfRes">${x.result==='win'?'W':x.result==='loss'?'L':'D'}</span>
 <div class="pfHMain"><b>vs ${esc(x.opp)}</b><small>${x.md?esc(x.md):x.kind==='rival'?'Vs computer':'Player'} · ${fmtName(x.fmt)} · ${x.turns} turn${x.turns===1?'':'s'} · ${ago(x.at)}</small></div>
 <div class="hTeams">${tinyTeam(x.mine)}<i>vs</i>${tinyTeam(x.theirs)}</div><span class="pfGo">${icon('arrow')}</span></button>`).join('')}</div>${h.length>8?`<button class="quiet hAll" id="hAll">Show ${h.length-8} more</button>`:''}`:fEmpty('clock','No battles yet','Finished battles show up here.')}</section>`
}
// ---------- battle details window ----------
// Opened from a profile's battle history. who: the profile's name, or null for your own battles ("You").
// Older battles were saved with only the teams, so the window shows what each battle has.
let bsTab='sum';
function battleSheet(x,who){
 if(!x)return;const d=x.d,full=!!d&&x.mine.some(m=>m.hp!=null),self=who==null,names=[self?'You':who,x.opp],sides=[x.mine,x.theirs];
 const owner=k=>k===0&&self?'Your':esc(names[k])+"’s",pic=(m,cls='hlPic')=>{const b=monOf(m);return `<span class="${cls}">${b?sprite(b,true):''}</span>`};
 const mon=(k,i)=>sides[k]?.[i],mName=m=>esc(m?.n||(m&&dexIndex.has(m.p)?SP[dexIndex.get(m.p)].n:'?'));
 const won=x.result==='win',lost=x.result==='loss',when=new Date(x.at);
 const head=self?(won?'You won!':lost?'You lost':'A draw'):`${esc(who)} ${won?'won':lost?'lost':'drew'}`;
 const chips=[x.md?x.md:x.kind==='rival'?'Vs computer'+({easy:' · Easy',normal:' · Normal',hard:' · Hard'}[d?.diff]||''):'Nearby player',fmtName(x.fmt)+' battle',`${x.turns} turn${x.turns===1?'':'s'}`,d?.lv?'Level '+d.lv:'',d?.start?d.start:''].filter(Boolean);
 const ff=d&&d.ff>=0?`<span class="ff">${icon('flag')}${d.ff===0&&self?'You':esc(names[d.ff])} forfeited</span>`:'';
 const left=k=>sides[k].filter(m=>m.hp>0).length;
 const strip=k=>`<span class="bdStripBox"><span class="bdStrip" data-n="${Math.min(6,sides[k].length)}">${sides[k].map(m=>`<span class="bdMon${full&&!m.hp?' out':''}"${monOf(m)?` data-info="s:${monOf(m).sp}"`:''} title="${mName(m)}${full&&!m.hp?' · fainted':''}">${pic(m,'bdPic')}</span>`).join('')}</span></span>`;
 const side=k=>`<div class="bdSide ${k?'foe':'you'}"><span class="bdWho">${esc(names[k])}</span>${full?`<b>${left(k)}</b>`:''}${strip(k)}</div>`;
 const hero=`<div class="bdHero ${won?'win':lost?'loss':'draw'}"><div class="bdTitle"><h3>${head}</h3><small>against <b>${esc(x.opp)}</b> · ${esc(when.toLocaleString(undefined,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}))}</small></div>
  <div class="bdChips">${chips.map(c=>`<span>${esc(c)}</span>`).join('')}${ff}${self&&x.turns&&typeof rpOf==='function'&&rpOf(x)?`<button type="button" class="bdReplay" id="bdReplay">${icon('play')}Replay</button>`:''}</div>
  ${full?`<div class="bdScore">${side(0)}<i>–</i>${side(1)}</div><small class="bdNote">Pokémon left standing</small>`:''}</div>`;
 if(!full){modal(`<div class="sectionHead sheetHead"><h2>Battle details</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div><div class="bdSheet">${hero}
  ${[0,1].map(k=>`<section class="bdTeam"><h4>${owner(k)} team</h4><div class="bdPlain">${sides[k].map(m=>`<span${monOf(m)?` data-info="s:${monOf(m).sp}"`:''}>${pic(m,'bdPic')}<b>${mName(m)}</b></span>`).join('')}</div></section>`).join('')}
  <p class="bdOld">${icon('clock')}This battle was played before full details were saved. Battles from now on keep each Pokémon’s result, the highlights, ratings and the turn-by-turn log.</p></div>`);return}
 // Summary: ratings, highlights and (your own battles) the coach's advice.
 const rated=k=>sides[k].map((m,i)=>({m,i})).filter(o=>o.m.r!=null).sort((a,b)=>b.m.r-a.m.r||b.m.ko-a.m.ko||b.m.out-a.m.out)[0];
 const mvpK=lost?1:0,mvp=rated(mvpK);
 const hl=(label,m,main,sub)=>`<div class="hl" style="--type:${m&&monOf(m)?TC[SP[monOf(m).sp].ty[0]]:'#ffbc54'}">${m?pic(m):`<span class="hlPic hlIcon">${icon('arena')}</span>`}<div><span class="micro">${label}</span><b>${main}</b>${sub?`<small>${sub}</small>`:''}</div></div>`;
 const hits=[mvp&&mvp.m.out?hl(`${mvpK===0&&self?'':esc(names[mvpK])+'’s '}MVP`,mvp.m,mName(mvp.m),`${mvp.m.ko} KO${mvp.m.ko===1?'':'s'} · ${mvp.m.out} damage`):'',
  d.hit&&mon(d.hit.k,d.hit.i)?hl('Biggest hit',mon(d.hit.k,d.hit.i),`${owner(d.hit.k)} ${mName(mon(d.hit.k,d.hit.i))}`,`${esc(d.hit.mv)} · ${d.hit.p}% to ${esc(d.hit.on)}`):'',
  d.close&&mon(d.close.k,d.close.i)?hl('Closest call',mon(d.close.k,d.close.i),`${owner(d.close.k)} ${mName(mon(d.close.k,d.close.i))}`,`held on at ${d.close.p}% HP`):'',
  d.ar?hl('Decisive arena',null,esc(d.ar.n),`${d.ar.ko} knockout${d.ar.ko===1?'':'s'} there`):''].join('');
 const rate=k=>d.rt?.[k]==null?'':`<div class="bdRate"><span class="micro">${k===0&&self?'You':esc(names[k])}</span><b class="rate ${rateCls(d.rt[k])}">${d.rt[k].toFixed(1)}</b><small>${rateWord(d.rt[k])} battle</small></div>`;
 const c=d.coach,coach=self&&c?`<section class="bdCoach"><h4>${icon('search')}How to do better next time</h4>${c.v?`<p class="coachVerdict">${esc(c.v)}</p>`:''}${c.it.length?`<ol class="coach">${c.it.map(t=>`<li class="c-${esc(t.k)}"><div class="cHead">${t.t?`<span class="cTurn">Turn ${t.t}</span>`:''}<b>${esc(t.h)}</b></div><p>${esc(t.x)}</p></li>`).join('')}</ol>`:'<p class="coachNone">No clear mistakes: every choice was about as good as anything else you could have done.</p>'}</section>`:'';
 const sum=!x.turns?`<div class="noPlay">${icon('flag')}<p><b>No turns were played.</b> There is nothing to rate.</p></div>`:`<div class="bdRates">${rate(0)}${rate(1)}</div>${hits?`<div class="hlGrid bdHl">${hits}</div>`:''}${d.mo?momentumHTML(d.mo,momMarks(c?.it),x.opp):''}${coach}`;
 // Pokémon: one row each, with health, knockouts, damage bars on one scale, moves and rating.
 const top=Math.max(1,...sides.flat().flatMap(m=>[m.out,m.in]));
 const bar=(label,cls,v)=>`<span class="sbBar ${cls}"><small>${label}</small><span><i style="width:${v?Math.max(3,v/top*100):0}%"></i></span><b>${v}</b></span>`;
 const row=m=>{const mv=(m.m||[]).map(n=>MV[moveIndex.get(n)]).filter(Boolean),it=m.it&&m.it!=='none'&&IT[m.it];
  return `<li class="sbRow bdRow${m.hp?'':' out'}"${monOf(m)?` data-info="s:${monOf(m).sp}"`:''}>${pic(m)}<div class="sbName"><b>${mName(m)}${m.sh?icon('sparkle'):''}</b><small>${m.hp?m.hp+'% HP':m.ff?'Forfeited':'Fainted'}${m.ko?` <span class="sbKO">${m.ko} KO${m.ko===1?'':'s'}</span>`:''}${m.role?`<span class="bdRole">${esc(m.role)}</span>`:''}</small></div>
  <div class="sbBars">${bar('Dealt','dealt',m.out)}${bar('Taken','taken',m.in)}</div>${m.r==null?'<span class="rate none" title="Didn’t get to battle">–</span>':`<span class="rate ${rateCls(m.r)}">${m.r.toFixed(1)}</span>`}
  ${mv.length||it?`<div class="bdKit">${it?`<span class="monIt">${itemIcon(m.it)}${esc(itemName({},m.it))}</span>`:''}${mv.map(v=>`<span class="bdMv" style="--type:${TC[v.t]}">${esc(v.n)}</span>`).join('')}</div>`:''}</li>`};
 const mons=[0,1].map(k=>`<section class="bdTeam ${k?'foe':'you'}"><h4>${owner(k)} team<span>${left(k)} of ${sides[k].length} left</span></h4><ul class="board">${sides[k].map(row).join('')}</ul></section>`).join('');
 // Turn by turn, in the order it happened (kept for your own latest battles).
 const lc={who:(y,n,low)=>y==null?esc(n):y?`${low?'your':'Your'} ${esc(n)}`:`${esc(x.opp)}’s ${esc(n)}`,side:y=>y?'You':esc(x.opp),
  pic:(y,n)=>{const m=y==null?null:sides[y?0:1].find(o=>o.n===n),b=monOf(m);return b?`<span class="lgPic">${sprite(b,true)}</span>`:''}};
 const log=d.log?.length?`<div class="bdLog">${d.log.map(t=>turnHTML(t.n,t.r.map(r=>logRow(r,lc)).join(''))).join('')}</div>`
  :`<p class="bdOld">${icon('clock')}${self?'Turn-by-turn logs are kept for your latest 25 battles.':'Turn-by-turn logs stay on the device of the player who battled.'}</p>`;
 const T=[['sum','Summary'],['mons','Pokémon'],...(d.log?.length||self?[['log','Turn by turn']]:[])];if(!T.some(t=>t[0]===bsTab))bsTab='sum';
 modal(`<div class="sectionHead sheetHead"><h2>Battle details</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
 <div class="bdSheet" id="bdSheet" data-tab="${bsTab}">${hero}
 <div class="bdTabs" role="tablist" aria-label="Battle details">${T.map(([k,l])=>`<button type="button" role="tab" data-bdt="${k}" aria-selected="${bsTab===k}">${l}${k==='log'&&d.log?.length?`<b class="fTabN">${d.log.filter(t=>t.n).length}</b>`:''}</button>`).join('')}</div>
 <div class="bdPane" data-p="sum">${sum}</div><div class="bdPane bdMons" data-p="mons">${mons}</div><div class="bdPane" data-p="log">${log}</div></div>`,
 ()=>{stickTabs('.bdTabs');bindMomentum($('#modalc'));const rb=$('#bdReplay');if(rb)rb.onclick=()=>replayOpen(rpOf(x));
  document.querySelectorAll('[data-bdt]').forEach(b=>b.onclick=()=>{bsTab=b.dataset.bdt;$('#bdSheet').dataset.tab=bsTab;document.querySelectorAll('[data-bdt]').forEach(o=>o.setAttribute('aria-selected',o===b));const p=document.querySelector(`.bdPane[data-p="${bsTab}"]`),gap=p.getBoundingClientRect().top-$('.bdTabs').getBoundingClientRect().bottom-10;if(gap<0)$('#modalc').scrollTop+=gap})});
}
// Which part a phone shows under the header: the team, the record or the battle history. Computers show them all.
let pTab='team',pfCtx={hist:[],who:null};
function profileBody(d,self){
 const p=!self&&(NET.players||[]).find(x=>x.peer===d.peer&&!x.me),st=self?(B?.online&&B.live?'battle':NET.status==='off'?'off':'idle'):p?p.st:'off',lead=d.lead||d.team?.[0]?.p,sh=d.lead?d.sh:d.team?.[0]?.sh;
 const canChal=!self&&p&&p.st!=='battle'&&!NET.game&&!B?.live,id=lead&&dexIndex.has(lead)?dexIndex.get(lead):null,ty=id!=null?SP[id].ty:[0],team=d.team||[],s=d.stats,pr=s.practice;
 pfCtx={hist:d.history||[],who:self?null:d.name};
 const cell=(v,l,cls='')=>`<div class="pfCell ${cls}"><b>${v}</b><small>${l}</small></div>`;
 const tab=(k,l,n)=>`<button type="button" role="tab" data-ptab="${k}" aria-selected="${pTab===k}">${l}${n?`<b class="fTabN">${n}</b>`:''}</button>`;
 const inc=!self&&(NET.incoming||[]).find(x=>x.peer===d.peer);
 const actions=self?'':`<div class="pActions">${inc?`<button class="pri" data-acc="${esc(inc.rm)}">${icon('swords')}Accept challenge</button><button data-no="${esc(inc.rm)}">${icon('close')}Decline</button>`:`<button class="pri" id="pChal" ${canChal?'':'disabled'}>${icon('swords')}Challenge</button>`}${isFriend(d.peer)?iconBtn('userMinus','id="pUnfriend"','Remove friend'):`<button id="pAdd">${icon('userPlus')}Add friend</button>`}</div>`;
 return `<div class="pfPage" id="pfPage" data-tab="${pTab}">
 <div class="sectionHead pageTop">${self?'<h2>My profile</h2>':`<button class="quiet" id="pBack">${icon('back')}Back</button>`}</div>
 <section class="card pfHero" style="--t1:${TC[ty[0]]};--t2:${TC[ty[1]??ty[0]]}">
  <div class="pfInfo"><div class="pfId">${avatar(lead,sh)}<div class="pfName"><h2>${esc(d.name)}</h2><span class="status ${st}"><i></i>${st==='battle'?'In a battle':st==='idle'?(self?'Visible to players nearby':'Available'):self?'Offline':'Not nearby'}</span></div>
   ${self?`<button type="button" class="pfEdit" id="pEdit">${icon('edit')}<span>Edit</span></button>`:''}</div>
  <div class="pfPills">${titleOf(d.tt)?`<span class="titleTag">${esc(titleOf(d.tt))}</span>`:''}${id!=null?`<span class="phPill">${sh?icon('sparkle'):''}Partner: ${esc(SP[id].n)}</span>`:''}${d.cups?`<span class="phPill cupPill">${icon('trophy')}${d.cups} cup${d.cups===1?'':'s'} won</span>`:''}${d.joined?`<span class="phPill">Since ${esc(new Date(d.joined).toLocaleDateString(undefined,{month:'short',year:'numeric'}))}</span>`:''}</div>
  ${d.about?`<p class="pfAbout">${esc(d.about).replace(/\n/g,'<br>')}</p>`:self?`<button type="button" class="pfBio" id="pBio">${icon('edit')}Add a short bio</button>`:''}
  ${actions}</div>
  <div class="pfCells">${cell(s.wins+s.losses?Math.round(s.wins*100/(s.wins+s.losses))+'%':'—','Win rate')}${cell(s.wins,'Player wins','good')}${cell(s.losses,'Player losses','bad')}${cell(pr.w+pr.l+pr.d?pr.w+'–'+pr.l:'—','Vs computer')}</div>
  ${self?'<p class="sm syncLine" id="accountMessage" role="status"></p>':''}
 </section>
 <div class="pfTabs" role="tablist" aria-label="Profile">${tab('team',self?'My team':'Team',team.length)}${tab('record','Record','')}${tab('history','History',d.history.length)}</div>
 <div class="pfBody"><div class="pfMain">
 <section class="card pfTeam" data-pane="team"><div class="fHead"><span class="rIco">${icon('ball')}</span><h3>${self?'My team':'Team'}</h3><span class="fCount">${team.length||''}</span></div>
  <div class="pfMons">${team.map(monCard).join('')||fEmpty('ball','No team to show','')}</div></section>
 ${statsCard(s)}</div><div class="pfSide">${historyCard(d.history)}</div></div></div>`
}
function bindProfile(){
 bindLists();
 const back=$('#pBack');if(back)back.onclick=profileBack;
 const un=$('#pUnfriend'),dd=view==='profile'?NET.viewing?.data:null;if(un&&dd)un.onclick=()=>askYesNo('Remove friend?',dd.name+' will no longer be in your friends list.','Remove').then(yes=>{if(yes){removeFriend(dd.peer);render()}});
 const retry=$('#pRetry');if(retry)retry.onclick=()=>{NET.viewing.error='';render();loadProfile()};
 const d=view==='profile'?NET.viewing?.data:null;
 const chal=$('#pChal');if(chal&&d)chal.onclick=()=>challenge(d.peer);
 const add=$('#pAdd');if(add&&d)add.onclick=()=>addFriend({peer:d.peer,nm:d.name,lead:d.lead,sh:d.sh});
 if($('#pEdit'))$('#pEdit').onclick=editProfile;if($('#pBio'))$('#pBio').onclick=editProfile;
 document.querySelectorAll('[data-ptab]').forEach(b=>b.onclick=()=>{pTab=b.dataset.ptab;$('#pfPage').dataset.tab=pTab;document.querySelectorAll('[data-ptab]').forEach(x=>x.setAttribute('aria-selected',x===b))});
 document.querySelectorAll('[data-hi]').forEach(b=>b.onclick=()=>battleSheet(pfCtx.hist[+b.dataset.hi],pfCtx.who));
 const all=$('#hAll');if(all)all.onclick=()=>{all.closest('.pfHist').classList.add('open');all.remove()};
}
// Edit profile: a trainer card that previews what other players see, and a separate Pokémon chooser.
function editProfile(){
 // st keeps the edits while the dialog switches between the card and the chooser. pick null = the team's first Pokémon.
 const st={name:cfg.me===DEF_CFG.me?'':cfg.me,about:ME.about||'',pick:ME.pick?.p&&dexIndex.has(ME.pick.p)?{...ME.pick}:null,q:'',more:0};
 const norm=v=>v.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
 const cur=()=>{const p=st.pick?.p||SP[team[0]?.sp]?.pid,id=dexIndex.get(p);return{p,id,sh:st.pick?!!st.pick.sh:!!team[0]?.shiny,auto:!st.pick}};
 const left=(v,n)=>[...v].length+" / "+n;
 function card(){const c=cur(),sp=SP[c.id],ty=sp?.ty||[0];
  modal(`<div class="sectionHead sheetHead"><h2>Edit profile</h2><button type="button" id="mclose" class="iconBtn quiet" aria-label="Close">${icon('close')}</button></div>
  <form id="editForm" class="epForm" novalidate>
   <section class="epCard" style="--t1:${TC[ty[0]]};--t2:${TC[ty[1]??ty[0]]}">
    <div class="epArt">${sp?sprite({sp:c.id,shiny:c.sh},false,false,true):''}</div>
    <div class="epInfo">
     <span class="epKicker">Trainer card</span>
     <b class="epName" id="epName"></b>
     <span class="epMon">${sp?esc(sp.n):''}${c.sh?'<i class="shinyMark" title="Shiny">✦</i>':''}</span>
     <span class="chips">${ty.map(tchip).join('')}</span>
     ${c.auto?'<span class="epAuto">Follows your team’s first Pokémon</span>':''}
    </div>
    <div class="epBtns">
     <button type="button" id="epChange">${icon('edit')}Change Pokémon</button>
     ${sp&&canShine({sp:c.id})?`<button type="button" id="epShiny" class="epShiny${c.sh?' on':''}" aria-pressed="${c.sh}">${icon('sparkle')}Shiny</button>`:''}
    </div>
   </section>
   <label class="epField"><span class="epLabel">Trainer name<small id="nameLeft"></small></span>
    <input name="name" maxlength="16" autocomplete="nickname" value="${esc(st.name)}" placeholder="${esc(guestLabel())}">
    <small class="epHint">Players nearby see this name. It is also your name in battles.</small></label>
   <label class="epField"><span class="epLabel">About<small id="aboutLeft"></small></span>
    <textarea name="about" maxlength="160" rows="3" placeholder="Favourite Pokémon, play style, when you play…">${esc(st.about)}</textarea></label>
   <div class="epFoot"><button type="button" id="epCancel">Cancel</button><button class="pri" type="submit">Save</button></div>
  </form>`,()=>{
   const f=$('#editForm'),nm=f.elements.name,ab=f.elements.about;
   const sync=()=>{st.name=nm.value;st.about=ab.value;$('#epName').textContent=nm.value.trim()||guestLabel();
    $('#nameLeft').textContent=left(nm.value,16);$('#aboutLeft').textContent=left(ab.value,160)};
   nm.oninput=ab.oninput=sync;sync();
   $('#epCancel').onclick=closeModal;$('#epChange').onclick=()=>{sync();chooser()};
   const sh=$('#epShiny');if(sh)sh.onclick=()=>{sync();const c=cur();st.pick={p:c.p,sh:!c.sh};card()};
   f.onsubmit=e=>{e.preventDefault();sync();cfg.me=st.name.trim().slice(0,16)||DEF_CFG.me;ME.about=st.about.trim().slice(0,160);ME.pick=st.pick;
    ls.set('profile',ME);lobbyPresence();save();closeModal();render()}})}
 function chooser(){const c=cur();
  const tile=(s,on)=>`<button type="button" role="option" aria-selected="${on}" class="pickMon${on?' on':''}" data-pick="${s.pid}" data-info="s:${s.id}">${sprite({sp:s.id,shiny:on&&c.sh},false,false,true)}<b>${esc(s.n)}</b><small>#${String(s.dex).padStart(4,'0')}</small></button>`;
  modal(`<div class="sheetHead pickTop"><div class="sectionHead"><button type="button" id="pickBack" data-sheetback class="iconBtn quiet" aria-label="Back to profile">${icon('back')}</button><h2>Choose a Pokémon</h2></div>
   <input type="search" id="pickQ" aria-label="Search Pokémon" placeholder="Search by name or Pokédex number" autocomplete="off" value="${esc(st.q)}"></div>
   <div id="pickBody" class="pickBody" role="listbox" aria-label="Pokémon"></div>`,()=>{
   const body=()=>{const q=norm(st.q),list=dex.filter(s=>!q||(/^\d+$/.test(q)?s.dex===+q:norm(s.n).includes(q))),limit=60+st.more;
    const mine=[...(c.auto?[]:[SP[c.id]]),...team.slice(0,6).map(b=>SP[b.sp])].filter((s,i,a)=>s&&a.findIndex(x=>x.pid===s.pid)===i);
    $('#pickBody').innerHTML=(q?'':`<h3 class="pickHead">Quick picks</h3><div class="pickGrid">
      <button type="button" class="pickMon autoTile${c.auto?' on':''}" id="pickAuto" aria-selected="${c.auto}">${team[0]?sprite(team[0],false,false,true):''}<b>Team’s first</b><small>Changes with your team</small></button>
      ${mine.map(s=>tile(s,!c.auto&&s.pid===c.p)).join('')}</div>
      <h3 class="pickHead">All Pokémon <small>${dex.length}</small></h3>`)+
     (list.length?`<div class="pickGrid">${list.slice(0,limit).map(s=>tile(s,!c.auto&&s.pid===c.p)).join('')}</div>`+
      (list.length>limit?`<button type="button" id="pickMore" class="pickMore">Show more · ${list.length-limit} left</button>`:''):'<p class="mute pickNone">No Pokémon found.</p>');
    $('#pickBody').querySelectorAll('[data-pick]').forEach(x=>x.onclick=()=>{const p=+x.dataset.pick;st.pick={p,sh:p===c.p&&c.sh&&canShine({sp:dexIndex.get(p)})};card()});
    const auto=$('#pickAuto');if(auto)auto.onclick=()=>{st.pick=null;card()};
    const more=$('#pickMore');if(more)more.onclick=()=>{st.more+=120;body()}};
   $('#pickBack').onclick=card;const q=$('#pickQ');q.oninput=()=>{st.q=q.value;st.more=0;body()};body();
   if(matchMedia('(hover:hover)').matches)q.focus()})}
 card();
}

// ---------- battle results ----------
// Each device keeps its own record of the battles it played: the result, how each Pokémon did, the highlights,
// the ratings and, for the latest battles, the turn-by-turn log and the coach's advice (see battleSheet).
function reportOnline(G,S){
 if(!G?.rec||G.reported||S.phase!=='over')return;G.reported=true;const me=G.host?0:1;endedAdd(G,S.winner,G.claimed?'c':S.forfeit===me&&!S.timedOut?'f':'',me);
 const r=G.rec;saveBattle(S,me,{id:r.nonce,at:Date.now(),kind:'online',fmt:S.n,turns:Math.max(0,S.turn-1),result:S.winner===-1?'draw':S.winner===me?'win':'loss',
  opp:String(r.names[1-me]||'Trainer').slice(0,24),oppId:G.peer,...(G.draft||G.cup?{md:G.cup?(G.draft?'Rift Cup · Draft':'Rift Cup'):'Draft · nearby'}:{}),rp:{v:r.v,seed:r.seed,cfg:cleanCfg(r.cfg),teams:r.teams,names:r.names,kits:r.kits,acts:r.log,me,...(S.forfeit!=null?{ff:S.forfeit}:{})}});
 if(typeof ghostLearn==='function')try{ghostLearn(G.peer,r.names[1-me],S,1-me,G.draft?null:r.teams[1-me])}catch(e){console.error('ghost',e)}
 if(G.cup&&typeof cupResult==='function')cupResult(G,S);
 lobbyPresence();
}
// Practice battles against the rival count too.
function recordPractice(S){
 if(!B?.ai||B.recorded)return;B.recorded=true;if(B.mode?.practice)return;
 saveBattle(S,0,{at:Date.now(),kind:'rival',fmt:S.n,turns:Math.max(0,S.turn-1),result:S.winner===-1?'draw':S.winner===0?'win':'loss',
  opp:String(S.sides[1].name||'Rival').slice(0,24),...(B.mode?.label?{md:String(B.mode.label).slice(0,24)}:{}),...(B.rec?{rp:B.rec}:{})});
 lobbyPresence();
}
function battleDone(){if(!B||B.S.phase!=='over')return;setTimeout(()=>{lobbyPresence();if(NET.incoming?.length&&!B?.live)toast()},1200);if(B.online)reportOnline(NET.game,B.S);else if(!soloAway()){soloDrop();recordPractice(B.S)}if(B.mode?.end&&!B.mode.ended){B.mode.ended=true;try{B.mode.end(B.S)}catch(e){console.error('mode end',e)}}
 if(!B.badged){B.badged=true;bdgBattle(B.S,B.me,!!B.mode?.practice||!!B.replay)}}
const r1=v=>Math.round(v*10)/10;
function saveBattle(S,me,x){
 x.mine=liteSide(S.sides[me].team);x.theirs=liteSide(S.sides[1-me].team);
 try{x.mine=battleSide(S,me);x.theirs=battleSide(S,1-me);x.d=battleExtra(S,me)}catch(e){console.error('battle details',e)} // the record itself never depends on the details
 addBattle(x);
 // The coach finishes a moment later: its advice and the final rating are added to the saved battle then.
 if(x.d&&S.turn>1&&typeof analyzeBattle==='function')analyzeBattle(S,me,out=>{if(!out)return;try{const l=myBattles(),y=l.find(b=>b.at===x.at&&b.opp===x.opp);if(!y?.d)return;
  y.d.rt[0]=r1(teamRating(S,me,out.acc).r);y.d.coach={v:String(out.verdict||''),it:(out.items||[]).slice(0,8).map(c=>({k:String(c.kind||''),t:+c.turn||0,h:String(c.head||''),x:String(c.text||'')}))};ls.set('battles',l)}catch{}});
}
// Each Pokémon at the end: HP left, knockouts, damage dealt and taken, and its rating.
function battleSide(S,s){return S.sides[s].team.map(m=>{const R=S.turn>1?monRating(S,s,m):null,x=m.sx||{};
 return{p:SP[m.sp].pid,n:m.name,sh:m.shiny?1:0,ab:m.ab,it:m.it,m:(m.mv||[]).map(i=>MV[i].num),hp:m.fainted?0:Math.max(1,Math.round(m.hp*100/m.maxhp)),ko:x.ko||0,out:x.out||0,in:x.in||0,r:R?R.r:null,role:R?.role||'',...(m.ffd?{ff:1}:{})}})}
// The rest, with sides as 0 (this device's player) and 1 (the other one).
function battleExtra(S,me){const all=[];[me,1-me].forEach((s,k)=>S.sides[s].team.forEach((m,i)=>all.push({k,i,m})));
 const hit=all.filter(x=>x.m.sx.best).sort((a,b)=>b.m.sx.best.d-a.m.sx.best.d)[0],low=l=>l.sort((a,b)=>a.m.sx.close-b.m.sx.close)[0];
 const close=low(all.filter(x=>!x.m.fainted&&x.m.sx.close<1))||low(all.filter(x=>x.m.sx.close<1)),fk=Object.entries(S.fieldKOs||{}).sort((a,b)=>b[1]-a[1])[0];
 return{lv:S.cfg.lvl,diff:B?.ai?S.cfg.diff||'':'',ff:S.forfeit==null?-1:S.forfeit===me?0:1,start:FIELDS[S.cfg.start]?.n||'',
  rt:S.turn>1?[r1(teamRating(S,me,null).r),r1(teamRating(S,1-me,null).r)]:null,
  hit:hit?{k:hit.k,i:hit.i,mv:hit.m.sx.best.mv,p:hit.m.sx.best.pct,on:hit.m.sx.best.on}:null,
  close:close?{k:close.k,i:close.i,p:Math.max(1,Math.round(close.m.sx.close*100))}:null,
  ar:fk&&FIELDS[fk[0]]?{n:FIELDS[fk[0]].n,ko:fk[1]}:null,mo:S.turn>1&&typeof momentumSeries==='function'?momentumSeries(S,me):null,log:storyLog(me)}}
// The turn-by-turn log as plain data: y is 1 for this player's side, 0 for the other, missing for the arena.
const plainText=h=>String(h??'').replace(/<[^>]*>/g,'').replace(/&(amp|lt|gt|quot|#39);/g,(_,e)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[e]);
function storyLog(me){return (B?.story||[]).map(t=>({n:t.n,r:t.rows.map(x=>{const o=normRow(x,me);if(o.k==='n'){o.tx=o.html!=null?plainText(o.html):String(o.tx??'');delete o.html}return o})}))}
function gameStatus(){const g=NET.game;if(!g)return '';const to=g.host&&NET.inv?.rm===g.code?NET.inv.nm:'';
 const df=typeof DRAFTM!=='undefined'&&DRAFTM.st?.code===g.code?DRAFTM.st:null;
 return `<div class="card roomBox"><p class="waiting"><i></i>${to?'Challenge sent to '+esc(to)+'. Waiting for them to accept…':df?'Drafting with '+esc(df.names[1-df.me])+'…':'Starting the battle…'}</p>${df?`<button id="gdraft" class="pri">Back to the draft</button>`:''}<button id="gcancel">Cancel</button></div>`}

function packTeam(list=team){return list.slice(0,6).map(b=>({sp:b.sp,g:b.g,nick:b.nick,ty:b.ty,bs:b.bs,ab:b.ab,it:b.it,nat:b.nat,ev:b.ev,iv:b.iv,mv:b.mv,pid:SP[b.sp].pid,moveNums:b.mv.map(i=>MV[i].num)}))}
function packCfg(){const c={};for(const k of['rival','lvl','size','fmt','bag','rotate','every','start','pool','clearHz','keepScreens','swRule','swCD','crit','rolls','surge','clock','ban','std'])c[k]=cfg[k];return Object.assign(c,rtClock())}
function cleanCfg(c){const o={...DEF_CFG};o.lvl=clamp(+c.lvl|0,1,100);o.size=clamp(+c.size|0,1,6);o.rotate=!!c.rotate;o.every=clamp(+c.every|0,1,20);o.start=clamp(+c.start|0,0,FIELDS.length-1);
 o.pool=Array.isArray(c.pool)?c.pool.map(x=>+x|0).filter(x=>FIELDS[x]):o.pool;o.clearHz=!!c.clearHz;o.keepScreens=!!c.keepScreens;o.swRule=['both','none'].includes(c.swRule)?c.swRule:'none';o.swCD=clamp(+c.swCD|0,0,10);o.crit=!!c.crit;o.rolls=!!c.rolls;o.fmt=clamp(+c.fmt|0||1,1,3);o.bag=[0,4,6,8].includes(+c.bag)?+c.bag:DEF_CFG.bag;o.kit=cleanBag(c.kit||BAG_KIT,8);o.ban=Array.isArray(c.ban)?[...new Set(c.ban.filter(k=>SP_KEYS.includes(k)))]:[];
 o.surge=!!c.surge;o.clock=!!c.clock;o.std=!!c.std;o.tod=['night','dawn','day','dusk'].includes(c.tod)?c.tod:'';o.season=['winter','spring','summer','autumn'].includes(c.season)?c.season:'';
 o.narr=cfg.narr;o.speed=cfg.speed;o.reveal=false;o.leadFirst=false;return o}
async function joinGame(code,host,o={}){if(!B?.live&&savedBattle(true)?.code===code)return rejoinBattle();if(B?.live){modal('<h3>Battle in progress</h3><p>Resume your battle from Home and finish it before joining a room.</p><button id="mclose">OK</button>');return}if(!NET.room||NET.status==='off')return;try{if(NET.game)await leaveGame();const g=await NET.room.join('ca6-'+code.toLowerCase());
 NET.game={code,host,g,acts:{},seed:host?(Math.random()*2**31|0):null,started:false,draft:!!o.draft,cup:o.cup||null};const tm=packTeam();
 await g.presence({dexVersion:BATTLE_VERSION,dalt:1,nm:myName(),host,seed:NET.game.seed,cfg:host?(o.cfg||packCfg()):null,...(o.draft?host?{dfo:o.ban||cfg.ban}:{}:{team:tm}),kit:cleanBag(cfg.kit||BAG_KIT,8),acts:{}});
 g.onPeers(c=>gamePeers(c.peers));if(view==='online'){$('#gstat').innerHTML=gameStatus();const x=$('#gcancel');if(x)x.onclick=leaveGame;const y=$('#gdraft');if(y)y.onclick=()=>openMode('draft')}}catch(e){modal(`<h3>Couldn't open that room</h3><p>${esc(e&&e.message||'Try again in a moment.')}</p><button id="mclose">OK</button>`)}}
async function leaveGame(){const G=NET.game;if(G?.draft&&!G.started&&!G.left){G.left=true;try{await G.g.presence({dq:1})}catch{}await new Promise(r=>setTimeout(r,300))}if(NET.game!==G)return;NET.game=null;NET.inv=null;friendsPing();if(typeof DRAFTM!=='undefined'&&G&&DRAFTM.st?.code===G.code){DRAFTM.st=null;if(view==='more'&&MORE.page==='draft')render()}lobbyPresence();try{await G?.g.leave()}catch{}if(view==='online')render()}
function gamePeers(peers){const G=NET.game;if(!G)return;const other=peers.find(p=>!p.isMe&&p.presence&&Array.isArray(p.presence.team));const mine=peers.find(p=>p.sameTab);
 if(!G.started){
  // Someone else is already playing in this room, or the player was here before and has no saved battle.
  const me=peers.find(p=>p.isMe)?.peer;
  if(peers.some(p=>!p.isMe&&p.presence&&(p.presence.vs&&p.presence.vs!==me||Object.keys(p.presence.acts||{}).some(d=>+d>0)))){
   leaveGame();modal('<h3>This battle has already started</h3><p>Challenge them again to start a new battle.</p><button id="mclose">OK</button>');return}
  G.lastPeers=peers;
  if(!G.host){const hp=peers.find(p=>!p.isMe&&p.presence?.host)?.presence;if(hp&&typeof hp==='object'){const d='dfo' in hp;if(d!==G.draft){G.draft=d;mine&&G.g.presence(d?{team:null}:{team:packTeam()}).catch(()=>{})}}}
  if(G.draft&&typeof draftNet==='function'){const op=peers.find(p=>!p.isMe&&p.presence?.nm&&!p.presence.spec);
   // Phones pause when the screen goes off: a player who drops out gets a minute to come back.
   if(op){G.met=true;if(G.away){G.away=0;if(view==='more'&&MORE.page==='draft')render()}}
   else if(G.met&&!G.left){if(!G.away){G.away=Date.now();if(view==='more'&&MORE.page==='draft')render();setTimeout(()=>{if(NET.game===G&&G.lastPeers)gamePeers(G.lastPeers)},61e3)}
    if(Date.now()-G.away>60e3){G.left=true;G.g.presence({dq:1}).catch(()=>{});if(DRAFTM.st?.code===G.code){DRAFTM.st=null;render()}leaveGame();modal('<h3>Draft over</h3><p>Your opponent left the draft.</p><button id="mclose">OK</button>')}return}
   draftNet(G,peers);if(NET.game!==G)return}
  if(!other)return;const op=other.presence;
  // The room closes a moment later, so the other player hears about it too.
  if(op.dexVersion!==BATTLE_VERSION){if(!G.warned){G.warned=true;setTimeout(()=>{if(NET.game===G)leaveGame()},1500);modal('<h3>Different game versions</h3><p>You and the other player have different versions of the game. Update it on both devices to battle each other.</p><button id="mclose">OK</button>')}return}
  if(!Array.isArray(op.team)||op.team.length!==(G.draft?G.dn:6)||op.team.some(b=>!b||!Number.isInteger(b.sp)||!SP[b.sp]))return;
  // A draft starts only when both drafted teams are in, and theirs is what they picked.
  if(G.draft){const st=DRAFTM.st;if(!Array.isArray(mine?.presence?.team)||!st||st.code!==G.code||dfTotal(st)<st.n*2||op.team.map(b=>b.sp).join()!==st.picks[1-st.me].join())return}
  if(!!op.host===G.host)return;const hostP=G.host?mine?.presence:op;if(!hostP||hostP.seed==null||!hostP.cfg)return;
  G.started=true;G.peer=other.peer;if(G.draft&&DRAFTM.st?.code===G.code)DRAFTM.st=null;const myT=mine?.presence.team||packTeam(),opT=op.team.slice(0,6);if(B?.live&&!B.online){forfeit(B.me);battleDone()}
  const names=G.host?[myName(),String(op.nm||'Rival').slice(0,20)]:[String(op.nm||'Rival').slice(0,20),myName()];
  const myK=mine?.presence.kit||cfg.kit||BAG_KIT,opK=op.kit||BAG_KIT;
  G.rec={v:BATTLE_VERSION,url:'lan',nonce:hex(8),user:'',code:G.code,host:G.host,peer:G.peer,ph:other.host||'',seed:+hostP.seed|0,cfg:hostP.cfg,names,
   teams:G.host?[myT,opT]:[opT,myT],kits:G.host?[myK,opK]:[opK,myK],log:[],acts:{},cup:G.cup||null,draft:!!G.draft};
  G.g.presence({vs:G.peer}).catch(()=>{});
  openBattle(G);versus();keepBattle(G);NET.inv=null;lobbyPresence();feed(`Battle! ${names[0]} versus ${names[1]}.`,'t');controls()}
 if(!B||!B.online)return;const op=peers.find(p=>p.peer===G.peer);
 if(!op){if(B.live&&!B.gone){B.gone=true;feed('Your opponent lost connection. The battle carries on if they come back.','x')}netNote();return}
 if(B.gone){B.gone=false;if(B.live)feed('Your opponent is back.','x')}netNote();
 // An edit to their team just before the battle can arrive after this side has started: the team their game started with counts.
 if(!G.draft&&B.live&&!B.busy&&!G.rec.log.length&&op.presence.vs===PEER){const t=op.presence.team,i=1-B.me;
  if(Array.isArray(t)&&t.length===6&&t.every(b=>b&&Number.isInteger(b.sp)&&SP[b.sp])&&JSON.stringify(t)!==JSON.stringify(G.rec.teams[i])){G.rec.teams[i]=t;openBattle(G);keepBattle(G);B.sent=G.acts[B.S.d]!=null;controls()}}
 if(op.presence.ff&&B.live){forfeit(1-B.me);B.live=false;dropBattle(G);return}
 // They waited too long for this player and took the win.
 if(op.presence.won&&B.live&&sameHost(G,op)){lateEnd(G,1-B.me);return}
 tryAdvance(op.presence.acts||{})}
async function tryAdvance(oacts){const G=NET.game;if(!B||!B.online||B.busy||!G)return;const S=B.S;if(S.phase==='over'){B.live=false;return}
 const me=B.me;if(!S.need[me]&&G.acts[S.d]==null)B.net.send(S.d,{k:'pass'});
 const mine=G.acts[S.d],theirs=oacts[S.d];if(mine==null||theirs==null){if(!S.need[me])B.sent=true;controls();return}
 const acts=[null,null];acts[me]=mine;acts[1-me]=validAct(S,1-me,theirs);G.rec.log.push(JSON.parse(JSON.stringify(acts)));keepBattle(G);
 const ev=playStep(S,acts);B.sent=false;if(S.phase==='over')dropBattle(G);await play(ev);
 if(S.phase==='over'){B.live=false;reportOnline(G,S);controls();return}const op=NET.game?.g.peers().find(p=>p.peer===G.peer);tryAdvance(op?.presence?.acts||{})}
// ---------- saved online battle ----------
// A battle is decided by its seed, both teams and every choice made, so that is all we keep.
// Rejoining plays those choices again and arrives at exactly the same turn.
const KEEP_FOR=3*3600e3,tabId=Math.random().toString(36).slice(2);
function openBattle(G){const r=G.rec,me=G.host?0:1,S=newBattle(cleanCfg(r.cfg),r.teams.map(t=>t.map(sanitizeBuild)),r.names,r.seed,r.kits),seen=[[],[]];
 for(const acts of r.log)for(const e of playStep(S,JSON.parse(JSON.stringify(acts))))if(e.k==='switch')seen[sideOf(e.s)][e.i]=1;
 B={S,me,ai:false,online:true,live:true,V:null,busy:false,sent:false,gone:false,net:{
  // Save the choice before sending it: after a restart it must still be the one the opponent saw.
  send:(d,a)=>{G.acts[d]=a;const keep={};for(const k of Object.keys(G.acts).map(Number).sort((a,b)=>b-a).slice(0,4))keep[k]=G.acts[k];G.acts=keep;keepBattle(G);G.g.presence({acts:keep}).catch(()=>{})},
  ff:()=>{dropBattle(G);G.g.presence({ff:true}).catch(()=>{})}}};
 syncView();seen.forEach((x,s)=>x.forEach((v,i)=>{if(v)B.V.seen[s][i]=1}));view='battle';render()}
function keepBattle(G){if(G.done)return;const r=G.rec;r.acts=G.acts;r.at=Date.now();r.owner=tabId;ls.set('online',r);try{sessionStorage.setItem('ca6_online',JSON.stringify(r))}catch{}}
// done: the regular save still runs during the closing animation and must not bring the battle back.
function dropBattle(G){G.done=true;try{sessionStorage.removeItem('ca6_online')}catch{}if(ls.get('online',null)?.nonce===G.rec.nonce)ls.set('online',null)}
// This tab's own battle first. The shared copy is for a closed app or tab; unless the player typed the code (any),
// skip it while another open tab is still updating it.
function savedBattle(any=false){
 const ok=r=>!!r&&r.v===BATTLE_VERSION&&r.url==='lan'&&Array.isArray(r.log)&&Array.isArray(r.teams)&&Date.now()-r.at<KEEP_FOR;
 let own=null;try{own=JSON.parse(sessionStorage.getItem('ca6_online'))}catch{}
 if(ok(own))return own;
 const r=ls.get('online',null);
 return ok(r)&&(any||window.Capacitor?.isNativePlatform?.()||Date.now()-r.at>9000)?r:null}
const rivalName=r=>esc(r.names[r.host?1:0]);
function rejoinBox(){const r=B?.live&&!B.solo||NET.game?null:savedBattle();
 return r?`<div class="announce" style="margin-top:12px">Unfinished battle against ${rivalName(r)}<div class="row" style="margin-top:8px"><button class="pri" id="rejoin">Rejoin</button></div></div>`:''}
function offerRejoin(){const r=savedBattle();if(!r||B?.live)return;
 modal(`<h3>Unfinished battle</h3><p>You were playing ${rivalName(r)}. Rejoin to carry on from the same turn. They need to be on the same Wi-Fi.</p><div class="row"><button class="pri" id="rjoin">Rejoin</button><button id="mclose">Later</button></div>`,()=>{$('#rjoin').onclick=()=>{const h=soloHeld;soloHeld=false;closeModal();soloHeld=h;rejoinBattle()}})}
async function rejoinBattle(){const r=savedBattle(true);if(!r||B?.live&&!B.solo)return;
 if(B?.live)soloHold(); // the battle against the computer waits
 if(NET.game)await leaveGame();
 startNet();const me=r.host?0:1,g=await NET.room.join('ca6-'+r.code.toLowerCase());
 const G=NET.game={code:r.code,host:r.host,g,acts:r.acts||{},seed:r.seed,started:true,peer:r.peer,rec:r,cup:r.cup||null,draft:!!r.draft};
 await g.presence({dexVersion:BATTLE_VERSION,nm:myName(),host:r.host,seed:r.host?r.seed:null,cfg:r.host?r.cfg:null,team:r.teams[me],kit:r.kits[me],acts:G.acts,vs:r.peer});
 openBattle(G);if(B.S.phase==='over'){B.live=false;dropBattle(G);reportOnline(G,B.S)}else keepBattle(G);lobbyPresence();B.sent=G.acts[B.S.d]!=null;feed(`You rejoined the battle at turn ${B.S.turn}.`,'t');controls();
 g.onPeers(c=>gamePeers(c.peers))}
// Another tab rejoined this battle with the same saved identity: stop here so the two don't fight over it.
function battleMoved(){const G=NET.game;if(!B?.online||!B.live||!G?.rec)return;const r=ls.get('online',null);
 if(!r||r.nonce!==G.rec.nonce||r.owner===tabId)return;
 try{sessionStorage.removeItem('ca6_online')}catch{}
 const old=NET.game;B=null;NET.game=null;old?.g.leave().catch(()=>{});view='online';render();lobbyPresence();modal('<h3>Battle moved</h3><p>You rejoined this battle in another tab or window. Carry on there.</p><button id="mclose">OK</button>')}
// One line above the controls that says who is offline, if anyone.
function netNote(){const el=$('#netNote');if(!el)return;let t='';const clk=s=>`<span class="netClk" aria-hidden="true">${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}</span>`;
 if(B?.online&&B.live){const c=claimIn(),nm=esc(B.S.sides[1-B.me].name);if(NET.status==='off')t=(NET.via==='wifi'?'<b>Connection lost.</b> It reconnects by itself. ':'<b>No Wi-Fi.</b> Reconnect to carry on. ')+(B.sent?'Your choice is saved and will be sent when you are back.':'You can still choose your next move.');
  else if(B.gone)t='<b>Your opponent lost connection.</b> The battle carries on when they come back.'+(c>0?` ${clk(c)}`:'');
  else if(CLK.idle>=30)t=`<b>Still waiting for ${nm}.</b>`+(c>0?` You can take the win in ${clk(c)}`:' They ran out of time.');
  else if(CLK.me>=turnTime()-45)t=`<b>${nm} is waiting for you.</b> `+(CLK.me<turnTime()?`Choose within ${clk(turnTime()-CLK.me)}`:'They can take the win now.');
  if(c===0&&NET.status!=='off')t+=`<button type="button" class="netClaim" id="netClaim">${icon('trophy')}<span>Claim the win</span></button>`}
 // Redrawn only when it changes, so the button keeps its focus.
 if(el.noteT===t&&el.hidden===!t)return;el.noteT=t;el.innerHTML=t;el.hidden=!t;const b=$('#netClaim');if(b)b.onclick=claimAsk}
// ---------- waiting for the opponent ----------
// A player who left, or who is there but doesn't choose, can't hold up a battle for ever: after a minute away, or once the time
// for a turn is over, the other one may claim the win (or keep waiting). Only time this app was running and online counts,
// so a phone that slept doesn't jump ahead.
const CLK={id:'',gone:0,idle:0,me:0,t:0},GONE_CLAIM=60,turnTime=()=>90+30*((B?.S?.n||1)-1);
const endKey=G=>G.code+':'+(G.rec.seed|0);
// "You lost" is only believed from the address the battle was played with (phones; a browser's changes when it reconnects).
const sameHost=(G,p)=>{const ip=h=>/^\d+(\.\d+){3}$/.test(h||'');return!ip(G.rec.ph)||!ip(p.host)||G.rec.ph===p.host};
// Seconds until the win can be claimed; 0: now; -1: nothing to claim.
function claimIn(){if(!B?.online||!B.live||!NET.game?.started)return -1;if(B.gone)return Math.max(0,GONE_CLAIM-CLK.gone);return CLK.idle>=30?Math.max(0,turnTime()-CLK.idle):-1}
function turnTick(){const now=Date.now(),dt=clamp((now-CLK.t)/1000,0,2),G=NET.game;CLK.t=now;inviteTick(dt);
 if(!B?.online||!B.live||!G?.started||!G.rec||B.S.phase==='over'){CLK.id='';CLK.gone=CLK.idle=CLK.me=0;return}
 const S=B.S,id=endKey(G)+':'+S.d;if(CLK.id!==id){CLK.id=id;CLK.idle=CLK.me=0;if(!B.gone)CLK.gone=0}
 if(NET.status!=='off'){const op=G.g.peers().find(p=>p.peer===G.peer);
  if(B.gone){CLK.gone+=dt;if(CLK.gone>=5&&endedSeen(G))return}
  else{CLK.gone=0;if(!B.busy&&op){const mine=G.acts[S.d]!=null||!S.need[B.me],theirs=op.presence?.acts?.[S.d]!=null;if(mine&&!theirs)CLK.idle+=dt;else if(!mine&&theirs)CLK.me+=dt}}}
 netNote()}
function claimAsk(){const nm=B?.S?.sides[1-B.me]?.name||'Your opponent';if(claimIn()!==0)return;
 askYesNo('Claim the win?',`${nm} ${B.gone?'has been away for a while':'has not chosen a move in time'}. The battle ends and counts as your win. You can also keep waiting.`,'Claim win').then(y=>{if(!y)return;
  if(claimIn()!==0){modal(`<h3>${esc(nm)} is back</h3><p>The battle carries on.</p><button id="mclose">OK</button>`);return}claimWin()})}
function claimWin(){const G=NET.game;if(claimIn()!==0||!G?.rec)return false;dropBattle(G);G.claimed=true;G.g.presence({won:1}).catch(()=>{});endBattleAs(B.me);return true}
// The battle ends without being played out: the loser's side is marked as having left.
function endBattleAs(w){const S=B.S;S.timedOut=true;if(w>=0)return forfeit(1-w);B.live=false;S.phase='over';S.winner=-1;S.need=[false,false];S.wait=null;feed('The battle ended in a draw.','t');battleDone();syncView();drawAll();controls()}
// The other player's app says the battle is over (they claimed it, or finished it while this one was away).
function lateEnd(G,w){if(!B?.live)return;dropBattle(G);const won=w===B.me;
 endBattleAs(w);modal(w<0?'<h3>It was a draw</h3><p>The battle ended while you were away.</p><button id="mclose">OK</button>':won?'<h3>You won this battle</h3><p>It ended while you were away.</p><button id="mclose">OK</button>':'<h3>This battle is over</h3><p>You were away or took too long to choose, so it counts as a win for the other player.</p><button id="mclose">OK</button>')}
// How this device's last online battles ended, shared with players nearby for 3 hours: a player who comes back to a battle
// the other one has finished learns the result instead of waiting for nobody.
function endedMine(){const l=ls.get('ended',[]);return Array.isArray(l)?l.filter(x=>Array.isArray(x)&&Date.now()-x[2]<KEEP_FOR).slice(-4):[]}
// how: 'c' this player claimed the win, 'f' they forfeited, '' the battle was played out (or the other one ended it).
function endedAdd(G,w,how,me){ls.set('ended',[...endedMine().filter(x=>x[0]!==endKey(G)),[endKey(G),w,Date.now(),how,{peer:G.peer,id:G.rec.nonce,me}]].slice(-4))}
const endedOf=(p,key)=>{const l=p?.presence?.en,x=Array.isArray(l)&&l.find(e=>Array.isArray(e)&&e[0]===key);return x&&[-1,0,1].includes(x[1])?x:null};
function endedSeen(G){const p=(NET.peers||[]).find(p=>p.peer===G.peer),x=endedOf(p,endKey(G));if(!x||!sameHost(G,p))return false;lateEnd(G,x[1]);return true}
// Two phones that lost each other may both have claimed the win, and two players may forfeit in the same moment. When they meet
// again and their results differ, the one that was played out counts for both; two claims, or two forfeits, make a draw.
function endedSettle(){const l=endedMine();let ch=false;for(const x of l){if(!x[3]||!x[4])continue;const y=endedOf((NET.peers||[]).find(p=>p.peer===x[4].peer),x[0]);if(!y||y[1]===x[1])continue;
  const w=y[3]?-1:y[1],all=myBattles(),b=all.find(b=>b.id===x[4].id);x[1]=w;x[3]='';ch=true;if(b){b.result=w<0?'draw':w===x[4].me?'win':'loss';ls.set('battles',all)}}
 if(ch){ls.set('ended',l);setTimeout(lobbyPresence)}}
// Online input is cleaned by the engine into a legal action for every slot.
function validAct(S,s,a){if(!S.need[s])return{k:'pass'};const c=cleanSide(S,s,a);return S.n===1?c[0]:{k:'multi',a:c}}
