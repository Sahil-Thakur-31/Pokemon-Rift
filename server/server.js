// Serves the game, connects browsers to players on the same Wi-Fi (nearby.js), stores trainer accounts, lists the players online and relays battle rooms.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
const clients=new Set();
const accounts=require('./accounts')((uid,data,except)=>{
  for(const c of clients)if(c!==except&&c.user?.id===uid&&accounts.valid(c)&&c.ws.readyState===1)c.ws.send(JSON.stringify(data));
});
const { WebSocketServer } = require('ws');
const nearby=require('./nearby')({log:m=>console.log(m)});

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.join(__dirname, '..', 'public');
// Set TRUST_PROXY=1 only behind a hosting service or proxy that sets these headers itself.
const PROXY = process.env.TRUST_PROXY==='1';
const MAX_PRESENCE = 4096;
const MAX_ROOMS_PER_CONN = 16;
const ROOM_RE = /^([a-z0-9][a-z0-9_.-]{0,47})?$/; // '' is the lobby
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css',
};

const tls=process.env.TLS_CERT_FILE&&process.env.TLS_KEY_FILE;
const server=tls?require('node:https').createServer({
  cert:fs.readFileSync(process.env.TLS_CERT_FILE),key:fs.readFileSync(process.env.TLS_KEY_FILE)
}):http.createServer();
// Compressed copies of the text files, made again when a file changes.
const packed=new Map();
function pack(file,buf,done){
  const key=crypto.createHash('sha1').update(buf).digest('hex'),old=packed.get(file);
  if(old?.key===key)return done(old.body);
  zlib.gzip(buf,(err,body)=>{if(!err)packed.set(file,{key,body});done(err?null:body)});
}
server.on('request',(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  let p;
  try {p=decodeURIComponent((req.url||'/').split('?')[0])}
  catch {res.writeHead(400);res.end();return}
  if(p.includes('\0')){res.writeHead(400);res.end();return}
  if (p === '/account-health') {res.end('pokemon-rift-accounts-v1');return}
  if (p === '/health') { res.end('ok'); return; }
  // The addresses other devices on the same Wi-Fi can open the game at.
  if (p === '/lan-info') {res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({urls:nearby.urls(PORT,!!tls)}));return}
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT+path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const text=/\.(js|html|css|webmanifest|json|svg)$/.test(p);
    const head={
      'content-type': TYPES[path.extname(file)] || 'application/octet-stream',
      'cache-control': /\.(js|html|css)$/.test(p) ? 'no-cache' : 'max-age=3600',
      ...(text?{vary:'Accept-Encoding'}:{}),
    };
    const send=body=>{res.writeHead(200,body?{...head,'content-encoding':'gzip'}:head);res.end(body||buf)};
    if(text&&/\bgzip\b/.test(req.headers['accept-encoding']||''))pack(file,buf,send);else send();
  });
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
// /nearby is the Wi-Fi bridge for browsers (nearby.js); /ws is the old account server.
server.on('upgrade',(req,socket,head)=>{
  const p=(req.url||'').split('?')[0];
  if(nearby.handles(req))nearby.upgrade(req,socket,head);
  else if(p==='/ws')wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  else socket.destroy();
});
const rooms = new Map(); // name -> Map(peerId -> conn)

function peersOf(name) {
  const r = rooms.get(name);
  return r ? [...r.values()].map(c => ({ peer: c.id, presence: c.pres.get(name) || {} })) : [];
}
function broadcast(name) {
  const r = rooms.get(name);
  if (!r) return;
  const peers=peersOf(name);
  for(const c of r.values()){
    if(c.ws.readyState!==1)continue;
    // The lobby lists every player online. A challenge or a "no thanks" is shown only to the player it is for.
    const visible=name?peers:peers.map(({peer,presence:{inv,dec,...p}})=>({peer,presence:{
      ...p,...(inv&&inv.to===c.id?{inv}:{}),...(dec&&dec.to===c.id?{dec}:{})
    }}));
    c.ws.send(JSON.stringify({t:'peers',room:name,peers:visible}));
  }
}
// Guests get a name from their connection, so two guests never look the same.
// A guest keeps the same short tag on their device, so their name doesn't change each time the app opens.
const guestName=c=>'Guest '+(c.tag||(c.id||'0000').slice(0,4).toUpperCase());
const recent=at=>Math.abs(Date.now()-Number(at))<300000;
// What everyone in the lobby sees about one player. The team stays on the server for "View".
function lobbyEntry(c,data){
  const e={nm:c.user?c.user.username:guestName(c),st:data.st==='battle'?'battle':'idle'};
  if(c.user){c.card??=accounts.card(c.user.id);Object.assign(e,{tc:c.user.code,dn:c.card.dn,w:c.card.w,l:c.card.l})}else e.g=1;
  if(Number.isInteger(data.lead)&&data.lead>0&&data.lead<100000)e.lead=data.lead;
  const inv=data.inv,dec=data.dec;
  if(inv&&typeof inv.to==='string'&&/^[a-f0-9]{32}$/.test(inv.to)&&typeof inv.rm==='string'&&/^[A-Z0-9]{5}$/.test(inv.rm)&&recent(inv.at))e.inv={to:inv.to,rm:inv.rm,at:Number(inv.at)};
  if(dec&&typeof dec.to==='string'&&/^[a-f0-9]{32}$/.test(dec.to)&&typeof dec.rm==='string'&&/^[A-Z0-9]{5}$/.test(dec.rm)&&recent(dec.at))e.dec={to:dec.to,rm:dec.rm,at:Number(dec.at)};
  if(Array.isArray(data.team))c.team=accounts.lite(data.team);
  return e;
}
// A player's name, record or rating changed: show it in the lobby straight away.
function refreshCards(uids){
  const lobby=rooms.get('');let changed=false;
  for(const c of clients)if(c.user&&uids.includes(c.user.id)){
    c.card=accounts.card(c.user.id);const e=c.pres.get('');
    if(e&&lobby?.get(c.id)===c){Object.assign(e,{dn:c.card.dn,w:c.card.w,l:c.card.l});changed=true}
  }
  if(changed)broadcast('');
}
// "View": a signed-in player's public profile, or what a guest shows in the lobby.
function viewPlayer(c,op,p){
  if(!p||typeof p!=='object')accounts.fail('Invalid request.');
  const lobby=[...(rooms.get('')?.values()||[])];
  let uid,target;
  if(op==='player'){
    target=typeof p.peer==='string'?rooms.get('')?.get(p.peer):null;
    if(!target)accounts.fail('This player is no longer online.');
    uid=target.user?.id;
  }else{
    uid=accounts.userId(p.username);if(!uid)accounts.fail('No trainer with that username.');
    target=lobby.find(x=>x.user?.id===uid&&x.pres.get('')?.st!=='battle')||lobby.find(x=>x.user?.id===uid);
  }
  const live=target?{online:target.pres.get('')?.st||'idle',peer:target.id}:{online:null,peer:null};
  if(uid)return {...accounts.publicProfile(uid,c.user?.id),...live};
  return {guest:true,username:guestName(target),name:guestName(target),team:target.team||[],...live};
}
// ---------- battle results ----------
// Both games report how the battle ended. It is recorded when the two reports agree,
// or when one player forfeited. Battles between two guests are not stored.
const results=new Map();
function onResult(c,m){
  const room=typeof m.room==='string'?m.room:'',mine=c.pres.get(room);
  if(!/^ca6-[a-z0-9]{4,12}$/.test(room)||!mine||!Array.isArray(mine.team)||![true,false,null].includes(m.won))return;
  const fmt=Number(m.fmt),turns=Number(m.turns),seed=Number(m.seed);
  if(![1,2,3].includes(fmt)||!Number.isInteger(turns)||turns<0||turns>9999||!Number.isInteger(seed))return;
  for(const [k,v] of results)if(Date.now()-v.at>6*3600e3)results.delete(k);
  const key=room+':'+seed,entry=results.get(key)||{at:Date.now(),fmt,turns,sides:[null,null],done:false};results.set(key,entry);
  if(entry.done)return;
  const side=mine.host?0:1,snap=(x,pres)=>({uid:x.user?.id||null,name:x.user?.username||guestName(x),team:pres.team});
  entry.sides[side]={...snap(c,mine),won:m.won,ff:!!mine.ff};entry.turns=Math.max(entry.turns,turns);
  const other=[...(rooms.get(room)?.values()||[])].find(x=>x!==c&&Array.isArray(x.pres.get(room)?.team)&&!!x.pres.get(room).host!==!!mine.host);
  if(other&&!entry.sides[1-side])entry.sides[1-side]={...snap(other,other.pres.get(room)),ff:!!other.pres.get(room).ff};
  const a=entry.sides[side],b=entry.sides[1-side];if(!b)return;
  let winner;
  if(a.won!==undefined&&b.won!==undefined){
    if(a.won===null&&b.won===null)winner=-1;else if(a.won===true&&b.won===false)winner=side;else if(a.won===false&&b.won===true)winner=1-side;else return;
  }else if(a.won===false&&a.ff)winner=1-side;
  else if(a.won===true&&(b.ff||other?.pres.get(room)?.ff))winner=side;
  else return;
  entry.done=true;
  const players=entry.sides.map(x=>({uid:x.uid,name:x.name,team:x.team}));
  if(!players.some(x=>x.uid))return;
  try{accounts.recordBattle({kind:'online',fmt:entry.fmt,turns:entry.turns,players,winner});refreshCards(players.map(x=>x.uid).filter(Boolean))}
  catch(err){console.error('Could not record a battle',err.code||'unknown')}
}
function leave(c, name) {
  const r = rooms.get(name);
  if (!r || r.get(c.id) !== c) return;
  r.delete(c.id);
  c.pres.delete(name);
  if (!r.size) rooms.delete(name); else broadcast(name);
}

function clearIdentity(c){
  for(const room of [...c.pres.keys()])leave(c,room);
  c.session=null;c.user=null;
}
function identify(c){
  const base=(c.user?'user/'+c.user.id:'guest')+'/'+c.nonce;
  c.id=crypto.createHmac('sha256',accounts.connectionKey).update(base).digest('hex').slice(0,32);
}
wss.on('connection', (ws,req) => {
  const peer=req.socket.remoteAddress,ip=PROXY&&req.headers['x-real-ip']||peer;
  const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer);
  const secure=!!req.socket.encrypted||local||(PROXY&&req.headers['x-forwarded-proto']==='https');
  const c={ws,ip,secure,id:null,pres:new Map(),budget:80,last:Date.now()};
  clients.add(c);
  // A broken or oversized message closes this one connection. Without a listener it would stop the whole server.
  ws.on('error',()=>{});
  ws.on('message',async raw=>{
    const now=Date.now();
    c.budget=Math.min(80,c.budget+(now-c.last)*0.04);c.last=now;
    if(c.budget<1)return;
    c.budget--;
    let m;try{m=JSON.parse(raw)}catch{return}
    if(!m||typeof m!=='object')return;
    if(m.t==='hi'&&!c.id){
      c.nonce=(typeof m.id==='string'?m.id:'').replace(/[^a-z0-9]/gi,'').slice(0,64)||crypto.randomUUID();
      if(typeof m.tag==='string'&&/^[0-9A-F]{4}$/.test(m.tag))c.tag=m.tag;
      identify(c);ws.send(JSON.stringify({t:'ready',peer:c.id,secure}));return;
    }
    if(!c.id)return;
    if(m.t==='account'&&Number.isSafeInteger(m.seq)){
      const reply={t:'reply',seq:m.seq};
      if(c.busy){ws.send(JSON.stringify({...reply,error:'Please wait for the previous action.'}));return}
      c.busy=true;
      try{
        const prior=c.user;
        if(m.op==='player'||m.op==='profile')reply.data=viewPlayer(c,m.op,m.data);
        else reply.data=await accounts.call(c,m.op,m.data);
        if(m.op==='editProfile')refreshCards([c.user.id]);
        if(m.op==='logout'){
          for(const other of clients)if(other!==c&&other.session===c.session)other.ws.close(4001);
          clearIdentity(c);
        }
        if(prior!==c.user){
          for(const room of [...c.pres.keys()])leave(c,room);
          c.card=null;c.team=null;identify(c);reply.peer=c.id;
        }
      }catch(err){
        reply.error=err.reason?err.message:'Unable to complete this action. Please retry.';
        reply.reason=err.reason||'SERVER';
        // A session that ended signs this connection out. A guest has nothing to sign out of and stays where it is.
        if(err.reason==='SESSION'&&c.user){clearIdentity(c);c.card=null;identify(c);reply.peer=c.id}
        if(!err.reason)console.error('Account storage error',err.code||'unknown');
      }finally{c.busy=false}
      if(ws.readyState===1)ws.send(JSON.stringify(reply));
      return;
    }
    if(c.user&&!accounts.valid(c)){ws.close(4001);return}
    if(m.t==='result'){onResult(c,m);return}
    const name = typeof m.room === 'string' ? m.room : null;
    if (name === null || !ROOM_RE.test(name))return;
    if (m.t === 'join') {
      if (c.pres.has(name)) return;
      if (c.pres.size >= MAX_ROOMS_PER_CONN) return;
      if (!rooms.has(name)) rooms.set(name, new Map());
      const old=rooms.get(name).get(c.id);
      if(old&&old!==c)old.ws.terminate();
      rooms.get(name).set(c.id,c);
      c.pres.set(name, name?{}:lobbyEntry(c,{}));
      broadcast(name);
    } else if (m.t === 'leave') {
      leave(c, name);
    } else if (m.t === 'presence') {
      if (!c.pres.has(name)) return;
      const data = m.data && typeof m.data === 'object' && !Array.isArray(m.data) ? m.data : {};
      if (JSON.stringify(data).length > MAX_PRESENCE) return;
      data.tc=c.user?.code||'';
      data.nm=c.user?.username||guestName(c);
      c.pres.set(name,name?data:lobbyEntry(c,data));
      broadcast(name);
    }
  });
  ws.on('close',()=>{clients.delete(c);clearIdentity(c)});
});

setInterval(() => {
  for(const c of clients)if(c.user&&!accounts.valid(c))c.ws.close(4001);
  // drop sockets that stopped answering pings
  for (const ws of wss.clients) {
    if (ws._dead) { ws.terminate(); continue; }
    ws._dead = true;
    ws.ping();
    ws.once('pong', () => { ws._dead = false; });
  }
}, 30000);

// Hosting services stop the server this way before starting the next version. Players reconnect by themselves.
process.on('SIGTERM',()=>process.exit(0));

server.listen(PORT, process.env.HOST||'0.0.0.0', () => {
  console.log(`Pokémon Rift server running on port ${PORT}`);
  console.log(`  This computer:  ${tls?'https':'http'}://localhost:${PORT}`);
  if(process.env.HOST!=='127.0.0.1')for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  Same Wi-Fi:     ${tls?'https':'http'}://${a.address}:${PORT}`);
});
