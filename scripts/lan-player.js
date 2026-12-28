'use strict';
// A computer player for trying nearby play with one phone: runs the real game on this computer, on the same Wi-Fi.
// It shows up on the phone as "PC Tester", accepts every challenge and plays with the rival's brain.
//   node scripts/lan-player.js              wait for challenges
//   node scripts/lan-player.js --challenge  also challenge the first player it sees
//   --name="Brock"  a different name   --save=pc-player.json  the same player every time
const dgram=require('node:dgram'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const PORT=47777,name=(process.argv.find(a=>a.startsWith('--name='))||'--name=PC Tester').slice(7);
const read=f=>fs.readFileSync(path.join(__dirname,'..','public',f),'utf8');
const source=read('pokemon.js')+'\n{\n'+[...read('index.html').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m=>read(m[1])).join('\n')
 +'\nreturn {NET,PEER,acceptChallenge,challenge,leaveGame,aiChoose,submit,state:()=>B,clear:()=>{B=null},setCfg:o=>Object.assign(cfg,o),lobbyPresence,myStats,closeModal};}';
// The phone app's Nearby plugin, on a computer.
const sock=dgram.createSocket({type:'udp4',reuseAddr:true}),fns=new Set();
const broadcasts=()=>Object.values(os.networkInterfaces()).flat().filter(a=>a&&a.family==='IPv4'&&!a.internal).map(a=>{
 const ip=a.address.split('.').map(Number),mask=a.netmask.split('.').map(Number);return ip.map((x,i)=>(x|(~mask[i]&255))).join('.')});
const Nearby={
 start:()=>new Promise((res,rej)=>{sock.once('error',rej);sock.bind(PORT,()=>{sock.setBroadcast(true);res()})}),
 send:({host,text})=>new Promise((res,rej)=>{const to=host==='*'?broadcasts():[host];if(!to.length)return rej(Error('No network'));
  let n=to.length,ok=0;for(const h of to)sock.send(text,PORT,h,e=>{if(!e)ok++;if(!--n)ok?res():rej(e)})}),
 addListener:(ev,fn)=>{fns.add(fn);return {remove:()=>fns.delete(fn)}}};
sock.on('message',(m,r)=>{for(const f of fns)f({host:r.address,text:m.toString('utf8')})});
// --save=file keeps this player (its id, friends and record) between runs.
const saveTo=(process.argv.find(a=>a.startsWith('--save='))||'').slice(7);
const stored=new Map(saveTo&&fs.existsSync(saveTo)?Object.entries(JSON.parse(fs.readFileSync(saveTo,'utf8'))):[]);
const keep=()=>{if(saveTo)fs.writeFileSync(saveTo,JSON.stringify(Object.fromEntries(stored)))};
const storage={getItem:k=>stored.has(k)?stored.get(k):null,setItem:(k,v)=>{stored.set(k,String(v));keep()},removeItem:k=>{stored.delete(k);keep()}};
const element=()=>({innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{},classList:{add(){},remove(){},toggle(){},contains:()=>false},querySelectorAll:()=>[],querySelector:()=>null,appendChild(){},append(){},remove(){},insertAdjacentHTML(){},addEventListener(){},setAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),contains:()=>false,focus(){},offsetWidth:0});
const els=new Map(),document={querySelector:q=>{if(!els.has(q))els.set(q,element());return els.get(q)},querySelectorAll:()=>[],addEventListener(){},createElement:element,activeElement:null,body:element(),documentElement:element()};
const window={addEventListener(){},removeEventListener(){},scrollTo(){},Capacitor:{isNativePlatform:()=>true,Plugins:{Nearby}}};window.self=window.top=window;
const game=new Function('document','localStorage','sessionStorage','window','location','navigator','setTimeout','setInterval','addEventListener','confirm',source)
 (document,storage,storage,window,{protocol:'http:',hostname:'localhost',origin:'http://localhost'},{},(f,ms,...a)=>setTimeout(f,ms>=10000?ms:Math.min(ms,30),...a),setInterval,()=>{},()=>true);
game.setCfg({me:name,speed:.15});game.lobbyPresence();
const log=(...a)=>console.log(new Date().toLocaleTimeString(),...a);
log(`${name} is on the network (${broadcasts().join(', ')||'no network'}), port ${PORT}. Waiting for players…`);
let seen='',challenged=false;
setInterval(()=>{
 const N=game.NET,B=game.state();
 const list=N.players.filter(p=>!p.me).map(p=>p.nm+(p.st==='battle'?' (in battle)':'')).join(', ');
 if(list!==seen){seen=list;log(list?'Nearby: '+list:'No one nearby');}
 if(process.argv.includes('--challenge')&&!challenged&&!B&&!N.game){const p=N.players.find(p=>!p.me&&p.st!=='battle');if(p){challenged=true;log('Challenging',p.nm);game.challenge(p.peer)}}
 if(N.incoming.length&&!B&&!N.game){log('Accepting a challenge from',N.incoming[0].nm);game.acceptChallenge(N.incoming[0])}
 if(B&&B.live&&!B.busy&&!B.sent&&B.S.need[B.me])game.submit(JSON.parse(JSON.stringify(game.aiChoose(B.S,B.me))));
 if(B&&!B.live&&!B.busy&&B.S.phase==='over'){const s=game.myStats();log(`Battle over: ${B.S.winner===B.me?'PC won':B.S.winner===-1?'draw':'phone won'} after ${B.S.turn-1} turns. PC record ${s.wins}W ${s.losses}L.`);game.clear();game.leaveGame();game.closeModal()}
},300);
