'use strict';
// npm test: every test, side by side. Give names to run only some (npm test tower online).
const {spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const only=process.argv.slice(2),jobs=[];
for(const f of fs.readdirSync(__dirname).filter(f=>/^test-.*\.js$/.test(f)&&f!=='test-all.js')){const n=f.slice(5,-3);if(only.length&&!only.includes(n))continue;
 if(n==='online')for(const p of [['1'],['2'],['3'],['mid1'],['mid2'],['third','local'],['loss','claim'],['near','away'],['twin'],['settle'],['cup'],['hostile'],['iphone'],['iphone2']])jobs.push([n+' '+p.join('+'),f,p]);else jobs.push([n,f,[]])}
const max=Math.max(2,Math.min(20,os.cpus().length-1)),t0=Date.now();let bad=0,going=0;
const next=()=>{while(going<max&&jobs.length){const[n,f,a]=jobs.shift(),t=Date.now();let out='';going++;
 const c=spawn(process.execPath,[path.join(__dirname,f),...a],{cwd:path.join(__dirname,'..')});c.stdout.on('data',d=>out+=d);c.stderr.on('data',d=>out+=d);
 const kill=setTimeout(()=>{out+='\nStopped: still running after 100 seconds.';c.kill()},100000);
 c.on('close',code=>{clearTimeout(kill);going--;if(code!==0){bad++;console.log(`FAIL ${n} (${((Date.now()-t)/1000).toFixed(1)} s)\n${out}`)}else console.log(`ok   ${n} (${((Date.now()-t)/1000).toFixed(1)} s)`);next()})}
 if(!going&&!jobs.length){console.log(bad?`${bad} failed`:'All tests passed',`in ${((Date.now()-t0)/1000).toFixed(1)} s`);process.exitCode=bad?1:0}};
next();
