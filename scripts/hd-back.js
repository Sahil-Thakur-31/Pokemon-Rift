// Makes the sharp back views for your own Pokémon in battle: takes the first frame of the 512-pixel animated 3D renders
// in the user's pokemon-data export (animations/pokemon/<folder>/<game>-back.webp), crops it to the Pokémon and shrinks it to WebP.
// The frames are cropped and sized like the HOME artwork in art/hd, so the front and back pictures match.
// Node has no image decoder, so this serves a page on http://localhost:8098 that does the work in the browser.
// Open the page and wait for "Done". Writes public/art/hdb/<pid>.webp and <pid>s.webp (shiny), and adds the list to public/pokedex.js.
// Run scripts/import-extras.js first. Usage: node scripts/hd-back.js [pokemon-data folder] [size]
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(process.argv[2]||path.join(require('node:os').homedir(),'Downloads','pokemon-data'));
const SIZE=+(process.argv[3]||224),PORT=8098;
const out=path.resolve(__dirname,'../public/art/hdb'),dexFile=path.resolve(__dirname,'../public/pokedex.js');
// Newest games first: their models are closest to the HOME artwork.
const GAMES=['gen-ix-scarlet-violet','gen-viii-sword-shield','gen-ix-legends-za','gen-ix-champions','gen-viii-brilliant-diamond-shining-pearl','gen-vii-lets-go-pikachu-lets-go-eevee'];
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/^﻿/,'');
const find=(dir,kind)=>{for(const g of GAMES)for(const ext of['.webp','.gif']){const f=dir+g+kind+ext;if(fs.existsSync(path.join(root,f)))return f}return null};
// Only pokemon_id and sprite_path are needed; both sit before any quoted field.
const list=[];
for(const file of['pokemon/pokedex.csv','pokemon/alternate-varieties.csv']){
  const lines=read(file).split(/\r?\n/),head=lines.shift().split(','),pi=head.indexOf('pokemon_id'),si=head.indexOf('sprite_path');
  for(const l of lines){if(!l)continue;const c=l.split(',');if(!/front\.png$/.test(c[si]))continue;
    const dir=c[si].replace(/front\.png$/,'').replace(/^sprites\//,'animations/'),back=find(dir,'-back'),shiny=find(dir,'-back-shiny');
    if(back)list.push({pid:+c[pi],src:back,name:c[pi]});if(back&&shiny)list.push({pid:+c[pi],src:shiny,name:c[pi]+'s'})}}
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
// The page decodes only the first frame (ImageDecoder reads the start of the file), crops to the visible pixels and
// draws the Pokémon 90% of the picture tall or wide, centred, standing near the bottom edge like the HOME artwork.
const page=`<!doctype html><meta charset="utf-8"><title>Sharp back views</title><body style="font:16px system-ui;padding:20px"><h1 id="s">Starting…</h1><canvas id="c" width="${SIZE}" height="${SIZE}"></canvas><script>
const S=${SIZE},c=document.getElementById('c'),x=c.getContext('2d'),w=new OffscreenCanvas(512,512),wx=w.getContext('2d',{willReadFrequently:true}),s=document.getElementById('s');x.imageSmoothingQuality='high';
async function frame(src){const stop=new AbortController(),r=await fetch('/src?p='+encodeURIComponent(src),{signal:stop.signal}),type=r.headers.get('content-type');
 if('ImageDecoder' in window){const d=new ImageDecoder({data:r.body,type});try{const {image}=await d.decode({frameIndex:0});const b=await createImageBitmap(image);image.close();return b}finally{d.close();stop.abort()}}
 return createImageBitmap(await r.blob())}
function box(img){if(w.width!==img.width||w.height!==img.height){w.width=img.width;w.height=img.height}wx.clearRect(0,0,w.width,w.height);wx.drawImage(img,0,0);
 const d=wx.getImageData(0,0,w.width,w.height).data;let x0=1e9,y0=1e9,x1=-1,y1=-1;
 for(let y=0;y<w.height;y++)for(let i=y*w.width*4+3,xx=0;xx<w.width;xx++,i+=4)if(d[i]>40){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(y<y0)y0=y;if(y>y1)y1=y}
 return x1<0?null:{x:x0,y:y0,w:x1-x0+1,h:y1-y0+1}}
(async()=>{const list=await (await fetch('/list')).json();let n=0,bytes=0,skipped=[];
for(const it of list){try{const img=await frame(it.src),b=box(img);if(!b){skipped.push(it.name);continue}
 const k=S*.9/Math.max(b.w,b.h),dw=b.w*k,dh=b.h*k;x.clearRect(0,0,S,S);x.drawImage(img,b.x,b.y,b.w,b.h,(S-dw)/2,S*.975-dh,dw,dh);img.close();
 const blob=await new Promise(r=>c.toBlob(r,'image/webp',.8));bytes+=blob.size;await fetch('/save?n='+it.name,{method:'POST',body:blob});n++}
 catch(e){skipped.push(it.name+' '+e.message)}
 if(n%25===0)s.textContent=n+' / '+list.length+' · '+Math.round(bytes/1048576*10)/10+' MB'}
await fetch('/done',{method:'POST',body:JSON.stringify(skipped)});s.textContent='Done: '+n+' pictures, '+Math.round(bytes/1048576*10)/10+' MB'+(skipped.length?' · skipped '+skipped.length:'')})().catch(e=>{s.textContent='Error: '+e})
</script>`;
const saved=new Set();
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');
  if(u.pathname==='/'){r.writeHead(200,{'content-type':'text/html'});return r.end(page)}
  if(u.pathname==='/list'){r.writeHead(200,{'content-type':'application/json'});return r.end(JSON.stringify(list))}
  if(u.pathname==='/src'){const p=path.join(root,u.searchParams.get('p'));if(!p.startsWith(root)||!list.some(i=>path.join(root,i.src)===p)){r.writeHead(404);return r.end()}
    r.writeHead(200,{'content-type':p.endsWith('.gif')?'image/gif':'image/webp'});const f=fs.createReadStream(p);r.on('close',()=>f.destroy());return f.pipe(r)}
  if(u.pathname==='/save'&&q.method==='POST'){const n=u.searchParams.get('n');if(!/^\d+s?$/.test(n)){r.writeHead(400);return r.end()}
    const chunks=[];q.on('data',d=>chunks.push(d));q.on('end',()=>{fs.writeFileSync(path.join(out,n+'.webp'),Buffer.concat(chunks));saved.add(n);r.end('ok')});return}
  if(u.pathname==='/done'&&q.method==='POST'){const chunks=[];q.on('data',d=>chunks.push(d));q.on('end',()=>{
    // hdb: 1 = normal back view, 2 = normal and shiny.
    const hdb={};for(const n of saved)if(!n.endsWith('s'))hdb[n]=saved.has(n+'s')?2:1;
    const t=fs.readFileSync(dexFile,'utf8').replace(/\nDEX_EXTRA\.hdb=[^\n]*/,'');fs.writeFileSync(dexFile,t.trimEnd()+'\nDEX_EXTRA.hdb='+JSON.stringify(hdb)+';\n');
    console.log('Done:',saved.size,'pictures. Skipped:',String(Buffer.concat(chunks)));r.end('ok')});return}
  r.writeHead(404);r.end()}).listen(PORT,'127.0.0.1',()=>console.log('Open http://localhost:'+PORT+' ('+list.length+' pictures at '+SIZE+'px)'));
