// Original local particle renderer. No CDN, images or third-party runtime.
export function createParticleScene(){
 const cv=document.createElement('canvas'),c=cv.getContext('2d',{alpha:false});
 const pointer={x:0,y:0,active:false};let burst=null;
 const rand=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
 const TAU=Math.PI*2;
 function point(e){pointer.x=e.clientX;pointer.y=e.clientY;pointer.active=true;}
 document.addEventListener('pointermove',point,{passive:true});
 document.addEventListener('pointerdown',e=>{point(e);burst={x:e.clientX,y:e.clientY,at:performance.now()};},{passive:true});
 document.addEventListener('pointerout',e=>{if(!e.relatedTarget)pointer.active=false},{passive:true});
 document.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')pointer.active=false},{passive:true});
 document.addEventListener('pointercancel',()=>pointer.active=false,{passive:true});
 window.addEventListener('blur',()=>{pointer.active=false;burst=null});
 function draw(id,w,h,cw,ch,t,day,reduced){
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
  c.setTransform(w/cw,0,0,h/ch,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
  const W=cw,H=ch,S=Math.min(W,H),mobile=W<768, T=reduced?0:t;
  const g=c.createLinearGradient(0,0,W,H);g.addColorStop(0,day?'#edf6fc':'#081323');g.addColorStop(.55,day?'#e2edf8':'#111f3a');g.addColorStop(1,day?'#d9e5f3':'#191735');c.fillStyle=g;c.fillRect(0,0,W,H);
  const colors=day?['#316d9d','#7563a8','#16868d']:['#67baff','#b096ff','#55e4df'];
  function dot(x,y,r,col,a){c.globalAlpha=Math.max(0,Math.min(1,a));c.fillStyle=col;c.beginPath();c.arc(x,y,Math.max(.15,r),0,TAU);c.fill();}
  function line(x,y,X,Y,col,a,width=.7){c.globalAlpha=Math.max(0,Math.min(1,a));c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();}
  function warp(x,y){if(!reduced&&pointer.active){const dx=x-pointer.x,dy=y-pointer.y,d=Math.hypot(dx,dy);if(d<130&&d>1){const q=(1-d/130)*32; x+=dx/d*q;y+=dy/d*q;}}return [x,y];}
  function node(x,y,r,col,a){const p=warp(x,y);dot(p[0],p[1],r,col,a);return p;}
  const n=mobile?70:125;
  if(id===8||id===11){
    const pts=[];for(let i=0;i<n;i++){const x=(rand(i*4)*W+Math.sin(T*.65+i)*20+W)%W,y=(rand(i*4+1)*H+Math.cos(T*.55+i*.7)*24+H)%H;pts.push(node(x,y,1.3+rand(i+99)*1.5,colors[i%3],.62));}
    const reach=mobile?85:125;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const d=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);if(d<reach)line(...pts[i],...pts[j],colors[i%3],(1-d/reach)*.32);}
    if(id===11){for(let i=0;i<Math.min(pts.length,36);i+=3){const [x,y]=pts[i],r=12+rand(i)*9;for(let k=0;k<6;k++)line(x+Math.cos(k*TAU/6)*r,y+Math.sin(k*TAU/6)*r,x+Math.cos((k+1)*TAU/6)*r,y+Math.sin((k+1)*TAU/6)*r,colors[2],.42);}}
  }else if(id===9){
    for(let j=0;j<(mobile?13:20);j++)for(let i=0;i<(mobile?38:64);i++){const x=i*W/(mobile?37:63),z=j/19,y=H*(.34+z*.49)+Math.sin(x/W*TAU*1.4+T*1.4+j*.24)*S*.10;node(x,y,1+z*1.5,colors[j%3],.35+z*.4);}
  }else if(id===10){
    for(let i=0;i<65;i++){const y=H*(i/64),a=i*.26+T*.9;const center=W*.67+Math.sin(i*.08)*S*.12;const x=center+Math.cos(a)*S*.16,X=center-Math.cos(a)*S*.16;line(x,y,X,y,colors[2],.30,1);node(x,y,2+Math.sin(a)*1.1,colors[0],.85);node(X,y,2-Math.sin(a)*1.1,colors[1],.85);}
  }else if(id===12){
    for(let i=0;i<(mobile?360:720);i++){const r=Math.sqrt(rand(i*3))*S*.54,a=rand(i*3+1)*TAU+(i%3)*TAU/3+r/S*8+T*.16;node(W*.56+Math.cos(a)*r,H*.52+Math.sin(a)*r*.67, .5+rand(i*3+2)*1.5,colors[i%3],.35+rand(i+7)*.5);}
    for(let i=0;i<55;i++)dot(rand(i+500)*W,rand(i+900)*H, .7,colors[0],.48+.3*Math.sin(T*2+i));
  }else if(id===13){
    for(let i=0;i<(mobile?18:30);i++){const r=9+rand(i+40)*S*.08,x=rand(i*3)*W+Math.sin(T*.65+i)*18,y=((rand(i*3+1)*H-T*(10+rand(i)*18))%(H+2*r)+H+2*r)%(H+2*r)-r;const p=warp(x,y);const b=c.createRadialGradient(p[0]-r*.3,p[1]-r*.35,r*.04,p[0],p[1],r);b.addColorStop(0,day?'rgba(255,255,255,.65)':'rgba(150,210,255,.30)');b.addColorStop(.75,'rgba(100,170,230,.04)');b.addColorStop(1,day?'rgba(60,110,160,.55)':'rgba(135,210,255,.75)');c.globalAlpha=.8;c.fillStyle=b;c.beginPath();c.arc(...p,r,0,TAU);c.fill();}
  }else if(id===14){
    for(let j=0;j<17;j++){let prev=null;for(let i=0;i<65;i++){const a=i/64*TAU, r=S*(.11+j*.018),x=W*.5+Math.cos(a)*r*(1+.25*Math.sin(a*2+T*.6)),y=H*.5+Math.sin(a)*r*.67;const p=warp(x,y);if(prev)line(...prev,...p,colors[j%3],.23);prev=p;if((i+j*3+Math.floor(T*15))%14===0)dot(...p,1.8,colors[j%3],.85);}}
  }else if(id===15){
    for(let i=0;i<(mobile?28:48);i++){const x=rand(i*4)*W+Math.sin(T*.8+i)*19,y=rand(i*4+1)*H+Math.cos(T*.7+i)*18,r=5+rand(i*4+2)*23,k=3+i%4,a=T*.28+i;const p=warp(x,y);c.beginPath();for(let j=0;j<=k;j++){const q=j*TAU/k+a;const X=p[0]+Math.cos(q)*r,Y=p[1]+Math.sin(q)*r;j?c.lineTo(X,Y):c.moveTo(X,Y);}c.globalAlpha=.11;c.fillStyle=colors[i%3];c.fill();c.globalAlpha=.5;c.strokeStyle=colors[i%3];c.lineWidth=.8;c.stroke();}
  }else if(id===16){
    for(let i=0;i<n;i++){const x=rand(i*4)*W+Math.sin(T*.75+i)*35,y=rand(i*4+1)*H+Math.cos(T*.63+i)*25,a=.18+.72*Math.pow(.5+.5*Math.sin(T*1.5+i*2),2),p=warp(x,y);dot(...p,5,colors[i%3],a*.09);dot(...p,1.6,colors[i%3],a);}
  }else if(id===17){
    const R=S*.31,angle=T*.45;for(let i=0;i<(mobile?280:580);i++){const z=1-2*(i+.5)/(mobile?280:580),a=i*2.399963+angle,q=Math.sqrt(1-z*z),x=q*Math.cos(a),v=q*Math.sin(a),yy=z*.88-v*.32,depth=v*.88+z*.32;node(W*.55+x*R,H*.5+yy*R,.65+(depth+1)*.8,colors[i%3],.3+(depth+1)*.30);}
    for(let j=0;j<3;j++){let prev=null;for(let i=0;i<=100;i++){const a=i/100*TAU,x=Math.cos(a)*R*1.27,y=Math.sin(a)*R*.32,rot=j*.8+angle*.3,p=[W*.55+x*Math.cos(rot)-y*Math.sin(rot),H*.5+x*Math.sin(rot)+y*Math.cos(rot)];if(prev)line(...prev,...p,colors[j],.4);prev=p;}}
  }
  if(!reduced&&burst){const age=(performance.now()-burst.at)/1000;if(age<.8){c.globalAlpha=(1-age/.8)*.6;c.strokeStyle=colors[0];c.lineWidth=1.2;c.beginPath();c.arc(burst.x,burst.y,8+age*145,0,TAU);c.stroke();}else burst=null;}
  c.globalAlpha=1;return cv;
 }
 return {draw};
}
