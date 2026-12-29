'use strict';
// Runs the real game files without a browser, for the mode tests. launch(storage, names) starts one copy of the game:
// storage is what the device keeps between runs, and names are the game's own functions and values the test wants to reach.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..','public',name),'utf8');
const scripts=[...read('index.html').matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map(m=>m[1]);
const code=read('pokemon.js')+'\n{\n'+scripts.map(read).join('\n');
const store=(m=new Map())=>({map:m,get length(){return m.size},key:i=>[...m.keys()][i]??null,getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});
const element=()=>{const on=new Set();return{innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{setProperty(){}},classList:{add:c=>on.add(c),remove:c=>on.delete(c),toggle(){},contains:c=>on.has(c)},querySelectorAll:()=>[],querySelector:()=>null,appendChild(){},append(){},remove(){},insertAdjacentHTML(){},addEventListener(){},setAttribute(){},getAttribute:()=>null,removeAttribute(){},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),contains:()=>false,focus(){},closest:()=>null,animate:()=>({})}};
function launch(storage=store(),names=[]){
 const els=new Map(),timers=new Set();let dead=false;
 const document={querySelector:q=>{if(!els.has(q))els.set(q,element());return els.get(q)},querySelectorAll:()=>[],addEventListener(){},createElement:element,createDocumentFragment:element,activeElement:null,body:element(),documentElement:element(),hidden:false};
 const window={addEventListener(){},removeEventListener(){},scrollTo(){}};window.self=window.top=window;
 const later=(f,ms,...a)=>{const t=setTimeout(()=>{timers.delete(t);if(!dead)f(...a)},ms>=10000?ms:0);timers.add(t);return t},every=(f,ms)=>{const t=setInterval(()=>{if(!dead)f()},ms);timers.add(t);return t};
 const want=['cfg','team','B','view',...names];
 // Getters, so a test always sees the current value.
 const src=code+`\nreturn {${[...new Set(want)].map(n=>`get ${n}(){return typeof ${n}==='undefined'?undefined:${n}}`).join(',')},setB:b=>{B=b},setTeam:t=>{team=t},setView:v=>{view=v}};}`;
 const game=new Function('document','localStorage','sessionStorage','window','location','navigator','setTimeout','setInterval','addEventListener','confirm',src)
  (document,storage,store(),window,{protocol:'http:',hostname:'localhost',origin:'http://localhost'},{},later,every,()=>{},()=>true);
 return {g:game,storage,html:q=>document.querySelector(q).innerHTML,el:q=>document.querySelector(q),kill(){dead=true;for(const t of timers){clearTimeout(t);clearInterval(t)}}};
}
globalThis.MutationObserver??=class{observe(){}disconnect(){}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(what,fn,ms=20000){const t=Date.now();while(!fn()){if(Date.now()-t>ms)throw Error('Timed out: '+what);await wait(1)}}
module.exports={launch,store,wait,until};
