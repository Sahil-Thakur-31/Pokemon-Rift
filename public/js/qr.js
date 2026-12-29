// Pokémon Rift: share a team as a QR code or a short text code. The QR maker is written here (byte mode, error correction
// level M, versions 1–25). Scanning uses the phone's own barcode reader where the browser has one; pasting the code always works.
const QR_ECC_M=[-1,10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28];
const QR_BLK_M=[-1,1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21];
function qrRaw(v){let r=(16*v+128)*v+64;if(v>=2){const n=Math.floor(v/7)+2;r-=(25*n-10)*n-55;if(v>=7)r-=36}return r}
const qrData=v=>Math.floor(qrRaw(v)/8)-QR_ECC_M[v]*QR_BLK_M[v];
function qrMul(x,y){let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x}return z&255}
function qrDivisor(d){const r=Array(d).fill(0);r[d-1]=1;let root=1;for(let i=0;i<d;i++){for(let j=0;j<d;j++){r[j]=qrMul(r[j],root);if(j+1<d)r[j]^=r[j+1]}root=qrMul(root,2)}return r}
function qrRem(data,div){const r=Array(div.length).fill(0);for(const b of data){const f=b^r.shift();r.push(0);div.forEach((c,i)=>r[i]^=qrMul(c,f))}return r}
function qrAlign(v){if(v===1)return[];const n=Math.floor(v/7)+2,step=v===32?26:Math.ceil((v*4+4)/(n*2-2))*2,out=[6];for(let p=v*4+10;out.length<n;p-=step)out.splice(1,0,p);return out}
// The matrix for some bytes: rows of booleans (true is dark), no quiet zone.
function qrMatrix(bytes){let v=1;for(;v<=25;v++){const cc=v<10?8:16;if(4+cc+bytes.length*8<=qrData(v)*8)break}if(v>25)throw new Error('Too much to fit in a QR code');
 const size=v*4+17,M=[...Array(size)].map(()=>Array(size).fill(false)),F=[...Array(size)].map(()=>Array(size).fill(false));
 const set=(x,y,d)=>{M[y][x]=d;F[y][x]=true};
 for(let i=0;i<size;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
 for(const[cx,cy]of[[3,3],[size-4,3],[3,size-4]])for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const x=cx+dx,y=cy+dy;if(x<0||y<0||x>=size||y>=size)continue;const d=Math.max(Math.abs(dx),Math.abs(dy));set(x,y,d!==2&&d!==4)}
 const al=qrAlign(v),n=al.length;for(let i=0;i<n;i++)for(let j=0;j<n;j++){if(i===0&&j===0||i===0&&j===n-1||i===n-1&&j===0)continue;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)set(al[i]+dx,al[j]+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1)}
 const fmt=mask=>{const data=0<<3|mask;let r=data;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);const b=(data<<10|r)^0x5412,g=i=>(b>>>i&1)!==0;
  for(let i=0;i<=5;i++)set(8,i,g(i));set(8,7,g(6));set(8,8,g(7));set(7,8,g(8));for(let i=9;i<15;i++)set(14-i,8,g(i));
  for(let i=0;i<8;i++)set(size-1-i,8,g(i));for(let i=8;i<15;i++)set(8,size-15+i,g(i));set(8,size-8,true)};
 fmt(0);
 if(v>=7){let r=v;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);const b=v<<12|r;for(let i=0;i<18;i++){const d=(b>>>i&1)!==0,a=size-11+i%3,c=Math.floor(i/3);set(a,c,d);set(c,a,d)}}
 // Data: mode, length, bytes, terminator and padding.
 const bits=[],put=(val,len)=>{for(let i=len-1;i>=0;i--)bits.push(val>>>i&1)};put(4,4);put(bytes.length,v<10?8:16);for(const b of bytes)put(b,8);
 const cap=qrData(v)*8;put(0,Math.min(4,cap-bits.length));put(0,(8-bits.length%8)%8);for(let p=0xEC;bits.length<cap;p^=0xEC^0x11)put(p,8);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a<<1|b,0));
 const nb=QR_BLK_M[v],ecl=QR_ECC_M[v],raw=Math.floor(qrRaw(v)/8),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb),div=qrDivisor(ecl),blocks=[];
 for(let i=0,k=0;i<nb;i++){const d=data.slice(k,k+shortLen-ecl+(i<nShort?0:1));k+=d.length;const e=qrRem(d,div);if(i<nShort)d.push(0);blocks.push(d.concat(e))}
 const cw=[];for(let i=0;i<blocks[0].length;i++)blocks.forEach((b,j)=>{if(i!==shortLen-ecl||j>=nShort)cw.push(b[i])});
 let i=0;for(let right=size-1;right>=1;right-=2){if(right===6)right=5;for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;
  if(!F[y][x]&&i<cw.length*8){M[y][x]=(cw[i>>>3]>>>(7-(i&7))&1)!==0;i++}}}
 const flip=mask=>{for(let y=0;y<size;y++)for(let x=0;x<size;x++){if(F[y][x])continue;const k=[(x+y)%2,y%2,x%3,(x+y)%3,(Math.floor(x/3)+Math.floor(y/2))%2,x*y%2+x*y%3,(x*y%2+x*y%3)%2,((x+y)%2+x*y%3)%2][mask];if(k===0)M[y][x]=!M[y][x]}};
 // Pick the mask that leaves the fewest long runs, 2×2 blocks and imbalance (good enough for every reader).
 let best=0,bestP=1e9;for(let m=0;m<8;m++){flip(m);fmt(m);const p=qrPenalty(M);if(p<bestP){bestP=p;best=m}flip(m)}
 flip(best);fmt(best);return M}
function qrPenalty(M){const n=M.length;let p=0,dark=0;
 for(let y=0;y<n;y++)for(const line of[0,1]){let run=1;for(let x=1;x<=n;x++){const a=line?M[x-1]?.[y]:M[y][x-1],b=x<n?(line?M[x][y]:M[y][x]):!a;if(x<n&&a===b)run++;else{if(run>=5)p+=run-2;run=1}}}
 for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){const c=M[y][x];if(c===M[y][x+1]&&c===M[y+1][x]&&c===M[y+1][x+1])p+=3}
 for(const r of M)for(const c of r)if(c)dark++;p+=Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10;return p}
function qrSVG(text,label='QR code'){const M=qrMatrix([...new TextEncoder().encode(text)]),n=M.length,q=4;let d='';
 M.forEach((r,y)=>{let x=0;while(x<n){if(!r[x]){x++;continue}let e=x;while(e<n&&r[e])e++;d+=`M${x+q} ${y+q}h${e-x}v1h${x-e}z`;x=e}});
 return `<svg class="qrSvg" viewBox="0 0 ${n+q*2} ${n+q*2}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#0b1020"/></svg>`}

// ---------- team codes ----------
// "PR1" then the team packed into bytes (base64url): name, then for each Pokémon its species, moves, ability, item, nature, EVs, IVs, nickname.
// "PR2" is the same plus, for each Pokémon, its custom types and base stats; it is only used when a team has them, so older games still read the rest.
const TCODE='PR1';
// Text cut to 60 bytes at a whole letter (a letter with its accents and vowel signs), never in the middle of one.
function qrBytes(s){const E=new TextEncoder(),out=[];s=String(s);const parts=typeof Intl!=='undefined'&&Intl.Segmenter?[...new Intl.Segmenter().segment(s)].map(x=>x.segment):[...s];
 for(const ch of parts){const b=E.encode(ch);if(out.length+b.length>60)break;out.push(...b)}return out}
const b64u=a=>btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const ub64u=t=>{t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';return Uint8Array.from(atob(t),c=>c.charCodeAt(0))};
function teamCode(builds,name=''){const o=[],u8=v=>o.push(v&255),u16=v=>o.push(v>>8&255,v&255),str=s=>{const b=qrBytes(s);u8(b.length);o.push(...b)};
 str(name);const list=builds.slice(0,6);u8(list.length);
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),ext=b=>{const d=build(b.sp);return(Array.isArray(b.ty)&&b.ty.length&&!same(b.ty,d.ty)?1:0)|(Array.isArray(b.bs)&&b.bs.length===6&&!same(b.bs,d.bs)?2:0)},v2=list.some(ext);
 for(const b of list){const sp=SP[b.sp],def=build(b.sp),ai=Math.max(0,sp.abs.indexOf(b.ab)),iv=(b.iv||def.iv).some(x=>x!==31),nick=b.nick&&b.nick!==def.nick,it=b.it&&b.it!=='none'?b.it:'';
  u16(sp.pid);u8(b.mv.length);b.mv.slice(0,4).forEach(i=>u16(MV[i].num));
  u8(ai|(b.g==='M'?4:b.g==='F'?8:0)|(b.shiny?16:0)|(nick?32:0)|(iv?64:0)|(it?128:0));
  const nat=b.nat||def.nat;u8(nat[0]*8+nat[1]);(b.ev||def.ev).forEach(u8);if(iv)(b.iv).forEach(u8);if(nick)str(b.nick);if(it)str(it);
  if(v2){const x=ext(b);u8(x);if(x&1){u8(b.ty.length);b.ty.slice(0,2).forEach(u8)}if(x&2)b.bs.forEach(u8)}}
 return(v2?'PR2':TCODE)+b64u(o)}
// A code back into a team, checked like any saved team. Returns {name,team,filled} or null; {newer:true} when it has Pokémon this game doesn't know.
// A team of fewer than 6 is filled up from the starter team.
function readTeamCode(text){const t=String(text||'').replace(/\s+/g,''),M=t.match(/PR([12])([A-Za-z0-9_-]+)/);if(!M)return null;const v2=M[1]==='2';
 try{const a=ub64u(M[2]);let i=0;const u8=()=>{if(i>=a.length)throw 0;return a[i++]},u16=()=>u8()<<8|u8(),str=()=>{const n=u8();if(i+n>a.length)throw 0;const s=new TextDecoder().decode(a.slice(i,i+n));i+=n;return s};
  const name=str(),n=u8();if(!n||n>6)return null;const team=[];
  for(let j=0;j<n;j++){const pid=u16(),mc=u8(),moveNums=[];for(let m=0;m<mc;m++)moveNums.push(u16());const f=u8(),nb=u8(),ev=[...Array(6)].map(u8),iv=f&64?[...Array(6)].map(u8):[31,31,31,31,31,31];
   const nick=f&32?str():'',it=f&128?str():'none';let ty,bs;if(v2){const x=u8();if(x&1){const c=u8();if(c<1||c>2)throw 0;ty=[...Array(c)].map(u8)}if(x&2)bs=[...Array(6)].map(u8)}
   const id=dexIndex.get(pid);if(id==null)return{newer:true};const sp=SP[id];
   team.push(sanitizeBuild({pid,moveNums,ab:sp.abs[f&3]||sp.ab,it,g:f&4?'M':f&8?'F':undefined,shiny:!!(f&16),nat:[nb>>3,nb&7],ev,iv,...(nick?{nick}:{}),...(ty?{ty}:{}),...(bs?{bs}:{})}))}
  const filled=6-team.length;for(const d of DEF_TEAM()){if(team.length>=6)break;if(!team.some(x=>SP[x.sp].dex===SP[d.sp].dex))team.push(sanitizeBuild(d))}
  return{name:teamNameClean(name),team,filled}}catch{return null}}

// ---------- share and add ----------
const QRS={stream:null,timer:0,busy:false,run:0};
function qrStop(){QRS.run++;clearInterval(QRS.timer);QRS.timer=0;if(QRS.stream){QRS.stream.getTracks().forEach(t=>t.stop());QRS.stream=null}QRS.busy=false}
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',()=>{if(document.hidden&&(QRS.stream||QRS.busy)){qrStop();const box=$('#qrCam');if(box){box.innerHTML=`<button type="button" class="pri" id="qrScan">${icon('qr')}<span>Scan QR code</span></button>`;const e=$('#qrErr'),sc=$('#qrScan');if(sc)sc.onclick=()=>qrScan(t=>{if(e){e.textContent=t;e.hidden=!t}})}}})
async function qrCopy(text,btn){let ok=false;try{await navigator.clipboard.writeText(text);ok=true}catch{const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;opacity:0';document.body.append(ta);ta.select();try{ok=document.execCommand('copy')}catch{}ta.remove()}
 if(btn){const old=btn.innerHTML;btn.innerHTML=`${icon(ok?'shield':'warn')}<span>${ok?'Copied':'Copy failed'}</span>`;setTimeout(()=>{if(btn.isConnected)btn.innerHTML=old},1600)}}
function shareTeam(builds,name){const code=teamCode(builds,name);
 modal(`<h3 class="teamsH">Share ${esc(name||'team')}</h3><div class="qrBox">${qrSVG(code,'QR code for '+(name||'this team'))}</div>
 <div class="teamRowMons">${builds.map(b=>sprite(b,false)).join('')}</div><p class="qrHint">Scan it with Add from code on another phone, or send the code.</p>
 <div class="qrCode" id="qrCodeTxt">${esc(code)}</div>
 <button type="button" class="psCopy" id="psCopy">${icon('copy')}<span>Copy as Showdown text</span></button>
 <div class="teamListTools"><button type="button" class="pri" id="qrCopy">${icon('copy')}<span>Copy code</span></button>${navigator.share?`<button type="button" id="qrSend">${icon('arrow')}<span>Send</span></button>`:''}<button type="button" id="mclose">Done</button></div>`,()=>{
  $('#qrCopy').onclick=e=>qrCopy(code,e.currentTarget);$('#psCopy').onclick=e=>qrCopy(pasteText(builds),e.currentTarget);const s=$('#qrSend');if(s)s.onclick=()=>navigator.share({title:'Pokémon Rift team',text:code}).catch(()=>{})})}
// On an iPhone the app has its own QR camera (the page can't read codes there).
const qrNative=()=>{const N=window.Capacitor?.Plugins?.Nearby;return N?.scanCode?N:null};
const qrCanScan=()=>!!qrNative()||'BarcodeDetector' in window&&!!navigator.mediaDevices?.getUserMedia&&isSecureContext;
// Add a team from a code: scan it with the camera (where the phone can read QR codes) or paste it.
function importTeam(){qrStop();
 modal(`<h3 class="teamsH">Add a team</h3>${qrCanScan()?`<div class="qrCam" id="qrCam"><button type="button" class="pri" id="qrScan">${icon('qr')}<span>Scan QR code</span></button></div>`:''}
 <label class="qrPasteL" for="qrPaste">${qrCanScan()?'Or paste a team code or Showdown text':'Paste a team code or Showdown text'}</label><textarea id="qrPaste" class="qrPaste" rows="5" placeholder="PR1… or&#10;Garchomp @ Choice Scarf&#10;Ability: Rough Skin&#10;- Earthquake" spellcheck="false" autocomplete="off"></textarea><p class="qrErr" id="qrErr" hidden></p>
 <div class="teamListTools"><button type="button" class="pri" id="qrRead">${icon('plus')}<span>Add team</span></button><button type="button" id="qrCancel">Cancel</button></div>`,()=>{
  $('#qrCancel').onclick=()=>{qrStop();closeAllModals();teamsModal()};const err=t=>{const e=$('#qrErr');e.textContent=t;e.hidden=!t};
  $('#qrRead').onclick=()=>{const v=$('#qrPaste').value,r=readTeamCode(v)||readPaste(v);if(!r)return err(/^\s*https?:/i.test(v)?'That is a link. Open it, copy the team’s text and paste that.':'That doesn’t look like a team. Check it was copied in full.');if(r.none)return err(r.notes.slice(0,3).join('. ')+'.');if(r.newer)return err('This team has Pokémon your game doesn’t have yet. Update the game, then try again.');qrStop();importPreview(r)};
  $('#qrPaste').oninput=()=>err('');
  const sc=$('#qrScan');if(sc)sc.onclick=()=>qrScan(err)})}
function qrFound(t,err){const r=readTeamCode(t);if(r?.newer)err('This team has Pokémon your game doesn’t have yet. Update the game, then try again.');else if(r){qrStop();feelBuzz?.(40);importPreview(r);return true}else if(t)err('That QR code isn’t a Pokémon Rift team.');return false}
async function qrNativeScan(err){QRS.busy=true;err('');try{const r=await qrNative().scanCode();if(r?.text)qrFound(r.text,err)}catch(e){err(e?.code==='DENIED'?'Camera permission is off. Allow it for Pokémon Rift in the iPhone’s Settings, or paste the code.':'The camera couldn’t start. Paste the code instead.')}QRS.busy=false}
async function qrScan(err){const box=$('#qrCam');if(!box||QRS.stream||QRS.busy)return;if(qrNative())return qrNativeScan(err);QRS.busy=true;const run=++QRS.run,sc=$('#qrScan');if(sc)sc.disabled=true;let det;
 try{const f=await BarcodeDetector.getSupportedFormats();if(!f.includes('qr_code'))throw new Error('no qr');det=new BarcodeDetector({formats:['qr_code']})}catch{QRS.busy=false;box.innerHTML=`<p class="qrHint">This phone can’t read QR codes here. Paste the code instead.</p>`;return}
 let stream;try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})}catch(e){QRS.busy=false;if(run!==QRS.run||!box.isConnected)return;box.innerHTML=`<p class="qrHint">${e?.name==='NotAllowedError'?'Camera permission was turned down. Allow it in the phone’s settings, or paste the code.':'The camera couldn’t start. Paste the code instead.'}</p>`;return}
 // Closed or stopped while the camera was starting: let it go.
 if(run!==QRS.run||!box.isConnected){stream.getTracks().forEach(t=>t.stop());QRS.busy=false;return}QRS.stream=stream;QRS.busy=false;
 box.innerHTML=`<video id="qrVid" playsinline muted></video><span class="qrAim" aria-hidden="true"></span><button type="button" class="iconBtn qrCamX" id="qrCamX" aria-label="Stop camera">${icon('close')}</button>`;
 const vid=$('#qrVid');vid.srcObject=QRS.stream;try{await vid.play()}catch{}
 $('#qrCamX').onclick=()=>{qrStop();importTeam()};
 let busy=false;const tm=QRS.timer=setInterval(async()=>{if(run!==QRS.run){clearInterval(tm);return}if(!vid.isConnected){qrStop();return}if(busy||vid.readyState<2)return;busy=true;
  try{const codes=await det.detect(vid);for(const c of codes)if(qrFound(c.rawValue,err))return}catch{}busy=false},250)}
function importPreview(r){let name=teamNameClean(r.name)||'Shared';if(TEAMS.list.some(x=>x.name.toLowerCase()===name.toLowerCase()))name=teamFreeName(name.slice(0,14));
 modal(`<h3 class="teamsH">Add ${esc(name)}?</h3><div class="teamRowMons big">${r.team.map(b=>sprite(b,false)).join('')}</div>
 ${r.filled>0?`<p class="qrHint">It had ${6-r.filled} Pokémon; ${r.filled} from the starter team fill the rest.</p>`:''}<ul class="qrMons">${r.team.map(b=>`<li><b>${esc(b.nick)}</b><span>${b.mv.map(i=>esc(MV[i].n)).join(' · ')}</span></li>`).join('')}</ul>${r.notes?.length?`<div class="psNotes"><b>Changed or left out</b><ul>${r.notes.slice(0,12).map(n=>`<li>${esc(n)}</li>`).join('')}${r.notes.length>12?`<li>and ${r.notes.length-12} more</li>`:''}</ul></div>`:''}
 <div class="teamListTools"><button type="button" class="pri" data-imp="use">${icon('flag')}<span>Add and use</span></button><button type="button" data-imp="keep">${icon('plus')}<span>Add</span></button><button type="button" id="qrCancel">Cancel</button></div>`,()=>{$('#qrCancel').onclick=()=>{closeAllModals();teamsModal()};
  $('#modalc').querySelectorAll('[data-imp]').forEach(b=>b.onclick=()=>{if(b.dataset.imp==='use'&&teamBusy())return;const x=addTeam(r.team,name,b.dataset.imp==='use');if(!x)return;closeAllModals();render();teamsModal()})})}
