// Zerowing-derived optical shader (MIT; see licenses/zerowing-liquid-glass-MIT.txt).
// One shared GPU context, host-local output canvases, live full-viewport source.
const selector='.glass-card:not(dialog),.learn-entry,.resume-panel,.info-card,.project-card,.contact-card,.about-detail-strip > div,.nav-card,.currency-card,.unit-convert-card,.game-panel,.tool-panel,.music-player,.music-track,.header-cta,.socials a,.round-link,.global-nav-lens,.global-more-menu a,.global-theme-options button,.game-tab,.arcade-btn,.learn-tabs button,.learn-more,.calc-keys button:not(.equal),.profile-action';
const chrome='.site-header,.global-glass-nav,.global-more-menu,.virtual-keypad,.unit-picker-sheet';
const fragment="\n  precision highp float;\n  uniform sampler2D scene;\n  uniform vec2 pixels;\n  uniform vec2 viewport;\n  uniform vec4 pane;\n  uniform vec2 radius;\n  uniform vec2 origin;\n  uniform vec2 localSize;\n\n  vec3 sampleScene(vec2 point) {\n    vec2 uv = clamp(point / viewport, 0.0, 1.0);\n    return texture2D(scene, vec2(uv.x, 1.0 - uv.y)).rgb;\n  }\n\n  void main() {\n    vec2 pixel = origin + vec2(gl_FragCoord.x, pixels.y - gl_FragCoord.y) * localSize / pixels;\n    vec2 halfSize = pane.zw;\n    vec2 local = pixel - pane.xy;\n    float rounding = local.y < 0.0 ? radius.x : radius.y;\n    vec2 corner = abs(local) - halfSize + rounding;\n    vec2 outer = max(corner, 0.0);\n    float distance = length(outer) + min(max(corner.x, corner.y), 0.0) - rounding;\n    if (distance > 1.0) discard;\n\n    vec2 axis = corner.x > corner.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);\n    vec2 outward = (length(outer) > 0.001 ? normalize(outer) : axis) * sign(local + 0.0001);\n    float bevel = clamp(min(halfSize.x, halfSize.y) * 0.68, 5.0, 32.0);\n    float curve = 1.0 - smoothstep(0.0, bevel, -distance);\n    float slope = curve * 0.94;\n    vec3 normal = vec3(outward * slope, sqrt(1.0 - slope * slope));\n    vec3 view = vec3(0.0, 0.0, -1.0);\n    const float ior = 1.46;\n    // Light enters through the curved face and exits through the flat back.\n    vec3 inside = refract(view, normal, 1.0 / ior);\n    vec3 outgoing = refract(inside, vec3(0.0, 0.0, 1.0), ior);\n    vec2 bend = clamp(outgoing.xy / max(-outgoing.z, 0.25), -1.4, 1.4) * bevel * 3.35;\n    vec2 source = pixel + bend;\n\n    vec3 transmitted = sampleScene(source);\n    transmitted.r = sampleScene(source + bend * 0.035).r;\n    transmitted.b = sampleScene(source - bend * 0.035).b;\n\n    vec3 reflection = sampleScene(pixel + outward * bevel * 1.7);\n    float fresnel = curve * (0.04 + 0.96 * pow(1.0 - normal.z, 3.0));\n    vec3 glass = mix(transmitted, reflection, fresnel);\n    vec2 light = normalize(vec2(-0.56, -0.83));\n    float facing = dot(outward, light);\n    float rim = exp(-max(0.0, -distance) / 4.6);\n    float gleam = pow(max(facing, 0.0), 3.0);\n    glass += vec3(0.94, 0.96, 1.0) * (curve * gleam * 0.11 + rim * (0.05 + gleam * 0.21));\n    glass *= 1.0 - curve * max(-facing, 0.0) * 0.12;\n    float coverage = 1.0 - smoothstep(-0.9, 0.7, distance);\n    float edgeAlpha = curve > 0.0 ? smoothstep(0.0, 0.12, curve) : 0.0;\n    gl_FragColor = vec4(glass, coverage * edgeAlpha);\n  }\n";
export function initLocalGlass(){
 const backdrop=document.querySelector('.site-backdrop');if(!backdrop)return;
 const gpu=document.createElement('canvas'),gl=gpu.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false,depth:false,preserveDrawingBuffer:true});
 if(!gl)return;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){console.warn('Crystal shader',gl.getShaderInfoLog(s));return null;}return s;}
 const vs=shader(gl.VERTEX_SHADER,'attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}'),fs=shader(gl.FRAGMENT_SHADER,fragment);if(!vs||!fs)return;
 const p=gl.createProgram();gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return;
 gl.useProgram(p);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(p,'position');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const u=Object.fromEntries(['scene','pixels','viewport','pane','radius','origin','localSize'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.uniform1i(u.scene,0);
 const views=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');let raf=0,last=0,dirty=true,source=null,dead=false;
 const io=new IntersectionObserver(es=>{for(const e of es){const v=views.get(e.target);if(v){v.visible=e.isIntersecting;if(!v.visible){v.host.removeAttribute('data-local-glass-ready');v.canvas.width=v.canvas.height=1;}}}dirty=true;wake();},{rootMargin:'30px'});
 const ro=new ResizeObserver(()=>{dirty=true;wake();});
 function attach(host){if(views.has(host)||host.matches(chrome)||host.closest('dialog'))return;
 const c=document.createElement('canvas');c.className='local-glass-canvas';c.setAttribute('aria-hidden','true');const ctx=c.getContext('2d');if(!ctx)return;
 if(getComputedStyle(host).position==='static')host.style.position='relative';
 host.dataset.localGlass='';host.dataset.glassHost='';host.prepend(c);views.set(host,{host,canvas:c,ctx,visible:false});io.observe(host);ro.observe(host);}
 function refresh(){for(const [h,v] of views)if(!h.isConnected){io.unobserve(h);ro.unobserve(h);views.delete(h);}document.querySelectorAll(selector).forEach(attach);dirty=true;wake();}
 function draw(now){raf=0;if(dead||document.hidden)return;
 if(!dirty&&now-last<30){if(!reduced.matches)wake();return;}
 const bg=backdrop.auroraSample,bb=backdrop.getBoundingClientRect();if(!bg||!bg.width||!bb.width||!bb.height){for(const v of views.values())v.host.removeAttribute('data-local-glass-ready');if(!reduced.matches)wake();return;}
 gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bg);
 gl.uniform2f(u.viewport,bb.width,bb.height);
 for(const v of views.values()){if(!v.visible)continue;const h=v.host,b=h.getBoundingClientRect(),w=h.offsetWidth,ht=h.offsetHeight;if(w<4||ht<4||w*ht>1300000){h.removeAttribute('data-local-glass-ready');continue;}
 // Canvas dimensions remain local to its host; screen coordinates are used only for texture lookup.
 const ratio=Math.min(1.25,Math.sqrt(240000/(w*ht))),pw=Math.max(2,Math.round(w*ratio)),ph=Math.max(2,Math.round(ht*ratio));
 if(gpu.width!==pw)gpu.width=pw;if(gpu.height!==ph)gpu.height=ph;
 gl.viewport(0,0,pw,ph);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
 const style=getComputedStyle(h),lim=Math.min(b.width,b.height)/2,rad=x=>Math.min(lim,(parseFloat(x)||0)*(x.endsWith('%')?Math.min(b.width,b.height)/100:b.width/Math.max(1,w)));
 gl.uniform2f(u.pixels,pw,ph);gl.uniform2f(u.origin,b.left-bb.left,b.top-bb.top);gl.uniform2f(u.localSize,b.width,b.height);gl.uniform4f(u.pane,b.left-bb.left+b.width/2,b.top-bb.top+b.height/2,b.width/2,b.height/2);gl.uniform2f(u.radius,rad(style.borderTopLeftRadius),rad(style.borderBottomLeftRadius));
 gl.drawArrays(gl.TRIANGLES,0,3);
 if(v.canvas.width!==pw)v.canvas.width=pw;if(v.canvas.height!==ph)v.canvas.height=ph;v.ctx.clearRect(0,0,pw,ph);v.ctx.drawImage(gpu,0,0);h.setAttribute('data-local-glass-ready','');
 }last=now;dirty=false;if(!reduced.matches)wake();}
 function wake(){if(!raf&&!dead&&!document.hidden)raf=requestAnimationFrame(draw);}
 function invalidate(){dirty=true;wake();}
 refresh();new MutationObserver(es=>{if(es.some(e=>[...e.addedNodes,...e.removedNodes].some(n=>n.nodeType===1&&!n.matches?.('.local-glass-canvas'))))refresh();}).observe(document.body,{childList:true,subtree:true});
 window.addEventListener('scroll',invalidate,{passive:true,capture:true});window.addEventListener('resize',invalidate,{passive:true});window.visualViewport?.addEventListener('resize',invalidate,{passive:true});new MutationObserver(invalidate).observe(document.body,{attributes:true,attributeFilter:['data-theme']});document.addEventListener('visibilitychange',invalidate);reduced.addEventListener('change',invalidate);
 document.addEventListener('aurora-unavailable',()=>{for(const v of views.values())v.host.removeAttribute('data-local-glass-ready');});
 gpu.addEventListener('webglcontextlost',()=>{dead=true;for(const v of views.values())v.host.removeAttribute('data-local-glass-ready');});
 document.addEventListener('pointerdown',e=>{if(reduced.matches||!e.isPrimary||e.button!==0||!(e.target instanceof Element)||e.target.closest('input,textarea,select,canvas,[contenteditable]'))return;const h=e.target.closest('[data-local-glass]');if(h&&h.animate)h.animate([{scale:1},{scale:1.018},{scale:1}],{duration:380,easing:'cubic-bezier(.2,.8,.3,1)'});},{passive:true});
}
