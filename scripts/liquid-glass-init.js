import { createGlassOptics } from './glass-optics.js';

(() => {
  'use strict';

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const backdrop = document.querySelector('.site-backdrop');

  // Aurora shader adapted from Zerowing's MIT-licensed renderer.
  // See licenses/zerowing-liquid-glass-MIT.txt.
  const aurora = `
    precision highp float;
    uniform vec2 resolution;
    uniform float time;
    uniform vec3 base;
    uniform vec3 colors[4];
    uniform float dim;
    uniform float contourStrength;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;
      for (int i = 0; i < 4; i++) {
        value += amplitude * noise(p);
        p = p * 2.03 + 11.7;
        amplitude *= 0.5;
      }
      return value;
    }

    void main() {
      vec2 pixel = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y);
      vec2 q = pixel / max(resolution.x, resolution.y) * 2.4;
      float t = time * 0.045;
      vec2 warp = vec2(fbm(q + vec2(t, -t * 0.7)), fbm(q + vec2(-t * 0.6, t) + 5.2));
      vec2 p = q + warp * 1.35;
      vec3 color = base;
      for (int i = 0; i < 4; i++) {
        float index = float(i);
        vec2 center = vec2(
          0.6 + 1.1 * sin(t * (1.0 + index * 0.37) + index * 1.9),
          0.55 + 0.75 * cos(t * (0.8 + index * 0.29) + index * 2.6)
        );
        center *= max(resolution / resolution.yx, vec2(1.0)) * 1.2;
        float reach = exp(-dot(p - center, p - center) * 1.15);
        color = mix(color, colors[i], clamp(reach * 1.25, 0.0, 1.0));
      }
      float height = fbm(p * 1.6 + t);
      float lines = abs(fract(height * 14.0) - 0.5);
      float line = 1.0 - smoothstep(0.0, 0.07, lines);
      color = mix(color, color * 1.35 + 0.06, line * contourStrength);
      gl_FragColor = vec4(color * (1.0 - dim), 1.0);
    }
  `;

  const palettes = {
    night: ['#0a081f', '#244a78', '#345c9a', '#5969a8', '#245c79'],
    day: ['#e8f2ff', '#cadcf8', '#bad8fa', '#d4cdf5', '#b7e1ef']
  };

  function rgb(hex) {
    return hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255);
  }

  function initAurora() {
    if (!backdrop) return;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, powerPreference: 'low-power'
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

    const program = createProgram(aurora);
    if (!program) return;
    const optics = createGlassOptics(gl, createProgram, useProgram);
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
        gl.uniform1f(dim, theme === 'day' ? 0 : 0.25);
        gl.uniform1f(contourStrength, theme === 'day' ? 0.15 : 0.35);
      }
      gl.uniform1f(time, motion.matches ? 0 : elapsed / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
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
        optics.paint(canvas.width, canvas.height, viewportWidth, viewportHeight);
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
      canvas.width = Math.max(1, Math.round(viewportWidth * scale));
      canvas.height = Math.max(1, Math.round(viewportHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      opticsReady = optics?.resize(canvas.width, canvas.height) ?? false;
      document.body.toggleAttribute('data-glass-optics', opticsReady);
      sceneDirty = true;
      schedule();
    }

    canvas.addEventListener('webglcontextlost', () => {
      stop();
      document.body.removeAttribute('data-glass-optics');
      canvas.hidden = true;
    });

    backdrop.appendChild(canvas);
    resize();
    new ResizeObserver(resize).observe(backdrop);
    if (optics) {
      const geometry = new ResizeObserver(updateGeometry);
      optics.panes.forEach(pane => geometry.observe(pane));
      window.addEventListener('scroll', updateGeometry, { passive: true });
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

  // The dock is generated by navigation.js, after the HTML has been parsed.
  document.addEventListener('DOMContentLoaded', () => {
    initAurora();
    initHighlight();
  }, { once: true });
})();
