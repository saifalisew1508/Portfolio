
/* Vanilla DOM adapter for the locally vendored Bilal Abdullah Gürşen engine (MIT).
 * Each glass is drawn into a canvas INSIDE its host, never into viewport overlay geometry.
 * Existing aurora stays independent; completed frames are sampled continuously. */
import { getGlassEngine, stepSpring, SPRINGS } from './vendor/bilal/build/engine.js';
const selector='.glass-card:not(dialog),.learn-entry,.resume-panel,.info-card,.project-card,.contact-card,.about-detail-strip > div,.nav-card,.currency-card,.unit-convert-card,.game-panel,.tool-panel,.music-player,.music-track,.header-cta,.socials a,.round-link,.global-nav-lens,.global-more-menu a,.global-theme-options button,.game-tab,.arcade-btn,.learn-tabs button,.learn-more,.calc-keys button:not(.equal),.profile-action';
const chrome='.site-header,.global-glass-nav,.global-more-menu,.virtual-keypad,.unit-picker-sheet';
export function initLocalGlass(){
 const engine=getGlassEngine();if(!engine)return;
 const views=new Map();let refreshFrame=0,lastPaint=0,liveFrame=0;
 const backdrop=document.querySelector('.site-backdrop');
 let sourceAvailable=true;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const observer=new IntersectionObserver(entries=>{for(const entry of entries){const v=views.get(entry.target);if(!v)continue;v.visible=entry.isIntersecting;if(v.visible){v.dirty=true;v.repaint=true;}else{v.host.removeAttribute('data-local-glass-ready');v.canvas.width=v.canvas.height=1;}}engine.wake();},{rootMargin:'80px'});
 const resize=new ResizeObserver(entries=>{for(const entry of entries){const v=views.get(entry.target);if(v){v.dirty=true;v.repaint=true;}}engine.wake();});
 function attach(host){
  if(views.has(host)||host.matches(chrome)||host.closest('dialog')||!host.isConnected)return;
  if(getComputedStyle(host).position==='static')host.style.position='relative';
  const canvas=document.createElement('canvas');canvas.className='local-glass-canvas';canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');if(!ctx)return;
  host.dataset.glassHost='';host.dataset.localGlass='';host.prepend(canvas);
  const spring={x:1,v:0};let pressed=false,pointer=-1,w=0,h=0,radius=0;
  const v={host,canvas,ctx,visible:false,dirty:true,button:host.matches('button,a,.global-nav-lens'),pull:false,
   step(dt,still){const target=pressed&&!still?1.025:1;const moving=stepSpring(spring,target,SPRINGS.press,dt);host.style.setProperty('--local-press',String(spring.x));return moving;},
   lens(refresh){
    if(refresh||!w){w=host.offsetWidth;h=host.offsetHeight;radius=Math.min(w/2,h/2,parseFloat(getComputedStyle(host).borderTopLeftRadius)||0);}
    if(w<4||h<4||w*h>1300000){host.removeAttribute('data-local-glass-ready');return null;}
    const edge=Math.min(48,Math.min(w,h)*.43);
    host.style.setProperty('--local-rim-width',edge+'px');
    host.style.setProperty('--local-rim-solid',Math.round(edge*.82)+'px');
    const b=host.getBoundingClientRect(),day=document.body.dataset.theme==='day',base=day?[.88,.93,1]:[.09,.15,.24];
    return {left:0,top:0,width:w,height:h,unit:Math.max(.25,Math.min(1,h/120)),cx:w/2,cy:h/2,hx:w/2,hy:h/2,radius,bodyX:0,bevel:Math.min(48,h*.43)/Math.max(.25,Math.min(1,h/120)),shadow:0,shadowSoftness:1,shadowOffset:1,strength:1,color:base,surface:base,edgeClear:0,border:day?[.64,.73,.86]:[.9,.95,1],borderAlpha:.44,borderWidth:1.15,cursorLight:false,screenX:b.left+b.width/2,screenY:b.top+b.height/2,
     refraction:{paint(back){
       back.fillStyle=day?'#e2ecfa':'#111e35';back.fillRect(0,0,w,h);
       const bg=backdrop?.auroraSample;if(!bg||!bg.width||!bg.height)return;
       const bb=backdrop.getBoundingClientRect();if(!bb.width||!bb.height)return;
       // Map the viewport texture into host coordinates; clip safely outside the viewport.
       back.drawImage(bg,(bb.left-b.left)*w/Math.max(1,b.width),(bb.top-b.top)*h/Math.max(1,b.height),bb.width*w/Math.max(1,b.width),bb.height*h/Math.max(1,b.height));
      },refract:1,magnify:0,dispersion:.12,blurCenter:0,blurEdge:0,frost:0,bezel:{depth:edge,bend:Math.min(edge*2.5,Math.min(w,h)*.47),zoom:1,split:.18,shine:1}},
     tune:{mirror:0,rim:1.6,rimWidth:1.4,reflection:1.45,inner:1.35,fresnel:1.4,caustic:1.1}};
   },
   drawn(){if(sourceAvailable&&backdrop?.auroraSample)host.setAttribute('data-local-glass-ready','');},
   lost(){host.removeAttribute('data-local-glass-ready');},
  };
  const down=e=>{if(!e.isPrimary||e.button!==0||reduced.matches||e.target.closest('input,textarea,select,canvas,[contenteditable]'))return;if(e.target.closest('[data-local-glass]')!==host)return;pressed=true;pointer=e.pointerId;engine.wake();};
  const up=e=>{if(pointer!==e.pointerId)return;pointer=-1;pressed=false;engine.wake();};
  host.addEventListener('pointerdown',down,{passive:true});window.addEventListener('pointerup',up,{passive:true});window.addEventListener('pointercancel',up,{passive:true});
  v.cleanup=()=>{host.removeEventListener('pointerdown',down);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);observer.unobserve(host);resize.unobserve(host);engine.remove(v);canvas.remove();host.removeAttribute('data-local-glass-ready');host.removeAttribute('data-local-glass');host.removeAttribute('data-glass-host');host.style.removeProperty('--local-press');};
  views.set(host,v);engine.add(v);observer.observe(host);resize.observe(host);
 }
 function refresh(){refreshFrame=0;for(const [host,v] of views)if(!host.isConnected){v.cleanup();views.delete(host);}document.querySelectorAll(selector).forEach(attach);}
 function invalidate(){for(const v of views.values())if(v.visible){v.repaint=true;v.dirty=true;}engine.wake();}
 function live(now){
  liveFrame=0;
  if(document.hidden)return;
  if(now-lastPaint>=32 && sourceAvailable && backdrop?.auroraSample){
   lastPaint=now;
   for(const v of views.values())if(v.visible)v.repaint=true;
   engine.wake();
  }
  if(!reduced.matches)liveFrame=requestAnimationFrame(live);
 }
 function resume(){if(liveFrame)cancelAnimationFrame(liveFrame);liveFrame=0;if(!document.hidden){invalidate();if(!reduced.matches)liveFrame=requestAnimationFrame(live);}}
 function settle(){if(!sourceAvailable)return;for(const v of views.values())if(v.visible)v.repaint=true;engine.wake();}
 refresh();new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.matches?.('.local-glass-canvas')))&&!refreshFrame)refreshFrame=requestAnimationFrame(refresh);}).observe(document.body,{childList:true,subtree:true});
 window.addEventListener('scroll',settle,{capture:true,passive:true});window.addEventListener('resize',settle,{passive:true});window.visualViewport?.addEventListener('resize',settle,{passive:true});
 new MutationObserver(invalidate).observe(document.body,{attributes:true,attributeFilter:['data-theme']});
 document.addEventListener('visibilitychange',resume);
 reduced.addEventListener('change',resume);
 document.addEventListener('aurora-unavailable',()=>{sourceAvailable=false;for(const v of views.values())v.host.removeAttribute('data-local-glass-ready');});
 resume();
}
