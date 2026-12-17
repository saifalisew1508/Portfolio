import { initLocalGlass } from './local-glass.js';
import { createParticleScene } from './particle-scenes.js';

(() => {
  'use strict';

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const backdrop = document.querySelector('.site-backdrop');

  // Blue Waves: original procedural satin-like ribbons, shared with optical glass.
  const waves = `
    precision highp float;
    uniform vec2 resolution;
    uniform float time;
    uniform vec3 base;
    uniform vec3 colors[4];
    uniform float dim;
    uniform float contourStrength;
    uniform float design;
    uniform float daylight;
    uniform vec2 cssSize;
    // Reference composition: sweeping blue mesh ribbons, open navy center.
    // Coordinates are normalized to the viewport, not to page scroll.
    float gauss(float x,float w){return exp(-x*x/(w*w));}
    vec3 ribbon(vec3 col,vec3 ink,vec3 edge,vec2 uv,float crest,float width,float side,float intensity,float phase){
      float d=(uv.y-crest)*side;
      float u=d/width;
      float aa=0.65/resolution.y;
      float mask=smoothstep(-aa,aa,d)*(1.0-smoothstep(.62,1.0,u));
      float fold=gauss(u-.18,.24);
      float rim=gauss(d-1.2/resolution.y, max(0.8/resolution.y,.00025));
      float halo=gauss(d,.009);
      float weave=sin(uv.x*950.0+u*52.0+phase)*sin(uv.y*1200.0-u*37.0);
      float threads=sin(uv.x*1300.0+uv.y*580.0+u*80.0);
      vec3 surface=mix(base,ink,.25+.58*fold);
      surface=mix(surface,edge,rim*.85);
      surface+=ink*(weave*.045+threads*.018)*fold;
      col=mix(col,edge,halo*.035*intensity);
      return mix(col,surface,mask*intensity);
    }
    float stroke(float d,float w){float aa=0.75/resolution.y;return 1.0-smoothstep(w,w+aa,abs(d));}
    float roundBox(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;}
    vec3 vectorScene(vec2 uv){
      float x=uv.x,y=uv.y,t=time*.13;
      vec3 bg=mix(base,colors[0],.35*(1.0-y));
      bg=mix(bg,colors[3],.12*gauss(x-.95,.35)*gauss(y-.18,.3));
      float a=0.0;
      for(int i=0;i<34;i++){
        float k=float(i)/33.0;
        float c=.79-.20*x+.13*sin(x*3.9+k*1.25+t)+k*.21;
        float d=.32-.22*x+.12*sin(x*4.5-k*1.5+t*.65)+k*.23;
        a=max(a,stroke(y-c,.00022)*(.30+.65*gauss(x-.05,.52)));
        a=max(a,stroke(y-d,.00022)*gauss(x-.97,.38)*.85);
      }
      vec3 ink=mix(colors[2],colors[1],daylight);
      return mix(bg,ink,a*mix(.58,.42,daylight));
    }
    vec3 circuitScene(vec2 uv){
      vec2 p=(uv-.5)*vec2(cssSize.x/cssSize.y,1.0);
      vec3 col=mix(base,colors[0],.23*gauss(uv.x-.9,.45));
      float a=0.0;
      for(int i=0;i<18;i++){
        float k=float(i),side=mod(k,2.0);
        vec2 anchor=vec2(mix(-.48,.48,side)*cssSize.x/cssSize.y,.35-side*.70);
        anchor+=vec2(sin(k*2.4),cos(k*1.7))*.17;
        vec2 q=p-anchor;
        q=mat2(.707,-.707,.707,.707)*q;
        float d=roundBox(q,vec2(.045+mod(k,3.0)*.024,.10+mod(k,4.0)*.025),.024);
        a=max(a,stroke(d,.00065)*.50);
        a=max(a,(1.0-smoothstep(.0025,.004,length(q-vec2(.045+mod(k,3.0)*.024,0.0))))*.8);
      }
      return mix(col,mix(colors[2],colors[1],daylight),a*.68);
    }
    vec3 tileScene(vec2 uv){
      if(daylight>.5){
        vec2 p=(uv-.5)*vec2(cssSize.x/cssSize.y,1.0);
        vec3 col=mix(vec3(.94,.97,.99),vec3(.77,.85,.91),.35*uv.y+.25*uv.x);
        for(int i=0;i<16;i++){
          float k=float(i),side=mod(k,2.0);
          vec2 anchor=vec2(mix(-.42,.42,side)*cssSize.x/cssSize.y,.48-fract(k*.618)*.96);
          anchor.x+=sin(k*2.3+time*.045)*.075;
          float size=.032+fract(k*.37)*.083;
          vec2 q=p-anchor;
          float aa=.8/resolution.y;
          float shadow=roundBox(q-vec2(.009,.012),vec2(size),.006);
          col=mix(col,vec3(.49,.65,.77),.17*exp(-max(shadow,0.0)*95.0));
          float d=roundBox(q,vec2(size),.006);
          vec3 ink=mix(vec3(.83,.91,.96),vec3(.99,1.0,1.0),fract(k*.43));
          col=mix(col,ink,(1.0-smoothstep(-aa,aa,d))*(.62+.24*fract(k*.71)));
          col=mix(col,vec3(1.0),stroke(d,.0005)*.42);
        }
        return col;
      }
      vec2 p=(uv-.5)*vec2(cssSize.x/cssSize.y,1.0);
      vec3 col=mix(base,colors[0],.18*gauss(uv.x-.7,.5));
      for(int i=0;i<13;i++){
        float k=float(i),side=mod(k,2.0);
        vec2 anchor=vec2(mix(-.46,.46,side)*cssSize.x/cssSize.y,.46-fract(k*.618)*.92);
        anchor.x+=sin(k*2.3+time*.09)*.065;
        vec2 q=mat2(.707,-.707,.707,.707)*(p-anchor);
        float size=.025+fract(k*.37)*.055;
        float d=roundBox(q,vec2(size),.009);
        float aa=.8/resolution.y;
        vec3 ink=mix(vec3(.89,.12,.30),vec3(.04,.64,.87),mod(k,2.0));
        ink=mix(ink,vec3(.91,.95,.99),daylight*.85);
        col=mix(col,base,.24*gauss(max(d,0.0),.012));
        col=mix(col,ink*(.85+.15*clamp(-q.y/size,0.0,1.0)),(1.0-smoothstep(-aa,aa,d))*.85);
        col=mix(col,mix(ink,vec3(1.0),.5),stroke(d,.0005)*.45);
      }
      return col;
    }
    // Additional original procedural scenes, all share the glass source canvas.
    vec3 neonPanels(vec2 uv){
      vec2 p=(uv-.5)*vec2(cssSize.x/cssSize.y,1.0);
      vec3 col=mix(vec3(.035,.045,.09),vec3(.08,.14,.23),gauss(uv.x-.5,.55));
      for(int i=0;i<12;i++){
        float k=float(i),x=fract(k*.618);
        vec2 q=p-vec2((x-.5)*cssSize.x/cssSize.y,.25*sin(x*5.0-1.0)+.20*sin(k*2.1)+.012*sin(time*.12+k));
        float w=.045+fract(k*.37)*.12;
        float d=roundBox(q,vec2(w,w*.8),.012);
        vec3 ink=mix(vec3(.95,.035,.25),vec3(.04,.42,1.0),mod(k,2.0));
        col+=ink*gauss(d,.035)*.10;
        vec3 face=mix(vec3(.045,.065,.12),ink,clamp(.65-q.x/w*.45-q.y/w*.35,0.0,1.0)*.70);
        col=mix(col,face,1.0-smoothstep(-.001,.001,d));
        col=mix(col,ink,stroke(d,.001)*.70);
      }
      return clamp(col,0.0,1.0);
    }
    vec3 luminousWaves(vec2 uv){
      float x=uv.x,y=uv.y;
      vec3 col=mix(vec3(.035,.055,.19),vec3(.12,.075,.27),x);
      for(int i=0;i<12;i++){
        float k=float(i);
        float c=.89-.40*pow(x,3.0)+.052*sin(x*10.0+k*.47+time*.13)+k*.009;
        float d=y-c;
        vec3 ink=mix(vec3(.08,.55,1.0),vec3(1.0,.10,.61),.5+.5*sin(k*1.8));
        float fade=smoothstep(.13,.9,x);
        col+=ink*(gauss(d,.0018)*.27+gauss(d,.022)*.035)*fade;
      }
      return clamp(col,0.0,1.0);
    }
    vec3 networkScene(vec2 uv){
      vec2 p=(uv-.5)*vec2(cssSize.x/cssSize.y,1.0);
      vec3 col=mix(vec3(.94,.97,.99),vec3(.77,.86,.92),.25*uv.x+.28*uv.y);
      float a=0.0;
      for(int i=0;i<20;i++){
        float k=float(i);
        vec2 v=vec2(-.48*cssSize.x/cssSize.y+fract(k*.618)*.43,fract(k*.371)-.5);
        vec2 w=v+vec2(.12*sin(k*3.1),.19*cos(k*1.8));
        v+=vec2(.006*sin(time*.18+k),.007*cos(time*.15+k));
        vec2 e=w-v;
        float h=clamp(dot(p-v,e)/max(dot(e,e),.00001),0.0,1.0);
        a=max(a,stroke(length(p-v-e*h),.00045)*.37);
        a=max(a,(1.0-smoothstep(.002,.005,length(p-v)))*.8);
      }
      return mix(col,vec3(.22,.43,.60),a*.68);
    }
    vec3 whiteRibbons(vec2 uv){
      float x=uv.x,y=uv.y;
      vec3 col=mix(vec3(.94,.97,1.0),vec3(.28,.52,.79),gauss(x-.94,.68)*gauss(y-.10,.63)*.88);
      for(int i=0;i<9;i++){
        float k=float(i);
        float c=.63+.09*sin(x*5.7+k*.6+time*.09)-.18*pow(x,4.0)+k*.018;
        float d=y-c;
        col=mix(col,vec3(.96,.99,1.0),gauss(d,.022)*.13+stroke(d,.0005)*.30);
      }
      return col;
    }
    void main(){
      vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
      if(design>3.5&&design<4.5){gl_FragColor=vec4(neonPanels(uv),1.0);return;}
      if(design>4.5&&design<5.5){gl_FragColor=vec4(luminousWaves(uv),1.0);return;}
      if(design>5.5&&design<6.5){gl_FragColor=vec4(networkScene(uv),1.0);return;}
      if(design>6.5&&design<7.5){gl_FragColor=vec4(whiteRibbons(uv),1.0);return;}
      if(design<.5){gl_FragColor=vec4(vectorScene(uv),1.0);return;}
      if(design<1.5){gl_FragColor=vec4(circuitScene(uv),1.0);return;}
      if(design<2.5){gl_FragColor=vec4(tileScene(uv),1.0);return;}
      float x=uv.x;
      float y=uv.y;
      float t=time*.075;
      float drift=.008*sin(t);
      vec3 col=base;
      col=mix(col,colors[0],.24*gauss(x-.16,.5)*gauss(y-.20,.45));
      col=mix(col,colors[1],.15*gauss(x-.90,.35)*gauss(y-.16,.23));
      // Upper-right sweeping folds; broad dark central reading area.
      float c1=.39-.10*x-.23*x*x+drift;
      float c2=.49-.22*x-.095*x*x+.006*sin(t+.8);
      float c3=.31+.08*x-.31*x*x+.007*sin(t+1.8);
      col=ribbon(col,colors[1],colors[2],uv,c3,.18,-1.0,.86,0.0);
      col=ribbon(col,colors[0],colors[2],uv,c1,.19,-1.0,.93,1.7);
      col=ribbon(col,colors[0],colors[1],uv,c2,.16,-1.0,.69,2.2);
      // Lower sweeping ribbons enter from opposite corners.
      float c4=.82-.05*x-.22*x*x+.008*sin(t+2.1);
      float c5=.73+.32*x-.11*x*x+.007*sin(t+3.0);
      float c6=.95-.19*x+.09*x*x+.005*sin(t+4.0);
      col=ribbon(col,colors[3],colors[2],uv,c4,.19,1.0,.93,3.0);
      col=ribbon(col,colors[1],colors[2],uv,c5,.13,1.0,.80,4.0);
      col=ribbon(col,colors[0],colors[1],uv,c6,.15,-1.0,.65,5.0);
      gl_FragColor=vec4(clamp(col*(1.0-dim),0.0,1.0),1.0);
    }
  `;
  const palettes = {
    night: ['#081628','#193b75','#315dbe','#858cff','#3836aa'],
    day: ['#edf3fc','#b4cdef','#98b9ed','#dfe6ff','#b3afe6']
  };

  function rotationDay(ms){return Math.floor((ms-90*60000)/86400000);}
  function desktopDesign(ms,theme){const day=rotationDay(ms);return 8+((day%10)+10)%10;}
  function rgb(hex) {
    return hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255);
  }

  function initAurora() {
    if (!backdrop) return;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: 'low-power'
    });
    if (!gl) return;

    const vertex = 'attribute vec2 position; void main() { gl_Position = vec4(position, 0.0, 1.0); }';
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    function createProgram(fragment) {
      const linked = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(linked, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(linked);
      if (gl.getProgramParameter(linked, gl.LINK_STATUS)) return linked;
      gl.deleteProgram(linked);
      return null;
    }

    function useProgram(program) {
      gl.useProgram(program);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    }

    const program = createProgram(waves);
    if (!program) return;
    const optics = null;
    const particles=createParticleScene();
    const particleTexture=gl.createTexture();
    const particleProgram=createProgram('precision mediump float; uniform sampler2D image; uniform vec2 resolution; void main(){gl_FragColor=texture2D(image,gl_FragCoord.xy/resolution);}');
    // Copy the completed frame immediately, before the browser composites/clears it.
    const sample = document.createElement('canvas');
    const sampleCtx = sample.getContext('2d', {alpha:false});
    backdrop.auroraSample = null;
    let opticsReady = false;

    const resolution = gl.getUniformLocation(program, 'resolution');
    const time = gl.getUniformLocation(program, 'time');
    const base = gl.getUniformLocation(program, 'base');
    const colors = gl.getUniformLocation(program, 'colors[0]');
    const dim = gl.getUniformLocation(program, 'dim');
    const contourStrength = gl.getUniformLocation(program, 'contourStrength');
    const design=gl.getUniformLocation(program,'design'),daylight=gl.getUniformLocation(program,'daylight'),cssSize=gl.getUniformLocation(program,'cssSize');
    let frameId = 0;
    let lastFrame = 0;
    let elapsed = 0;
    let theme;
    let viewportWidth = 1;
    let viewportHeight = 1;
    let sceneDirty = true;
    let geometryDirty = true;
    let scrollTimer = 0;
    let scrolling = false;
    function beginScroll() {
      if (!opticsReady) return;
      scrolling = true;
      document.body.setAttribute('data-glass-scrolling','');
      geometryDirty = true;
      schedule();
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        scrolling = false;
        geometryDirty = true;
        schedule();
      }, 150);
    }

    function drawScene() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, opticsReady ? optics.target : null);
      useProgram(program);
      gl.uniform2f(resolution, canvas.width, canvas.height);
      const nextTheme = document.body.dataset.theme === 'day' ? 'day' : 'night';
      if (theme !== nextTheme) {
        theme = nextTheme;
        const [baseColor, ...palette] = palettes[theme];
        gl.uniform3fv(base, rgb(baseColor));
        gl.uniform3fv(colors, palette.flatMap(rgb));
        gl.uniform1f(dim, theme === 'day' ? 0 : 0.01);
        gl.uniform1f(contourStrength, theme === 'day' ? 0.48 : 0.78);
      }
      gl.uniform1f(time, motion.matches ? 0 : elapsed / 1000);
      const mobile=matchMedia('(max-width: 767px), (pointer: coarse) and (max-width: 1024px)').matches;
      const automatic=desktopDesign(Date.now(),theme);
      const manual=window.PortfolioBackgroundStyle;
      const selected=Number.isInteger(manual)&&manual>=0&&manual<=17?manual:automatic;
      gl.uniform1f(design,selected);
      if(backdrop.dataset.backgroundDesign!==String(selected))backdrop.dataset.backgroundDesign=String(selected);
      gl.uniform1f(daylight,theme==='day'?1:0);
      gl.uniform2f(cssSize,viewportWidth,viewportHeight);
      if(selected>=8&&particleProgram){
        const image=particles.draw(selected,canvas.width,canvas.height,viewportWidth,viewportHeight,motion.matches?0:elapsed/1000,theme==='day',motion.matches);
        useProgram(particleProgram);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,particleTexture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.uniform1i(gl.getUniformLocation(particleProgram,'image'),0);gl.uniform2f(gl.getUniformLocation(particleProgram,'resolution'),canvas.width,canvas.height);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (sampleCtx) {
        if (sample.width !== canvas.width || sample.height !== canvas.height) {
          sample.width = canvas.width; sample.height = canvas.height;
        }
        sampleCtx.drawImage(canvas, 0, 0);
        backdrop.auroraSample = sample;
      }
    }

    function frame(now) {
      frameId = 0;
      if (!motion.matches && now - lastFrame >= 33) {
        if (lastFrame) elapsed += now - lastFrame;
        lastFrame = now;
        sceneDirty = true;
      }

      if (sceneDirty) drawScene();
      if (opticsReady && (sceneDirty || geometryDirty)) {
        optics.paint(canvas.width, canvas.height, viewportWidth, viewportHeight, scrolling);
        if (!scrolling) document.body.removeAttribute('data-glass-scrolling');
      }
      sceneDirty = false;
      geometryDirty = false;
      if (!motion.matches) schedule();
    }

    function schedule() {
      if (!frameId && !document.hidden && !gl.isContextLost()) {
        frameId = requestAnimationFrame(frame);
      }
    }

    function stop() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      lastFrame = 0;
    }

    function updatePlayback() {
      stop();
      sceneDirty = true;
      schedule();
    }

    function updateGeometry() {
      geometryDirty = true;
      schedule();
    }

    function resize() {
      if (gl.isContextLost()) return;
      viewportWidth = Math.max(1, backdrop.clientWidth);
      viewportHeight = Math.max(1, backdrop.clientHeight);
      const scale = Math.min((window.devicePixelRatio || 1) * Math.max(1, window.visualViewport?.scale || 1) * 1.25, Math.sqrt(4000000 / (viewportWidth * viewportHeight)), gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0] / viewportWidth, gl.getParameter(gl.MAX_VIEWPORT_DIMS)[1] / viewportHeight, gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(viewportWidth, viewportHeight));
      const nextWidth = Math.max(1, Math.round(viewportWidth * scale));
      const nextHeight = Math.max(1, Math.round(viewportHeight * scale));
      if (canvas.width !== nextWidth) canvas.width = nextWidth;
      if (canvas.height !== nextHeight) canvas.height = nextHeight;
      gl.viewport(0, 0, canvas.width, canvas.height);
      opticsReady = optics?.resize(canvas.width, canvas.height) ?? false;
      document.body.toggleAttribute('data-glass-optics', opticsReady);
      sceneDirty = true;
      // Draw synchronously on resize to avoid exposing a cleared black buffer.
      drawScene();
      schedule();
    }

    canvas.addEventListener('webglcontextlost', () => {
      stop();
      document.body.removeAttribute('data-glass-optics');
      document.body.removeAttribute('data-glass-scrolling');
      clearTimeout(scrollTimer);
      canvas.hidden = true;
      backdrop.auroraSample = null;
      document.dispatchEvent(new Event('aurora-unavailable'));
    });

    backdrop.appendChild(canvas);
    resize();
    new ResizeObserver(resize).observe(backdrop);
    let zoomResize=0;
    window.visualViewport?.addEventListener('resize',()=>{clearTimeout(zoomResize);zoomResize=setTimeout(resize,100);},{passive:true});
    if (optics) {
      const geometry = new ResizeObserver(updateGeometry);
      function observePanes(){geometry.disconnect(); optics.refresh(); optics.panes.forEach(pane => geometry.observe(pane)); updateGeometry();}
      observePanes();
      new MutationObserver(records => {
        if(records.some(record => [...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1))) observePanes();
      }).observe(document.body,{childList:true,subtree:true});
      document.addEventListener('click',updateGeometry,{passive:true});
      window.addEventListener('scroll', beginScroll, { passive: true, capture: true });
      window.visualViewport?.addEventListener('scroll', beginScroll, {passive:true});
      window.visualViewport?.addEventListener('resize', beginScroll, {passive:true});
      // Hide stale optical geometry before native compositor-driven touch scrolling starts.
      let touchX=0,touchY=0;
      document.addEventListener('touchstart', e=>{if(e.touches.length===1){touchX=e.touches[0].clientX;touchY=e.touches[0].clientY;}},{passive:true});
      document.addEventListener('touchmove', e=>{if(e.touches.length===1&&Math.abs(e.touches[0].clientY-touchY)>7&&Math.abs(e.touches[0].clientY-touchY)>Math.abs(e.touches[0].clientX-touchX))beginScroll();},{passive:true});
    }
    new MutationObserver(() => {
      sceneDirty = true;
      schedule();
    }).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
    document.addEventListener('portfolio-background-change',()=>{sceneDirty=true;schedule();});
    let rotationTimer=0;
    function checkRotation(){clearTimeout(rotationTimer);sceneDirty=true;schedule();const now=Date.now();rotationTimer=setTimeout(checkRotation,(rotationDay(now)+1)*86400000+90*60000-now+50);}
    checkRotation();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkRotation();});
    window.addEventListener('pageshow',checkRotation);
    motion.addEventListener('change', updatePlayback);
    document.addEventListener('visibilitychange', updatePlayback);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', updatePlayback);
  }

  function initHighlight() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const surfaces = '.glass-card, .about-detail-strip > div, .nav-card, .site-header, .socials a';
    let frameId = 0;

    document.addEventListener('pointermove', event => {
      if (motion.matches || event.pointerType !== 'mouse') return;
      const surface = event.target.closest(surfaces);
      if (!surface) return;
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        const box = surface.getBoundingClientRect();
        surface.style.setProperty('--glass-x', (event.clientX - box.left) + 'px');
        surface.style.setProperty('--glass-y', (event.clientY - box.top) + 'px');
      });
    }, { passive: true });
  }


  // Small parallax offsets preserve the axis-aligned optical renderer and layout.
  function initCardMotion() {
    const selector = 'main :is(.glass-card,.resume-panel,.about-detail-strip > div,.nav-card,.game-panel,.tool-panel), .site-footer .socials a';
    const cards = Array.from(document.querySelectorAll(selector)).filter(el =>
      !el.closest('.unit-picker-overlay,dialog,.global-glass-nav') &&
      !el.matches('.game-panel,.tool-panel') &&
      !el.querySelector('canvas,iframe,.unit-picker-overlay')
    );
    const visible = new Set();
    const states = new WeakMap();
    let frame = 0, hovered = null, pressed = null, tiltX = 0, tiltY = 0;
    let baseline = null, sensorEnabled = false;
    const coarse = matchMedia('(pointer: coarse)');
    const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
    const state = el => {
      if (!states.has(el)) states.set(el,{x:0,y:0,vx:0,vy:0,scale:1,vs:0,tx:0,ty:0});
      return states.get(el);
    };
    const spring = (value, velocity, target) => {
      velocity = (velocity + (target - value) * .16) * .70;
      return [value + velocity, velocity];
    };
    function tick() {
      frame = 0;
      if (motion.matches || document.hidden || document.body.hasAttribute('data-glass-scrolling')) return;
      let moving = false;
      for (const el of visible) {
        const a = state(el);
        const x = hovered === el ? a.tx : (coarse.matches ? tiltX : 0);
        const y = hovered === el ? a.ty : (coarse.matches ? tiltY : 0);
        const scale = pressed === el ? 1.025 : 1;
        [a.x,a.vx] = spring(a.x,a.vx,x);
        [a.y,a.vy] = spring(a.y,a.vy,y);
        [a.scale,a.vs] = spring(a.scale,a.vs,scale);
        if (Math.abs(a.x-x)+Math.abs(a.y-y)+Math.abs(a.vx)+Math.abs(a.vy)>.02 ||
            Math.abs(a.scale-scale)+Math.abs(a.vs)>.0002) moving = true;
        el.style.setProperty('--card-motion-x', a.x.toFixed(2)+'px');
        el.style.setProperty('--card-motion-y', a.y.toFixed(2)+'px');
        el.style.setProperty('--card-motion-scale', a.scale.toFixed(4));
      }
      if (moving) schedule();
    }
    function schedule() {
      if (!frame && !motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function reset() {
      hovered = pressed = null; tiltX = tiltY = 0; baseline = null;
      for (const el of cards) {
        states.delete(el);
        el.style.removeProperty('--card-motion-x');
        el.style.removeProperty('--card-motion-y');
        el.style.removeProperty('--card-motion-scale');
      }
      cancelAnimationFrame(frame); frame = 0;
    }
    cards.forEach(el => el.classList.add('motion-glass'));
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target);
          else {
            visible.delete(entry.target);
            if (hovered === entry.target) hovered = null;
            if (pressed === entry.target) pressed = null;
            states.delete(entry.target);
            entry.target.style.removeProperty('--card-motion-x');
            entry.target.style.removeProperty('--card-motion-y');
            entry.target.style.removeProperty('--card-motion-scale');
          }
        }
        schedule();
      }, {rootMargin:'24px'});
      cards.forEach(el => observer.observe(el));
    } else cards.forEach(el => visible.add(el));
    document.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || motion.matches) return;
      const el = event.target.closest('.motion-glass');
      hovered = el;
      if (el) {
        const rect = el.getBoundingClientRect(), a = state(el);
        a.tx = clamp((event.clientX-rect.left)/Math.max(1,rect.width)-.5,-.5,.5)*9;
        a.ty = clamp((event.clientY-rect.top)/Math.max(1,rect.height)-.5,-.5,.5)*9;
      }
      schedule();
    }, {passive:true});
    document.addEventListener('pointerdown', event => {
      if (motion.matches || !event.isPrimary || event.button !== 0) return;
      if (event.target.closest('input,textarea,select,canvas,iframe,[contenteditable]')) return;
      pressed = event.target.closest('.motion-glass');
      schedule();
    }, {passive:true});
    function release() { pressed = null; schedule(); }
    document.addEventListener('pointerup', release, {passive:true});
    document.addEventListener('pointercancel', release, {passive:true});
    document.addEventListener('pointerout', event => {
      if (!event.relatedTarget) { hovered = null; release(); }
    }, {passive:true});
    function orientation(event) {
      if (document.body.hasAttribute('data-glass-scrolling') || motion.matches || !coarse.matches || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
      if (!baseline) baseline = {beta:event.beta,gamma:event.gamma};
      const dx=clamp(event.gamma-baseline.gamma,-20,20)*.20;
      const dy=clamp(event.beta-baseline.beta,-20,20)*.20;
      tiltX += (dx-tiltX)*.25; tiltY += (dy-tiltY)*.25;
      schedule();
    }
    function attachSensor() {
      if (sensorEnabled) return;
      sensorEnabled = true;
      window.addEventListener('deviceorientation', orientation, {passive:true});
    }
    if (coarse.matches && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function') attachSensor();
    window.addEventListener('orientationchange', () => { baseline=null; tiltX=tiltY=0; schedule(); });
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
    motion.addEventListener('change', reset);
  }

  // The dock is generated by navigation.js, after the HTML has been parsed.
  document.addEventListener('DOMContentLoaded', () => {
    initAurora();
    initLocalGlass();
  }, { once: true });
})();
