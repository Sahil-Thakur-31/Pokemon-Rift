// Serves the game and connects browsers to players on the same Wi-Fi (nearby.js). Nothing about the players is stored here.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
const nearby=require('./nearby')({log:m=>console.log(m)});

const PORT = Number(process.env.PORT) || 8080;
const ROOT = path.join(__dirname, '..', 'public');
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

// /nearby is the Wi-Fi bridge for browsers (nearby.js). Only pages this server gave out may use it: any website open on this
// computer could otherwise listen in and send messages to the players on the Wi-Fi.
const own=req=>{const o=req.headers.origin;if(!o)return true;try{return new URL(o).host===req.headers.host}catch{return false}};
server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>{});
  if(nearby.handles(req)&&own(req))nearby.upgrade(req,socket,head);
  else socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
});

// Hosting services stop the server this way before starting the next version. Players reconnect by themselves.
process.on('SIGTERM',()=>process.exit(0));

server.listen(PORT, process.env.HOST||'0.0.0.0', () => {
  console.log(`Pokémon Rift server running on port ${PORT}`);
  console.log(`  This computer:  ${tls?'https':'http'}://localhost:${PORT}`);
  if(process.env.HOST!=='127.0.0.1')for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  Same Wi-Fi:     ${tls?'https':'http'}://${a.address}:${PORT}`);
});
