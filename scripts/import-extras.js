// Adds the extras to the offline pack from the user's pokemon-data export: shiny pictures, Pokédex entries
// (category, description, height, evolutions) and held-item icons. No network or npm dependencies.
// Writes public/pokedex.js, public/art/s/ (shiny front and back) and public/art/items/.
// The sharp artwork is made separately (scripts/hd-art.js): it needs a browser to shrink the pictures.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(require('node:os').homedir(),'Downloads','pokemon-data'));
const out=path.resolve(__dirname,'../public');
const read=name=>fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,'');
// CSV with quoted fields that may hold commas, doubled quotes and line breaks.
// keep(row) picks the rows to hold on to, so the big translation tables don't fill the memory.
function csv(name,keep=()=>true){
  const t=read(name),out=[];let head=null,row=[],cell='',q=false;
  const end=()=>{row.push(cell);cell='';if(row.length>1||row[0]){if(!head)head=row;else{const o={};for(let i=0;i<head.length;i++)o[head[i]]=row[i]??'';if(keep(o))out.push(o)}}row=[]};
  for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);
    if(q){if(c===34){if(t.charCodeAt(i+1)===34){cell+='"';i++}else q=false}else{let j=t.indexOf('"',i);if(j<0)j=t.length;cell+=t.slice(i,j);i=j-1}}
    else if(c===34)q=true;else if(c===44){row.push(cell);cell=''}
    else if(c===10||c===13){if(c===13&&t.charCodeAt(i+1)===10)i++;end()}
    else{let j=i;while(j<t.length){const x=t.charCodeAt(j);if(x===34||x===44||x===10||x===13)break;j++}cell+=t.slice(i,j);i=j-1}}
  if(cell||row.length)end();
  return out;
}
const tidy=s=>s.replace(/[\u000c\u00ad]/g,' ').replace(/-\s*\n\s*/g,'-').replace(/\s+/g,' ').replace(/POKéMON/g,'Pokémon').trim();
const title=s=>s.split('-').map(w=>w&&w[0].toUpperCase()+w.slice(1)).join(' ');

// ---------- species and varieties, in the same order as the main import ----------
const defaults=csv('pokemon/pokedex.csv'),variants=csv('pokemon/alternate-varieties.csv');
const rows=defaults.concat(variants.sort((a,b)=>a.pokemon_id-b.pokemon_id));
const names=Object.fromEntries(defaults.map(r=>[r.species_id,r.species_name]));

// ---------- Pokédex text (English) ----------
const genus={};for(const r of csv('translations/pokemon_species_names.csv',r=>r.local_language_id==='9'))if(r.local_language_id==='9'&&r.genus)genus[r.pokemon_species_id]=r.genus;
const flavor={},flavorV={};
for(const r of csv('translations/pokemon_species_flavor_text.csv',r=>r.language_id==='9')){if(r.language_id!=='9')continue;const v=+r.version_id;
  if(!(r.species_id in flavorV)||v>flavorV[r.species_id]){flavorV[r.species_id]=v;flavor[r.species_id]=tidy(r.flavor_text)}}

// ---------- evolutions ----------
// from: the species it evolves from. how: how it evolves, from the newest game that lists it.
const from={},how={},next={};
for(const r of defaults)if(r.evolves_from_species_id){from[r.species_id]=+r.evolves_from_species_id;(next[r.evolves_from_species_id]??=[]).push(+r.species_id)}
const items=Object.fromEntries(csv('items/items.csv').map(r=>[r.id,r.identifier]));
for(const r of csv('evolutions/pokemon_evolution.csv')){
  const t=r.evolution_trigger,lv=r.minimum_level,item=r.trigger_item||items[r.trigger_item_id]||'',held=items[r.held_item_id]||'';
  let s=t==='level-up'?(lv?'Level '+lv:r.minimum_happiness?'High friendship':r.known_move_type_id?'Level up knowing a move of a type':r.known_move_id?'Level up knowing a move':r.location_id?'Level up at a special place':'Level up')
   :t==='use-item'?'Use '+title(item):t==='trade'?(held?'Trade holding '+title(held):'Trade'):title(t);
  if(t==='level-up'&&r.time_of_day)s+=' ('+r.time_of_day+')';if(t==='level-up'&&held)s+=' holding '+title(held);
  how[r.evolved_species_id]=s}

// ---------- pictures ----------
const shinyDir=path.join(out,'art/s'),itemDir=path.join(out,'art/items');
for(const d of[shinyDir,itemDir]){fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true})}
const shiny={};let shinyBytes=0;
for(const r of rows){
  const pid=+r.pokemon_id,front=r.sprite_path.replace(/front\.png$/,'shiny.png'),back=r.sprite_path.replace(/front\.png$/,'back-shiny.png');
  if(front===r.sprite_path||!fs.existsSync(path.join(root,front)))continue;
  fs.copyFileSync(path.join(root,front),path.join(shinyDir,pid+'.png'));shinyBytes+=fs.statSync(path.join(shinyDir,pid+'.png')).size;let has=1;
  if(fs.existsSync(path.join(root,back))){fs.copyFileSync(path.join(root,back),path.join(shinyDir,pid+'b.png'));shinyBytes+=fs.statSync(path.join(shinyDir,pid+'b.png')).size;has=2}
  shiny[pid]=has}
// Held items: the game's key and the picture's file name.
const ITEM_FILES={satchel:'leftovers',charm:'focus-sash',orb:'life-orb',scarf:'choice-scarf',band:'choice-band',visor:'choice-specs',vest:'assault-vest',shell:'rocky-helmet',
 berry:'lum-berry',sitrus:'sitrus-berry',oran:'oran-berry',chesto:'chesto-berry',figy:'figy-berry',liechi:'liechi-berry',petaya:'petaya-berry',salac:'salac-berry',
 belt:'expert-belt',muscle:'muscle-band',glasses:'wise-glasses',scope:'scope-lens',widelens:'wide-lens',policy:'weakness-policy',bell:'shell-bell',
 evio:'eviolite',balloon:'air-balloon',boots:'heavy-duty-boots',sludge:'black-sludge',bright:'bright-powder',
 toxicorb:'toxic-orb',flameorb:'flame-orb',clay:'light-clay',damprock:'damp-rock',heatrock:'heat-rock',smoothrock:'smooth-rock',icyrock:'icy-rock',claw:'quick-claw',whiteherb:'white-herb',
 silkscarf:'silk-scarf',charcoal:'charcoal',mysticwater:'mystic-water',magnet:'magnet',miracleseed:'miracle-seed',nevermeltice:'never-melt-ice',blackbelt:'black-belt',poisonbarb:'poison-barb',
 softsand:'soft-sand',sharpbeak:'sharp-beak',twistedspoon:'twisted-spoon',silverpowder:'silver-powder',hardstone:'hard-stone',spelltag:'spell-tag',dragonfang:'dragon-fang',blackglasses:'black-glasses',metalcoat:'metal-coat',fairyfeather:'fairy-feather',
 chilan:'chilan-berry',occa:'occa-berry',passho:'passho-berry',wacan:'wacan-berry',rindo:'rindo-berry',yache:'yache-berry',chople:'chople-berry',kebia:'kebia-berry',shuca:'shuca-berry',
 coba:'coba-berry',payapa:'payapa-berry',tanga:'tanga-berry',charti:'charti-berry',kasib:'kasib-berry',haban:'haban-berry',colbur:'colbur-berry',babiri:'babiri-berry',roseli:'roseli-berry'};
let itemBytes=0;
for(const[k,f]of Object.entries(ITEM_FILES)){const src=path.join(root,'sprites/items',f+'.png');if(!fs.existsSync(src))throw Error('No picture for '+k);
  fs.copyFileSync(src,path.join(itemDir,k+'.png'));itemBytes+=fs.statSync(src).size}
// Bag items (Rules page and the in-battle bag) live in art/items/bag/ so their names never clash with held items.
const BAG_FILES={potion:'potion',superpotion:'super-potion',hyperpotion:'hyper-potion',maxpotion:'max-potion',fullrestore:'full-restore',fullheal:'full-heal',revive:'revive',maxrevive:'max-revive',
 xattack:'x-attack',xdefense:'x-defense',xspatk:'x-sp-atk',xspdef:'x-sp-def',xspeed:'x-speed',oranberry:'oran-berry',sitrusberry:'sitrus-berry',lumberry:'lum-berry',cheri:'cheri-berry',
 chestoberry:'chesto-berry',pecha:'pecha-berry',rawst:'rawst-berry',aspear:'aspear-berry',persim:'persim-berry'};
fs.mkdirSync(path.join(itemDir,'bag'),{recursive:true});
for(const[k,f]of Object.entries(BAG_FILES)){const src=path.join(root,'sprites/items',f+'.png');if(!fs.existsSync(src))throw Error('No picture for '+k);
  fs.copyFileSync(src,path.join(itemDir,'bag',k+'.png'));itemBytes+=fs.statSync(src).size}

// ---------- write ----------
// g: category, f: description, h: height (m) of each variety, from / next / how: evolutions, by species (National Dex number).
const heights={};for(const r of rows)if(r.height_m)heights[r.pokemon_id]=+r.height_m;
const data={g:genus,f:flavor,h:heights,from,next,how,names,shiny};
fs.writeFileSync(path.join(out,'pokedex.js'),'const DEX_EXTRA = '+JSON.stringify(data).replace(/</g,'\\u003c')+';\n');
console.log({species:defaults.length,genus:Object.keys(genus).length,entries:Object.keys(flavor).length,shiny:Object.keys(shiny).length,shinyKB:Math.round(shinyBytes/1024),items:Object.keys(ITEM_FILES).length,itemKB:Math.round(itemBytes/1024),pokedexKB:Math.round(fs.statSync(path.join(out,'pokedex.js')).size/1024)});
