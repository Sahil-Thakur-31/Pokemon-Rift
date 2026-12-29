// Pokémon Rift: start-up. Runs last.
// Loaded as a classic script; the files share one global scope, in the order index.html lists them.
$('#modal').onclick=e=>{if(e.target===$('#modal'))closeModal()};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#modal')?.classList.contains('on'))closeModal()});
// An iPhone zooms the page in when a small text box is tapped, and stays zoomed in. This stops that.
if(/iPhone|iPad|iPod/.test(navigator.userAgent||'')||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1){const m=$('meta[name=viewport]');if(m)m.content+=',maximum-scale=1'}
textApply();bdgCheck(true);
startNet();
// lead in online: S.phase lead uses act -1, legalSwitches excludes act; fine since act=-1
// A battle against the computer that was cut short by closing the app is live again (a Wi-Fi battle goes first).
if(savedBattle())soloHold();else soloResume();
render();
// The boot screen (name, version, credit). The scripts block the first paint, so the overlay has not been
// drawn yet at this point; fading it synchronously now would hide it before the WebView ever shows it.
// Defer the fade (a setTimeout yields a paint) and keep it up long enough to read on a real device.
{const bt=$('#boot');if(bt){const shown=Date.now()-(window.__bootAt||Date.now());
 setTimeout(()=>{bt.classList.add('out');setTimeout(()=>bt.remove(),400)},Math.max(600,1100-shown))}}
// Phones: the keyboard makes the page shorter, and the tab bar would sit on top of it, over the box being typed in. While the keyboard is
// open the bar steps aside and the box is kept in sight. (Back closes the keyboard but leaves the box focused, so the height decides.)
{const vv=window.visualViewport;let full=0,wide=0;const kbd=()=>{const h=vv?vv.height*vv.scale:innerHeight;if(innerWidth!==wide){wide=innerWidth;full=0}full=Math.max(full,h);
 const e=document.activeElement,typing=!!e?.matches?.('input:not([type=checkbox]):not([type=range]):not([type=file]),textarea'),on=typing&&h<full-150,was=document.body.classList.contains('kbd');document.body.classList.toggle('kbd',on);if(on&&!was)requestAnimationFrame(()=>e.scrollIntoView({block:'center'}))};
 if(vv){kbd();vv.addEventListener('resize',kbd);document.addEventListener('focusin',kbd);document.addEventListener('focusout',()=>setTimeout(kbd,50))}}
// An online battle that was cut short by closing the app can be picked up again.
offerRejoin();
if(guideDue())setTimeout(()=>{if(!$('#modal').classList.contains('on')&&view==='home')guideOpen()},1300);
setInterval(()=>{if(B?.online&&B.live&&NET.game?.rec)keepBattle(NET.game);else soloBeat()},4000);
// The clock for an opponent who left or doesn't choose.
setInterval(turnTick,1000);
addEventListener('storage',e=>{if(e.key==='ca6_online')battleMoved();else if(e.key==='ca6_soloBy')soloMoved()});
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)&&window.self===window.top&&!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()))navigator.serviceWorker.register('sw.js').catch(()=>{});
// Home keeps its clock-based lines fresh (the daily puzzle's countdown, "x min ago", cups nearby): on returning to the app and once a minute.
{const homeTick=()=>{if(!document.hidden&&view==='home'&&!$('#modal')?.classList.contains('on')&&!CSEL.el&&!document.activeElement?.matches?.('input,textarea'))render()};
 document.addEventListener('visibilitychange',homeTick);setInterval(homeTick,60e3)}
