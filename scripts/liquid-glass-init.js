/* ==========================================================================
   iOS 26 Element-Bound Liquid Glass & Viewport-Locked Music Aurora Engine
   Replaces the misaligned full-page WebGL canvas overlay with:
   1. A viewport-locked animated Aurora WebGL/2D shader matching pages/music.html
      (#244a78, #345c9a, #5969a8, #245c79) that never clamps on long pages.
   2. Smooth pointer-reactive specular highlights bound directly to each card.
   ========================================================================== */
(function () {
  'use strict';

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Viewport-Locked Aurora Canvas (exact palette & organic drift of music.html) */
  function initAuroraBackdrop() {
    if (reducedMotion || document.getElementById('aurora-canvas')) return;

    var canvas = document.createElement('canvas');
    canvas.id = 'aurora-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    var ambient = document.querySelector('.ambient');
    if (ambient && ambient.parentNode) {
      ambient.parentNode.insertBefore(canvas, ambient.nextSibling);
    } else {
      document.body.insertBefore(canvas, document.body.firstChild);
    }

    var gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) {
      canvas.remove();
      return;
    }

    var vertSrc =
      'attribute vec2 a_pos;' +
      'void main(){gl_Position=vec4(a_pos,0.0,1.0);}';

    var fragSrc =
      'precision mediump float;' +
      'uniform vec2 u_res;' +
      'uniform float u_time;' +
      'uniform float u_day;' +
      'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}' +
      'float noise(vec2 p){' +
      '  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);' +
      '  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);' +
      '}' +
      'float fbm(vec2 p){' +
      '  float v=0.0,a=0.5;' +
      '  for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.02+11.7;a*=0.5;}' +
      '  return v;' +
      '}' +
      'void main(){' +
      '  vec2 uv=gl_FragCoord.xy/max(u_res.x,u_res.y);' +
      '  vec2 q=uv*2.35;' +
      '  float t=u_time*0.045;' +
      '  vec2 warp=vec2(fbm(q+vec2(t,-t*0.7)),fbm(q+vec2(-t*0.6,t)+5.2));' +
      '  vec2 p=q+warp*1.25;' +
      '  float n1=fbm(p+vec2(0.0,t*0.35));' +
      '  float n2=fbm(p*1.18-vec2(t*0.25,0.0)+3.1);' +
      '  vec3 c1=vec3(0.141,0.290,0.471);' + // #244a78
      '  vec3 c2=vec3(0.204,0.361,0.604);' + // #345c9a
      '  vec3 c3=vec3(0.349,0.412,0.659);' + // #5969a8
      '  vec3 c4=vec3(0.141,0.361,0.475);' + // #245c79
      '  vec3 darkBase=vec3(0.045,0.095,0.165);' +
      '  vec3 nightCol=mix(darkBase,c1,smoothstep(0.15,0.75,n1));' +
      '  nightCol=mix(nightCol,c2,smoothstep(0.25,0.82,n2)*0.78);' +
      '  nightCol=mix(nightCol,c3,smoothstep(0.45,0.92,n1*n2*1.65)*0.68);' +
      '  nightCol=mix(nightCol,c4,smoothstep(0.20,0.78,1.0-n2)*0.58);' +
      '  nightCol*=0.82;' +
      '  vec3 dayBase=vec3(0.875,0.918,0.985);' +
      '  vec3 dayCol=mix(dayBase,vec3(0.68,0.84,0.96),smoothstep(0.2,0.8,n1)*0.55);' +
      '  dayCol=mix(dayCol,vec3(0.76,0.78,0.97),smoothstep(0.3,0.85,n2)*0.45);' +
      '  vec3 col=mix(nightCol,dayCol,u_day);' +
      '  gl_FragColor=vec4(col,0.92);' +
      '}';

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }

    var vs = compile(gl.VERTEX_SHADER, vertSrc);
    var fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) {
      canvas.remove();
      return;
    }

    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      canvas.remove();
      return;
    }

    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, 'u_res');
    var uTime = gl.getUniformLocation(prog, 'u_time');
    var uDay = gl.getUniformLocation(prog, 'u_day');

    function resize() {
      // Render at modest DPR for smooth 60fps on mobile without GPU throttling
      var scale = Math.min(window.devicePixelRatio || 1, 1.25) * 0.65;
      canvas.width = Math.max(2, Math.floor(window.innerWidth * scale));
      canvas.height = Math.max(2, Math.floor(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    var start = performance.now();
    var rafId = 0;

    function frame(now) {
      if (!document.hidden) {
        var isDay = document.body && document.body.dataset.theme === 'day' ? 1.0 : 0.0;
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, (now - start) * 0.001);
        gl.uniform1f(uDay, isDay);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      rafId = requestAnimationFrame(frame);
    }

    rafId = requestAnimationFrame(frame);
    window.addEventListener('pagehide', function () {
      cancelAnimationFrame(rafId);
    });
  }

  /* 2. Element-Bound Specular Gleam Tracking (pointer stays strictly inside each card) */
  function initGlassHighlight() {
    if (reducedMotion || window.matchMedia('(pointer: coarse)').matches) return;
    var selector = '.glass-card, .resume-panel, .about-detail-strip > div, .portal-card';

    document.addEventListener('pointermove', function (e) {
      var card = e.target && e.target.closest ? e.target.closest(selector) : null;
      if (!card) return;
      var rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = ((e.clientX - rect.left) / rect.width) * 100;
      var y = ((e.clientY - rect.top) / rect.height) * 100;
      card.style.setProperty('--lg-x', x.toFixed(1) + '%');
      card.style.setProperty('--lg-y', y.toFixed(1) + '%');
    }, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initAuroraBackdrop();
      initGlassHighlight();
    }, { once: true });
  } else {
    initAuroraBackdrop();
    initGlassHighlight();
  }
})();


/* Keep fixed UI outside filtered ancestors and apply a restrained final theme. */
(function(){
 function repair(){
  ['unit-picker-overlay','lab-picker-overlay'].forEach(function(id){var el=document.getElementById(id);if(el)document.body.appendChild(el)});
  var style=document.createElement('style');
  style.textContent=`
html body{--surface:rgba(24,30,42,.88);--edge:rgba(255,255,255,.13);--subtle:#b8c2d2;--muted:#b8c2d2;}
html body[data-theme="day"]{--surface:rgba(248,250,255,.94);--edge:rgba(35,55,85,.15);--subtle:#475569;--muted:#475569;}
html body :is(.glass-card,.tool-panel,.game-panel,.resume-panel,.nav-card,.site-header,.global-glass-nav,.global-more-menu){background:var(--surface)!important;border:1px solid var(--edge)!important;outline:0!important;box-shadow:0 8px 24px #0002!important;filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}
html body :is(.glass-card,.site-header,.global-glass-nav,.global-more-menu,.nav-card)::before,html body :is(.glass-card,.site-header,.global-glass-nav,.global-more-menu,.nav-card)::after{content:none!important;display:none!important;}
html body :is(.site-header,.global-glass-nav,.global-more-menu){backdrop-filter:blur(18px) saturate(120%)!important;-webkit-backdrop-filter:blur(18px) saturate(120%)!important;}
html body .site-header{border-radius:0!important;border-width:0 0 1px!important;}
html body .glass-card:hover,html body .glass-card:active{transform:none!important;}
html body .glass-card > *{position:revert;z-index:auto;}
html body :is(.currency-card-head,.unit-pair-grid,.field,.footer-top,.footer-bottom){background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}
html body :is(.currency-card-head,.unit-pair-grid,.field)::before,html body :is(.currency-card-head,.unit-pair-grid,.field)::after{content:none!important;display:none!important;}
html body :is(.panel-heading p,.result-meta,.currency-rate,.currency-name,.field label,.result-label,.status-line,.currency-card-head,.hint){color:var(--subtle)!important;}
html body .unit-picker-overlay:not(.hidden){position:fixed!important;inset:0!important;z-index:10000!important;display:flex!important;align-items:flex-end!important;justify-content:center!important;padding:12px 12px env(safe-area-inset-bottom)!important;background:#0007!important;pointer-events:auto!important;}
html body .unit-picker-overlay.hidden{display:none!important;}
html body .unit-picker-sheet{position:relative!important;max-height:75dvh!important;width:min(640px,100%)!important;overflow:hidden!important;pointer-events:auto!important;border-radius:24px 24px 12px 12px!important;}
html body .global-more-menu{display:none!important;}
html body .global-nav-more.open .global-more-menu{display:block!important;}
html body .global-glass-nav{overflow:visible!important;z-index:900!important;}
html body .site-footer{display:block!important;}
html body .site-footer .socials{position:static!important;transform:none!important;}
@media(max-width:760px){html body .site-footer .socials{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;}html body .site-footer .socials a{min-width:0!important;transform:none!important;opacity:1!important;filter:none!important;}html body .global-glass-nav:not(.in-header){position:fixed!important;left:50%!important;bottom:max(12px,env(safe-area-inset-bottom))!important;top:auto!important;transform:translateX(-50%)!important;}html body .global-more-menu{max-height:55dvh!important;overflow:auto!important;}}
`;
  document.head.appendChild(style);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',repair,{once:true});else repair();
})();
