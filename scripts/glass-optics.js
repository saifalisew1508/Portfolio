// Curved-edge optics adapted from Zerowing Liquid Glass (MIT).
// See licenses/zerowing-liquid-glass-MIT.txt.
const fragment = `
  precision highp float;
  uniform sampler2D scene;
  uniform vec2 pixels;
  uniform vec2 viewport;
  uniform vec4 pane;
  uniform vec2 radius;

  vec3 sampleScene(vec2 point) {
    vec2 uv = clamp(point / viewport, 0.0, 1.0);
    return texture2D(scene, vec2(uv.x, 1.0 - uv.y)).rgb;
  }

  void main() {
    vec2 pixel = vec2(gl_FragCoord.x, pixels.y - gl_FragCoord.y) * viewport / pixels;
    vec2 halfSize = pane.zw;
    vec2 local = pixel - pane.xy;
    float rounding = local.y < 0.0 ? radius.x : radius.y;
    vec2 corner = abs(local) - halfSize + rounding;
    vec2 outer = max(corner, 0.0);
    float distance = length(outer) + min(max(corner.x, corner.y), 0.0) - rounding;
    if (distance > 1.0) discard;

    vec2 axis = corner.x > corner.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec2 outward = (length(outer) > 0.001 ? normalize(outer) : axis) * sign(local + 0.0001);
    float bevel = clamp(min(halfSize.x, halfSize.y) * 0.48, 4.0, 19.0);
    float curve = 1.0 - smoothstep(0.0, bevel, -distance);
    float slope = curve * 0.82;
    vec3 normal = vec3(outward * slope, sqrt(1.0 - slope * slope));
    vec3 view = vec3(0.0, 0.0, -1.0);
    const float ior = 1.46;
    // Light enters through the curved face and exits through the flat back.
    vec3 inside = refract(view, normal, 1.0 / ior);
    vec3 outgoing = refract(inside, vec3(0.0, 0.0, 1.0), ior);
    vec2 bend = (outgoing.xy / max(-outgoing.z, 0.25)) * bevel * 2.35;
    vec2 source = pixel + bend - local * (1.0 - curve) * 0.035;

    vec3 transmitted = sampleScene(source);
    transmitted.r = sampleScene(source + bend * 0.035).r;
    transmitted.b = sampleScene(source - bend * 0.035).b;

    vec3 reflection = sampleScene(pixel + outward * bevel * 1.7);
    float fresnel = 0.034 + 0.966 * pow(1.0 - normal.z, 5.0);
    vec3 glass = mix(transmitted, reflection, fresnel);
    vec2 light = normalize(vec2(-0.56, -0.83));
    float facing = dot(outward, light);
    float rim = exp(-max(0.0, -distance) / 2.4);
    float gleam = pow(max(facing, 0.0), 3.0);
    glass += vec3(0.76, 0.89, 1.0) * (curve * gleam * 0.09 + rim * (0.09 + gleam * 0.24));
    glass *= 1.0 - curve * max(-facing, 0.0) * 0.12;
    float coverage = 1.0 - smoothstep(-0.9, 0.7, distance);
    gl_FragColor = vec4(glass, coverage);
  }
`;

const copyFragment = `
  precision mediump float;
  uniform sampler2D scene;
  uniform vec2 pixels;
  void main() {
    gl_FragColor = texture2D(scene, gl_FragCoord.xy / pixels);
  }
`;

const surfaces = '.glass-card:not(dialog), .about-detail-strip > div, .site-header, .header-cta, .socials a, .global-nav-lens';
const chrome = '.site-header, .header-cta, .global-glass-nav, .global-nav-lens';

function measureRadii(element, box) {
  const style = getComputedStyle(element);
  const limit = Math.min(box.width, box.height) / 2;
  return [style.borderTopLeftRadius, style.borderBottomLeftRadius].map(radius => {
    const value = parseFloat(radius) || 0;
    return Math.min(limit, radius.endsWith('%') ? box.height * value / 100 : value);
  });
}

export function createGlassOptics(gl, createProgram, useProgram) {
  const opticsProgram = createProgram(fragment);
  const copyProgram = createProgram(copyFragment);
  if (!opticsProgram || !copyProgram) return null;

  const sceneTexture = gl.createTexture();
  const sceneTarget = gl.createFramebuffer();
  if (!sceneTexture || !sceneTarget) return null;

  const candidates = [...document.querySelectorAll(surfaces)];
  const panes = candidates.filter(el => !el.matches(chrome)).concat(candidates.filter(el => el.matches(chrome)));
  const copyPixels = gl.getUniformLocation(copyProgram, 'pixels');
  const opticsPixels = gl.getUniformLocation(opticsProgram, 'pixels');
  const opticsViewport = gl.getUniformLocation(opticsProgram, 'viewport');
  const pane = gl.getUniformLocation(opticsProgram, 'pane');
  const radius = gl.getUniformLocation(opticsProgram, 'radius');
  const radii = new WeakMap();

  gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  function resize(width, height) {
    gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTexture, 0);
    const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ready;
  }

  function paint(width, height, viewportWidth, viewportHeight) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, sceneTexture);
    useProgram(copyProgram);
    gl.uniform2f(copyPixels, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    useProgram(opticsProgram);
    gl.uniform2f(opticsPixels, width, height);
    gl.uniform2f(opticsViewport, viewportWidth, viewportHeight);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);

    const scaleX = width / viewportWidth;
    const scaleY = height / viewportHeight;
    for (const element of panes) {
      const box = element.getBoundingClientRect();
      const left = Math.max(0, Math.floor((box.left - 1) * scaleX));
      const right = Math.min(width, Math.ceil((box.right + 1) * scaleX));
      const top = Math.max(0, Math.floor((box.top - 1) * scaleY));
      const bottom = Math.min(height, Math.ceil((box.bottom + 1) * scaleY));
      if (box.width < 8 || box.height < 8 || right <= left || bottom <= top) continue;

      let size = radii.get(element);
      if (!size || size.width !== box.width || size.height !== box.height) {
        size = { width: box.width, height: box.height, radii: measureRadii(element, box) };
        radii.set(element, size);
      }
      gl.uniform4f(pane, box.left + box.width / 2, box.top + box.height / 2, box.width / 2, box.height / 2);
      gl.uniform2fv(radius, size.radii);
      gl.scissor(left, height - bottom, right - left, bottom - top);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
  }

  return { target: sceneTarget, panes, resize, paint };
}
