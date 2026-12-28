// Level-up moves for the Pokédex page: which moves each Pokémon learns by levelling up, and at what level,
// from the newest game that lists them. Reads the user's pokemon-data export and public/pokemon.js.
// Writes public/levelup.js. No network or npm dependencies. Usage: node scripts/import-levelup.js [pokemon-data folder]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||path.join(require('node:os').homedir(),'Downloads','pokemon-data'));
const pub=path.resolve(__dirname,'../public');
const {Learnsets}=JSON.parse(fs.readFileSync(path.join(root,'learnsets/showdown.json'),'utf8').replace(/^﻿/,''));
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(pub,'pokemon.js'),'utf8')+'\n;globalThis.P=POKE_DATA;',ctx);
const P=ctx.P,norm=s=>String(s).replace(/♀/g,'f').replace(/♂/g,'m').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
const byKey=new Map(P.moves.map(m=>[m.key,m.num]));
// One list per learnset: [level, move number, level, move number, …] in the order they are learned.
// Level 0 means it learns the move when it evolves.
function levels(key){const ls=Learnsets[key]?.learnset;if(!ls)return null;
  let gen=0;for(const codes of Object.values(ls))for(const c of codes){const m=/^(\d)L/.exec(c);if(m&&+m[1]>gen)gen=+m[1]}
  if(!gen)return null;const re=new RegExp('^'+gen+'L(\\d+)$'),out=[];
  for(const[k,codes]of Object.entries(ls)){const num=byKey.get(k);if(num==null)continue;for(const c of codes){const m=re.exec(c);if(m)out.push([+m[1],num,k])}}
  out.sort((a,b)=>a[0]-b[0]||a[2].localeCompare(b[2]));return out.flatMap(([l,n])=>[l,n])}
// Base forms by National Dex number; other forms only when they have their own list (Alolan Raichu, Hisuian Growlithe…).
const d={},p={},base=new Map();let missing=0;
for(const s of P.species){if(s.alt)continue;const l=levels(norm(s.n));if(l){d[s.dex]=l;base.set(s.dex,l.join())}else missing++}
for(const s of P.species){if(!s.alt)continue;const l=levels(norm(s.n));if(l&&l.join()!==base.get(s.dex))p[s.pid]=l}
const text='const DEX_LEVELUP = '+JSON.stringify({d,p})+';\n';
fs.writeFileSync(path.join(pub,'levelup.js'),text);
console.log({species:Object.keys(d).length,forms:Object.keys(p).length,withoutLevelUp:missing,kb:Math.round(text.length/1024)});
