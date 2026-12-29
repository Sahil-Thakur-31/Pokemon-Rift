// Pokémon Rift: the battle guide (More and Settings). Short explanations with this game's own numbers. Keep them in step with engine.js and moves.js.
// A row is [name, text, colour of a type, or -1]. open: the sections left open. q: the search.
const BOOK={open:new Set(['turn']),q:''};
const BOOK_L=[
 ['turn','swords','How a turn works',[
  ['Who goes first','Switching and items come first. Then moves with priority, such as Quick Attack. After that the faster Pokémon moves first; equal Speeds are a coin flip.'],
  ['Trick Room and Slow Rift','The slower Pokémon goes first. Priority moves still go before the rest. Both at once cancel out.'],
  ['End of the turn','Weather, poison, burns and Leftovers take effect after everyone has moved.'],
  ['Critical hits','About 1 in 24 attacks hits 1.5× as hard and ignores the target’s defence boosts and your attack drops.'],
  ['Same-type bonus','A Pokémon’s attacks of its own type do 1.5× damage.'],
  ['Damage range','The same attack does 85–100% of its full damage, at random. You can switch this off in the rules.']]],
 ['cond','warn','Conditions',[
  ['Burn','Loses 1/16 of its HP each turn, and its physical attacks do half damage. Fire types can’t be burned.',1],
  ['Paralysis','Speed is halved, and 1 turn in 4 it can’t move. Electric types can’t be paralyzed.',3],
  ['Poison','Loses 1/8 of its HP each turn. Poison and Steel types are safe.',7],
  ['Bad poison','Loses 1/16, then 2/16, then 3/16… Switching out starts the count again.',7],
  ['Sleep','Can’t move for 1 to 3 turns. Electric Terrain keeps grounded Pokémon awake.',10],
  ['Freeze','Can’t move. It has a 1 in 5 chance to thaw each turn, and Fire attacks thaw it. Ice types can’t be frozen.',5],
  ['Confusion','For a few turns, 1 time in 3 it hits itself instead of moving. It ends when the Pokémon switches out.',10],
  ['One at a time','A Pokémon has only one of burn, paralysis, poison, sleep or freeze. Confusion can come on top.']]],
 ['wx','sparkle','Weather',[
  ['Harsh sunlight','Fire attacks 1.5×, Water attacks ½×. Nothing can be frozen, and Solar Beam needs no charging.',1],
  ['Rain','Water attacks 1.5×, Fire attacks ½×. Thunder and Hurricane never miss.',2],
  ['Sandstorm','Rock types get 1.5× Sp. Def. Everyone except Rock, Ground and Steel types loses 1/16 HP each turn.',12],
  ['Snow','Ice types get 1.5× Defense. Blizzard never misses.',5],
  ['How long it lasts','Weather from a move or ability lasts 5 turns, or 8 with the right rock. An arena’s own weather stays until the arena changes.']]],
 ['tr','grid','Terrain',[
  ['Electric Terrain','Electric attacks 1.3×. No one on the ground can fall asleep.',3],
  ['Grassy Terrain','Grass attacks 1.3×. Everyone on the ground heals 1/16 HP each turn. Earthquake does half damage.',4],
  ['Misty Terrain','No new conditions for anyone on the ground. Dragon attacks do half damage to them.',17],
  ['Psychic Terrain','Psychic attacks 1.3×. Priority moves can’t hit a foe on the ground.',10],
  ['Who is on the ground','Everyone except Flying types, Pokémon with Levitate and holders of an Air Balloon.']]],
 ['hz','flag','Traps and shields',[
  ['Stealth Rock','Hurts everyone who switches in: 1/8 of their HP, more or less by how weak they are to Rock.',12],
  ['Spikes','Hurts grounded Pokémon who switch in: 1/8, 1/6 or 1/4 of their HP for 1, 2 or 3 layers.',8],
  ['Toxic Spikes','Poisons grounded Pokémon who switch in. Two layers poison badly. A grounded Poison type clears them.',7],
  ['Sticky Web','Lowers the Speed of grounded Pokémon who switch in.',11],
  ['Clearing traps','Rapid Spin and Defog remove them. Heavy-Duty Boots let their holder ignore them.'],
  ['Reflect and Light Screen','For 5 turns your side takes half damage: Reflect from physical attacks, Light Screen from special ones. In doubles it is about a third less.'],
  ['Tailwind','Doubles your side’s Speed for 4 turns, counting the one it is used in.',9]]],
 ['st','up','Stats and training',[
  ['Stat changes','+1 is 1.5×, +2 is 2× and +6 is 4×. −1 is ⅔ and −2 is half. They go away when the Pokémon switches out.'],
  ['Physical or special','Physical attacks use Attack against Defense. Special attacks use Sp. Atk against Sp. Def. Match your moves to the higher stat.'],
  ['EVs','Training points: up to 510 for a Pokémon and 252 for one stat. At level 100, 4 EVs add 1 point, so 252 add 63 before nature.'],
  ['IVs','A hidden bonus of 0 to 31 for each stat. More is nearly always better. Trick Room teams may want 0 in Speed.'],
  ['Nature','Raises one stat by 10% and lowers another by 10%. Lower the attacking stat you don’t use.'],
  ['Where to start','On the Team page, open Stats and pick a Quick training. Fast attackers want Speed and one attacking stat; the others want HP and a defence.']]],
 ['ar','spiral','Arenas and rifts',[
  ['Arenas','The battlefield changes every few turns and brings its own weather or terrain. Rules lets you choose which arenas appear and how often.'],
  ...Object.values(RIFTS).map(([n,t])=>[n,t]),
  ['When rifts open','Only with Rift Surges on in the rules. They last 2 turns.']]],
 ['tip','trophy','Playing better',[
  ['Switch more','A Pokémon that resists the attack coming at you is often worth more than one more hit from a bad position.'],
  ['Know what is faster','If you go first and knock it out, you take nothing. Check close calls in the Speed list.'],
  ['Count the hits','Two hits to win and three to lose is a good trade. The Damage calculator shows both ways at once.'],
  ['Don’t stack a weakness','Three Pokémon weak to the same type can all lose to one attacker. Team coverage points it out.'],
  ['Keep your answer healthy','If only one Pokémon can stop their best attacker, don’t spend it early.'],
  ['Watch it back','After a battle, read “How to do better next time”, or open the replay and take over from the turn where it went wrong.']]]];
const BOOK_GO=[['calc','calc','Damage calculator'],['speed','speed','Speed list'],['team','shield','Team coverage'],['types','grid','Type dictionary']];
function bookList(){const q=BOOK.q.trim().toLowerCase(),hit=r=>!q||(r[0]+' '+r[1]).toLowerCase().includes(q);
 return BOOK_L.map(([k,ic,n,rows])=>{const l=q&&!n.toLowerCase().includes(q)?rows.filter(hit):rows;if(!l.length)return'';const on=!!q||BOOK.open.has(k);
  return `<section class="card bkSec${on?' on':''}"><h3><button type="button" data-bk="${k}" aria-expanded="${on}">${icon(ic)}<span>${n}</span><small>${l.length}</small></button></h3>${on?`<dl>${l.map(([a,t,c])=>`<div${c>=0?` style="--type:${TC[c]}" class="t"`:''}><dt>${a}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>`:''}</section>`}).join('')||'<p class="tgNone">Nothing found. Try another word.</p>'}
function bookV(){return `<div class="tgPage bkPage" id="bkPage"><div class="tgHead"><div>${moreBack()}<h2>Battle guide</h2></div></div>
 <input type="search" id="bkQ" placeholder="Search, such as burn or Tailwind" aria-label="Search the guide" autocomplete="off" value="${esc(BOOK.q)}">
 <div class="bkList" id="bkList">${bookList()}</div><div class="bkGo">${BOOK_GO.map(([k,ic,n])=>`<button type="button" data-bkgo="${k}">${icon(ic)}<span>${n}</span></button>`).join('')}</div></div>`}
function bindBook(){const p=$('#bkPage');if(!p)return;const q=$('#bkQ');q.oninput=()=>{BOOK.q=q.value;$('#bkList').innerHTML=bookList()};
 p.onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.bkgo){moreOpen(d.bkgo);return}
  if(d.bk&&!BOOK.q.trim()){if(!BOOK.open.delete(d.bk))BOOK.open.add(d.bk);$('#bkList').innerHTML=bookList();$(`[data-bk="${d.bk}"]`)?.focus({preventScroll:true})}}}
