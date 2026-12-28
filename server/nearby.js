// Lets the game in a web browser play with phones and other browsers on the same Wi-Fi.
// The Android app finds players with small UDP messages on port 47777. A browser cannot send those, so a
// browser that opened the game from this computer connects here (same address as the page, path /nearby) and
// this computer passes its messages on: to the other browsers connected here, and out over the Wi-Fi.
// Nothing is stored and nothing leaves the local network.
const dgram=require('node:dgram'),os=require('node:os');
const {WebSocketServer}=require('ws');
const PORT=47777,MAX=60000;

function ownAddresses(){
  const all=new Set(['127.0.0.1']);
  for(const a of Object.values(os.networkInterfaces()).flat())if(a&&a.family==='IPv4')all.add(a.address);
  return all;
}
// One broadcast address per network this computer is on (like 10.0.0.255 for 10.0.0.x).
function broadcasts(){
  const out=new Set();
  for(const a of Object.values(os.networkInterfaces()).flat()){
    if(!a||a.family!=='IPv4'||a.internal||!a.netmask)continue;
    const ip=a.address.split('.').map(Number),mask=a.netmask.split('.').map(Number);
    out.add(ip.map((n,i)=>(n&mask[i])|(~mask[i]&255)).join('.'));
  }
  return [...out];
}
// The addresses others on the Wi-Fi can open the game at.
function lanUrls(port,secure){
  const out=[];
  for(const a of Object.values(os.networkInterfaces()).flat())
    if(a&&a.family==='IPv4'&&!a.internal)out.push(`${secure?'https':'http'}://${a.address}:${port}`);
  return out;
}

// Messages are only passed on to home-network addresses, never out to the internet.
const isLan=h=>{const p=h.split('.').map(Number);return p.every(v=>v<=255)&&(p[0]===10||p[0]===192&&p[1]===168||p[0]===172&&p[1]>=16&&p[1]<=31||p[0]===169&&p[1]===254||p[0]===100&&p[1]>=64&&p[1]<=127)};

module.exports=function nearby({log=()=>{}}={}){
  const wss=new WebSocketServer({noServer:true,maxPayload:MAX+1024});
  const browsers=new Map(); // name -> socket
  let n=0,udpOk=false,own=ownAddresses();
  setInterval(()=>{own=ownAddresses()},10000).unref();

  const udp=dgram.createSocket({type:'udp4',reuseAddr:true});
  udp.on('error',e=>{log('Wi-Fi messages unavailable: '+(e.code||e.message)+'. Browsers on this computer still see each other.');udpOk=false;try{udp.close()}catch{}});
  udp.bind(PORT,()=>{try{udp.setBroadcast(true);udpOk=true}catch(e){log('Wi-Fi broadcast unavailable: '+e.message)}});
  // A message from a phone (or another computer): every browser here gets it, as coming from that address.
  udp.on('message',(buf,rinfo)=>{
    if(own.has(rinfo.address)||buf.length>MAX)return; // our own broadcast coming back
    const out=JSON.stringify({from:rinfo.address,text:buf.toString('utf8')});
    for(const ws of browsers.values())if(ws.readyState===1)ws.send(out);
  });
  const udpSend=(text,hosts)=>{if(!udpOk)return;const buf=Buffer.from(text,'utf8');for(const h of hosts)udp.send(buf,PORT,h,()=>{})};

  wss.on('connection',ws=>{
    const me='b'+(++n);browsers.set(me,ws);
    let budget=200,last=Date.now();
    // A broken or oversized message closes this one browser's connection, not the server.
    ws.on('error',()=>{});
    ws.send(JSON.stringify({hello:me}));
    ws.on('message',raw=>{
      const now=Date.now();budget=Math.min(200,budget+(now-last)*0.1);last=now;if(budget<1)return;budget--;
      let m;try{m=JSON.parse(raw)}catch{return}
      if(!m||typeof m.text!=='string'||typeof m.to!=='string'||m.text.length>MAX)return;
      const out=JSON.stringify({from:me,text:m.text});
      if(m.to==='*'){
        for(const [name,other] of browsers)if(name!==me&&other.readyState===1)other.send(out);
        udpSend(m.text,broadcasts());
      }else if(browsers.has(m.to)){const other=browsers.get(m.to);if(other.readyState===1)other.send(out)}
      else if(/^\d{1,3}(\.\d{1,3}){3}$/.test(m.to)&&isLan(m.to)&&!own.has(m.to))udpSend(m.text,[m.to]);
    });
    ws.on('close',()=>browsers.delete(me));
  });
  setInterval(()=>{for(const ws of wss.clients){if(ws._dead){ws.terminate();continue}ws._dead=true;ws.ping();ws.once('pong',()=>{ws._dead=false})}},30000).unref();

  return {
    handles:req=>(req.url||'').split('?')[0]==='/nearby',
    upgrade:(req,socket,head)=>wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req)),
    urls:lanUrls,
    close(){try{udp.close()}catch{}for(const ws of wss.clients)ws.terminate()},
  };
};
