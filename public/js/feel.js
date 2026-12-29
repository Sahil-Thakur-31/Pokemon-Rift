// Pokémon Rift: feel. A hit sound for each type, made on the spot with the Web Audio API (no sound files),
// and a buzz on critical hits and knockouts. Sound is off unless switched on (Rules → Battle, or the battle menu); the buzz is on.
const FEEL={sound:ls.get('feelSound2',false)===true,buzz:ls.get('feelBuzz',true)!==false,vol:clamp(+ls.get('feelVol',80)||0,0,100),ac:null,noise:null};
function feelSet(k,v){FEEL[k]=!!v;ls.set(k==='sound'?'feelSound2':'feelBuzz',!!v);if(k==='sound'&&v)feelHit(0,false,1,true)}
function feelVol(v){FEEL.vol=clamp(Math.round(v),0,100);ls.set('feelVol',FEEL.vol)}
const feelLoud=()=>(FEEL.vol/80)**1.6;
function feelCtx(){return FEEL.sound&&FEEL.vol>0?feelAudio():null}
function feelAudio(){try{if(!FEEL.ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;FEEL.ac=new A()}
 if(FEEL.ac.state!=='running')FEEL.ac.resume()?.catch?.(()=>{});return FEEL.ac}catch{return null}}
// Browsers start sound only after a tap: wake the audio on the first one.
if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('pointerdown',()=>{if(FEEL.sound&&!FEEL.ac)feelCtx()},{once:true,capture:true});
function feelNoise(ac){if(FEEL.noise)return FEEL.noise;const n=ac.sampleRate,b=ac.createBuffer(1,n,n),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return FEEL.noise=b}
// One voice: an oscillator (or noise) through an optional filter and a quick envelope.
function fv(ac,out,o){const t=ac.currentTime+(o.at||0),g=ac.createGain(),dur=o.d||.2;let src;
 if(o.noise){src=ac.createBufferSource();src.buffer=feelNoise(ac);src.loop=true}else{src=ac.createOscillator();src.type=o.w||'sine';src.frequency.setValueAtTime(o.f,t);if(o.f2)src.frequency.exponentialRampToValueAtTime(Math.max(20,o.f2),t+dur)}
 let node=src;if(o.lfo){const l=ac.createOscillator(),lg=ac.createGain();l.frequency.value=o.lfo;lg.gain.value=o.lfoA||o.f*.08;l.connect(lg).connect(src.frequency||lg);l.start(t);l.stop(t+dur+.05)}
 if(o.flt){const f=ac.createBiquadFilter();f.type=o.flt;f.frequency.setValueAtTime(o.ff||1000,t);if(o.ff2)f.frequency.exponentialRampToValueAtTime(o.ff2,t+dur);f.Q.value=o.q||1;node.connect(f);node=f}
 const v=(o.v||.3);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+(o.atk||.006));g.gain.exponentialRampToValueAtTime(.0001,t+dur);node.connect(g).connect(out);src.start(t);src.stop(t+dur+.05)}
// Each type's sound: a few voices.
const FEEL_TYPE=[
 /*Normal*/[{f:170,f2:60,d:.16,v:.5},{noise:1,flt:'lowpass',ff:1600,d:.07,v:.25}],
 /*Fire*/[{noise:1,flt:'bandpass',ff:500,ff2:2600,q:.8,d:.32,v:.45},{f:90,f2:50,d:.25,v:.3,w:'triangle'}],
 /*Water*/[{f:380,f2:950,d:.13,v:.3},{f:520,f2:1200,d:.1,v:.2,at:.07},{noise:1,flt:'lowpass',ff:900,d:.22,v:.25}],
 /*Electric*/[{f:880,f2:1400,w:'square',d:.16,v:.16,lfo:60,lfoA:300},{noise:1,flt:'highpass',ff:3000,d:.1,v:.2}],
 /*Grass*/[{noise:1,flt:'highpass',ff:2400,ff2:5000,d:.2,v:.3},{f:620,f2:420,w:'triangle',d:.14,v:.2}],
 /*Ice*/[{f:1850,d:.3,v:.16},{f:2470,d:.26,v:.12,at:.04},{f:3100,d:.2,v:.08,at:.08},{noise:1,flt:'highpass',ff:6000,d:.12,v:.12}],
 /*Fighting*/[{f:130,f2:38,d:.2,v:.7},{noise:1,flt:'bandpass',ff:1800,d:.04,v:.4}],
 /*Poison*/[{f:200,f2:120,w:'triangle',d:.3,v:.35,lfo:18,lfoA:60},{f:340,f2:260,d:.12,v:.15,at:.12}],
 /*Ground*/[{noise:1,flt:'lowpass',ff:260,d:.4,v:.7},{f:62,f2:38,d:.35,v:.5}],
 /*Flying*/[{noise:1,flt:'bandpass',ff:2200,ff2:500,q:1.4,d:.3,v:.45}],
 /*Psychic*/[{f:560,f2:1250,d:.32,v:.22,lfo:9,lfoA:40},{f:840,f2:1700,d:.28,v:.1,at:.05}],
 /*Bug*/[{f:240,w:'sawtooth',d:.18,v:.12,lfo:45,lfoA:30,flt:'lowpass',ff:1800},{noise:1,flt:'bandpass',ff:3200,d:.06,v:.15}],
 /*Rock*/[{noise:1,flt:'lowpass',ff:900,ff2:300,d:.22,v:.6},{f:95,f2:45,d:.2,v:.45},{noise:1,flt:'lowpass',ff:700,d:.06,v:.35,at:.09}],
 /*Ghost*/[{f:320,f2:150,d:.42,v:.22,lfo:5,lfoA:25},{f:480,f2:230,d:.38,v:.1,lfo:6,lfoA:20,at:.05}],
 /*Dragon*/[{f:120,f2:70,w:'sawtooth',d:.36,v:.22,flt:'lowpass',ff:700,lfo:14,lfoA:10},{noise:1,flt:'lowpass',ff:500,d:.3,v:.3}],
 /*Dark*/[{f:150,f2:55,w:'square',d:.24,v:.16,flt:'lowpass',ff:500},{noise:1,flt:'lowpass',ff:400,d:.16,v:.3}],
 /*Steel*/[{f:520,d:.32,v:.2},{f:1370,d:.26,v:.14},{f:2290,d:.16,v:.08},{noise:1,flt:'highpass',ff:4000,d:.05,v:.25}],
 /*Fairy*/[{f:1046,d:.14,v:.14},{f:1318,d:.14,v:.12,at:.06},{f:1568,d:.2,v:.12,at:.12},{f:2093,d:.16,v:.06,at:.16}]];
// A hit: the move's type sound, louder for a strong hit, with a crack on top for a critical hit.
function feelHit(t,crit,e=1,force){const ac=feelCtx();if(!ac||!force&&(document.hidden||B?.skip))return;try{const out=ac.createGain();out.gain.value=(e>=2?1:e<1?.6:.85)*(crit?1.15:1)*feelLoud();out.connect(ac.destination);
 for(const o of FEEL_TYPE[t>=0&&t<18?t:0])fv(ac,out,o);if(crit){fv(ac,out,{noise:1,flt:'highpass',ff:5000,d:.05,v:.5});fv(ac,out,{f:1600,f2:2400,d:.08,v:.12,at:.02})}}catch{}}
function feelKO(mine){if(B?.skip||document.hidden||B?.S?.cfg?.speed===.15)return;const ac=feelCtx();if(ac)try{const out=ac.createGain();out.gain.value=.7*feelLoud();out.connect(ac.destination);fv(ac,out,{f:mine?440:520,f2:mine?110:180,w:'triangle',d:.55,v:.3});fv(ac,out,{noise:1,flt:'lowpass',ff:600,ff2:120,d:.5,v:.3,at:.05})}catch{}
 feelBuzz(mine?[70,50,110]:[45,40,45])}
// An iPhone's page can't vibrate by itself; the app does it.
function feelBuzz(p){const N=typeof window!=='undefined'&&window.Capacitor?.Plugins?.Nearby;if(FEEL.buzz&&N?.buzz){N.buzz({pattern:[p].flat()}).catch(()=>{});return}if(FEEL.buzz&&navigator.userActivation?.hasBeenActive!==false)try{navigator.vibrate?.(p)}catch{}}
// Quiz answers and small taps.
function feelTap(ok){const ac=feelCtx();if(ac)try{const out=ac.createGain();out.gain.value=.5*feelLoud();out.connect(ac.destination);if(ok){fv(ac,out,{f:880,d:.1,v:.2});fv(ac,out,{f:1320,d:.14,v:.18,at:.08})}else fv(ac,out,{f:220,f2:150,w:'triangle',d:.22,v:.25})}catch{}
 if(!ok)feelBuzz(30)}
