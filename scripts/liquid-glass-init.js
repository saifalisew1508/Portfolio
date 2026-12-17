import { initLocalGlass } from './local-glass.js';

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
    void main(){
      vec2 uv=vec2(gl_FragCoord.x,resolution.y-gl_FragCoord.y)/resolution;
      vec2 p=(uv-.5)*vec2(resolution.x/resolution.y,1.0);
      float t=time*.095;
      vec3 col=base;
      float ambient=exp(-dot(p-vec2(.22,-.12),p-vec2(.22,-.12))*3.2);
      col=mix(col,colors[0],ambient*.30);
      for(int i=0;i<4;i++){
        float k=float(i);
        float x=p.x+.16;
        float y=p.y + x*.46 + .12*sin(x*3.6+k*.83+t*.6)
                  + .055*sin(x*7.0+k*.61-t*.35);
        float d=y-(-.55+k*.35+.05*sin(t+k*1.7));
        float broad=exp(-pow(d/(.19+k*.016),2.0));
        float fold=exp(-pow((d+.055)/.045,2.0));
        float ridge=exp(-pow((d+.079)/.010,2.0));
        float shade=exp(-pow((d-.075)/.072,2.0));
        col=mix(col,colors[i],broad*.46);
        col=mix(col,base,shade*.28);
        col=mix(col,colors[i],fold*.24);
        col=mix(col,mix(colors[i],vec3(1.0),.30),ridge*contourStrength*.58);
      }
      float weave=sin((p.x+p.y*.32)*820.0)*sin((p.y-p.x*.18)*670.0);
      col+=weave*.004;
      gl_FragColor=vec4(clamp(col*(1.0-dim),0.0,1.0),1.0);
    }
  `;
  const palettes = {
    night: ['#080f22','#193b69','#294780','#5262a8','#293d78'],
    day: ['#e8effb','#b7cde9','#9dbce7','#babee9','#d2e2f6']
  };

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
        gl.uniform1f(dim, theme === 'day' ? 0 : 0.025);
        gl.uniform1f(contourStrength, theme === 'day' ? 0.48 : 0.78);
      }
      gl.uniform1f(time, motion.matches ? 0 : elapsed / 1000);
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
      const scale = Math.min(0.9, Math.sqrt(460000 / (viewportWidth * viewportHeight)));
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
