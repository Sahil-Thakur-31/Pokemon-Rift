// Writes the Legendary and Mythical lists into public/js/data.js, from the user's pokemon-data export
// (pokemon/pokedex.csv: is_legendary and is_mythical, one row per species).
// Usage: node scripts/import-categories.js [path to pokemon-data]
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(require('node:os').homedir(),'Downloads','pokemon-data'));
const lines=fs.readFileSync(path.join(root,'pokemon/pokedex.csv'),'utf8').replace(/^﻿/,'').split(/\r?\n/).filter(Boolean);
// The columns used here are numbers, and no field before them holds a comma, so a plain split is enough.
const head=lines[0].split(','),col=k=>{const i=head.indexOf(k);if(i<0)throw Error('pokedex.csv has no '+k+' column');return i};
const ID=col('species_id'),L=col('is_legendary'),M=col('is_mythical');
const legend=[],myth=[];
for(const row of lines.slice(1)){const c=row.split(',');if(c[L]==='1')legend.push(+c[ID]);if(c[M]==='1')myth.push(+c[ID])}
const line=`const SP_LEGEND=new Set([${legend.join(',')}]),SP_MYTH=new Set([${myth.join(',')}]);`;
const file=path.resolve(__dirname,'../public/js/data.js'),src=fs.readFileSync(file,'utf8');
const marker=/^const SP_LEGEND=.*$/m;
if(!marker.test(src))throw Error('data.js has no "const SP_LEGEND=" line to replace');
fs.writeFileSync(file,src.replace(marker,line));
console.log(`PASS – ${legend.length} Legendary and ${myth.length} Mythical species written to data.js`);
