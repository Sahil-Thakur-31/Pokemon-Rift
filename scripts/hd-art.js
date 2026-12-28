// Makes the sharp artwork: shrinks the 512-pixel HOME renders in the user's pokemon-data export to small WebP files.
// Node has no image encoder, so this serves a page on http://localhost:8099 that does the shrinking in the browser.
// Open the page and wait for "Done". Writes public/art/hd/<pid>.webp and <pid>s.webp (shiny), and adds the list to public/pokedex.js.
// Run scripts/import-extras.js first. Usage: node scripts/hd-art.js [pokemon-data folder] [size]
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.argv[2]||path.join(require('node:os').homedir(),'Downloads','pokemon-data'));
const SIZE=+(process.argv[3]||224),PORT=8099;
const out=path.resolve(__dirname,'../public/art/hd'),dexFile=path.resolve(__dirname,'../public/pokedex.js');
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/^﻿/,'');
// Only pokemon_id and sprite_path are needed; both sit before any quoted field.
const list=[];
for(const file of['pokemon/pokedex.csv','pokemon/alternate-varieties.csv']){
  const lines=read(file).split(/\r?\n/),head=lines.shift().split(','),pi=head.indexOf('pokemon_id'),si=head.indexOf('sprite_path');
  for(const l of lines){if(!l)continue;const c=l.split(',');const dir=c[si].replace(/front\.png$/,'');if(dir===c[si])continue;
    for(const[kind,suffix]of[['home.png',''],['home-shiny.png','s']])if(fs.existsSync(path.join(root,dir+kind)))list.push({pid:+c[pi],src:dir+kind,name:c[pi]+suffix})}}
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const page=`<!doctype html><meta charset="utf-8"><title>Sharp artwork</title><body style="font:16px system-ui;padding:20px"><h1 id="s">Starting…</h1><canvas id="c" width="${SIZE}" height="${SIZE}"></canvas><script>
(async()=>{const list=await (await fetch('/list')).json(),c=document.getElementById('c'),x=c.getContext('2d'),s=document.getElementById('s');x.imageSmoothingQuality='high';let n=0,bytes=0;
for(const it of list){const img=await createImageBitmap(await (await fetch('/src?p='+encodeURIComponent(it.src))).blob());x.clearRect(0,0,${SIZE},${SIZE});x.drawImage(img,0,0,${SIZE},${SIZE});
 const b=await new Promise(r=>c.toBlob(r,'image/webp',.8));bytes+=b.size;await fetch('/save?n='+it.name,{method:'POST',body:b});n++;if(n%25===0||n===list.length)s.textContent=n+' / '+list.length+' · '+Math.round(bytes/1048576*10)/10+' MB'}
await fetch('/done',{method:'POST'});s.textContent='Done: '+n+' pictures, '+Math.round(bytes/1048576*10)/10+' MB'})().catch(e=>{document.getElementById('s').textContent='Error: '+e})
</script>`;
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');
  if(u.pathname==='/'){r.writeHead(200,{'content-type':'text/html'});return r.end(page)}
  if(u.pathname==='/list'){r.writeHead(200,{'content-type':'application/json'});return r.end(JSON.stringify(list))}
  if(u.pathname==='/src'){const p=path.join(root,u.searchParams.get('p'));if(!p.startsWith(root)||!list.some(i=>path.join(root,i.src)===p)){r.writeHead(404);return r.end()}
    r.writeHead(200,{'content-type':'image/png'});return fs.createReadStream(p).pipe(r)}
  if(u.pathname==='/save'&&q.method==='POST'){const n=u.searchParams.get('n');if(!/^\d+s?$/.test(n)){r.writeHead(400);return r.end()}
    const chunks=[];q.on('data',d=>chunks.push(d));q.on('end',()=>{fs.writeFileSync(path.join(out,n+'.webp'),Buffer.concat(chunks));r.end('ok')});return}
  if(u.pathname==='/done'&&q.method==='POST'){
    // hd: 1 = normal picture, 2 = normal and shiny.
    const hd={};for(const it of list)hd[it.pid]=(hd[it.pid]||0)+1;
    let t=fs.readFileSync(dexFile,'utf8').replace(/\nDEX_EXTRA\.hd=[^\n]*/,'');fs.writeFileSync(dexFile,t.trimEnd()+'\nDEX_EXTRA.hd='+JSON.stringify(hd)+';\n');
    console.log('Done:',list.length,'pictures');r.end('ok');return}
  r.writeHead(404);r.end()}).listen(PORT,'127.0.0.1',()=>console.log('Open http://localhost:'+PORT+' ('+list.length+' pictures at '+SIZE+'px)'));
