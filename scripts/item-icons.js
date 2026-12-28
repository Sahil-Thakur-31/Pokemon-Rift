// Draws the held-item pictures that are not in the data pack (Booster Energy, Loaded Dice, Clear Amulet, Covert Cloak, Safety Goggles).
// Usage: node scripts/item-icons.js  -> public/art/items/<key>.png, 64 x 64
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const Z=64,Q=4;
function png(px){const chunk=(t,d)=>{const l=Buffer.alloc(4),b=Buffer.concat([Buffer.from(t),d]),c=Buffer.alloc(4);l.writeUInt32BE(d.length);c.writeUInt32BE(zlib.crc32(b));return Buffer.concat([l,b,c])};
 const raw=Buffer.alloc((Z*4+1)*Z);for(let y=0;y<Z;y++)for(let x=0;x<Z*4;x++)raw[y*(Z*4+1)+1+x]=px[y*Z*4+x];
 const h=Buffer.alloc(13);h.writeUInt32BE(Z,0);h.writeUInt32BE(Z,4);h[8]=8;h[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])}
// Shapes answer "is this point inside?"; the last one that says yes gives the colour. Every pixel is sampled 4 x 4 times for smooth edges.
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),dot=(cx,cy,r)=>(x,y)=>(x-cx)**2+(y-cy)**2<=r*r,oval=(cx,cy,a,b)=>(x,y)=>((x-cx)/a)**2+((y-cy)/b)**2<=1;
const poly=(...p)=>(x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c};
const round=(x0,y0,x1,y1,r)=>(x,y)=>{const dx=Math.max(x0+r-x,0,x-(x1-r)),dy=Math.max(y0+r-y,0,y-(y1-r));return x>=x0&&x<=x1&&y>=y0&&y<=y1&&dx*dx+dy*dy<=r*r};
const ring=(cx,cy,a,b,w)=>(x,y)=>oval(cx,cy,a,b)(x,y)&&!oval(cx,cy,a-w,b-w)(x,y);
const ART={
 booster:[[round(17,8,47,58,9),'#2a2f45'],[round(20,11,44,55,7),'#7b5cf0'],[round(20,11,32,55,7),'#9a80ff'],[round(24,4,40,12,3),'#c9d2ea'],[poly([35,15],[23,35],[31,35],[27,51],[42,29],[33,29],[38,15]),'#ffe15a']],
 dice:[[round(6,20,38,52,7),'#8f1d2c'],[round(8,22,36,50,6),'#e8384f'],...[[15,29],[29,29],[22,36],[15,43],[29,43]].map(p=>[dot(...p,3),'#ffffff']),[round(32,8,58,34,6),'#8f1d2c'],[round(34,10,56,32,5),'#ff6a7c'],...[[40,16],[50,16],[40,26],[50,26]].map(p=>[dot(...p,2.6),'#ffffff'])],
 amulet:[[ring(32,20,17,17,3),'#d9a441'],[oval(32,42,16,18),'#3f6fa8'],[oval(32,42,13,15),'#8fd6ff'],[oval(32,46,9,9),'#c8eeff'],[oval(27,35,4,5),'#ffffff'],[round(28,21,36,28,2),'#f2c76a']],
 cloak:[[poly([32,5],[46,14],[57,56],[44,60],[32,54],[20,60],[7,56],[18,14]),'#1c2338'],[poly([32,8],[44,16],[53,54],[43,57],[32,51],[21,57],[11,54],[20,16]),'#4a5a86'],[poly([32,8],[20,16],[11,54],[21,57],[27,40]),'#62749f'],[oval(32,21,9,11),'#141a2b'],[dot(32,35,3.5),'#f0b429']],
 goggles:[[round(3,25,61,37,5),'#3a2a1a'],[round(5,16,59,46,13),'#7a4a20'],[round(8,19,56,43,11),'#e79a3c'],[oval(20,31,10,10),'#22364d'],[oval(44,31,10,10),'#22364d'],[oval(20,31,8,8),'#7fd3f2'],[oval(44,31,8,8),'#7fd3f2'],[oval(17,28,3,3),'#ffffff'],[oval(41,28,3,3),'#ffffff']]};
for(const[k,shapes]of Object.entries(ART)){const px=new Uint8Array(Z*Z*4);
 for(let y=0;y<Z;y++)for(let x=0;x<Z;x++){let r=0,g=0,b=0,n=0;for(let i=0;i<Q*Q;i++){const sx=x+(i%Q+.5)/Q,sy=y+((i/Q|0)+.5)/Q;let c=null;for(const[f,h]of shapes)if(f(sx,sy))c=h;if(c){const v=hex(c);r+=v[0];g+=v[1];b+=v[2];n++}}
  if(n)px.set([r/n,g/n,b/n,n*255/(Q*Q)].map(Math.round),(y*Z+x)*4)}
 fs.writeFileSync(path.join(__dirname,'../public/art/items',k+'.png'),png(px))}
console.log('Drew '+Object.keys(ART).join(', '));
