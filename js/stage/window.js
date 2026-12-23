// Прозорецът от логото: рамка, мръсно стъкло, което се чисти, и гледката зад него.
import * as THREE from '../../vendor/three/three.module.min.js';
import { WINDOW, UNIT } from './shapes.js';

export const GLASS = { w: WINDOW.w / UNIT, h: WINDOW.h / UNIT, z: 0.03 };
const GAP_X = WINDOW.gapX / UNIT;
const GAP_Y = WINDOW.gapY / UNIT;

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

// Мръсотията се изчислява веднъж в текстура: R прах, G стекли се капки, B петна, A зърно
const DIRT_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 p = vUv;
    float film = fbm(p * 3.2 + 4.0) * 0.75 + fbm(p * 9.0 - 2.0) * 0.45;
    vec2 pane = abs(fract(p * 2.0) - 0.5) * 2.0;
    float edge = pow(max(pane.x, pane.y), 5.0);
    film = clamp(film * 0.95 + edge * 0.34 - 0.06, 0.0, 1.0);

    float drip = 0.0;
    for (int i = 0; i < 3; i++) {
      float k = 13.0 + float(i) * 17.0;
      float x = p.x * k + noise(vec2(p.x * k * 0.35, p.y * 2.2 + float(i) * 7.0)) * 0.7;
      float id = floor(x);
      float start = hash(vec2(id, float(i) + 1.7));
      float len = 0.15 + 0.6 * hash(vec2(id, float(i) + 9.1));
      float y = fract(p.y * 1.0 + start);
      float body = smoothstep(0.0, 0.02, y) * smoothstep(len, len * 0.35, y);
      float w = abs(fract(x) - 0.5) * 2.0;
      float on = step(0.62, hash(vec2(id * 1.7, float(i) + 3.3)));
      drip += on * body * smoothstep(0.42, 0.05, w) * (0.55 - float(i) * 0.12);
      drip += on * smoothstep(0.018, 0.0, length((vec2(fract(x) - 0.5, y * k * 0.55)) / k)) * 0.8;
    }

    float spots = 0.0;
    for (int i = 0; i < 2; i++) {
      float k = 9.0 + float(i) * 14.0;
      vec2 g = p * k; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
      vec2 o = vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5;
      float r = 0.08 + 0.24 * hash(id + 1.3);
      vec2 e = f - o * 0.45;
      float d = length(e * vec2(1.0, 0.86)) + (noise(p * k * 3.0) - 0.5) * 0.09;
      float ring = smoothstep(r, r - 0.07, d) * (0.18 + 0.82 * smoothstep(r * 0.35, r, d));
      spots += ring * step(0.66, hash(id + 5.5)) * (0.7 - float(i) * 0.25);
    }
    // следи от стара кърпа
    vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * p;
    float smear = smoothstep(0.52, 0.78, fbm(vec2(q.x * 2.4, q.y * 17.0) + 3.0));
    film = clamp(film - smear * 0.20, 0.0, 1.0);
    gl_FragColor = vec4(film, clamp(drip, 0.0, 1.0), clamp(spots, 0.0, 1.0), noise(p * 190.0) * 0.6 + noise(p * 90.0 + 5.0) * 0.4);
  }
`;

const STROKE_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv;
  uniform vec2 uA, uB, uAspect; uniform float uR;
  ${NOISE}
  void main() {
    vec2 p = vUv * uAspect, a = uA * uAspect, b = uB * uAspect;
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
    float d = length(pa - ba * h);
    float wob = (noise(vUv * 46.0) - 0.5) * 0.018 + (noise(vUv * 160.0) - 0.5) * 0.006;
    float m = 1.0 - smoothstep(uR * 0.9, uR, d + wob);
    gl_FragColor = vec4(m, m, 0.0, 1.0);
  }
`;

const GLASS_VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vP;
  void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const GLASS_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv; varying vec3 vP;
  uniform sampler2D uMask, uDirt, uCity;
  uniform vec3 uCam; uniform vec4 uPane; uniform vec2 uLight, uTexel;
  uniform float uTime, uGlow, uKeep, uLit, uPix, uOn[4];
  ${NOISE}

  vec3 sky(float e) {
    vec3 horizon = vec3(1.0, 0.885, 0.655), mid = vec3(0.70, 0.80, 0.965), top = vec3(0.13, 0.31, 0.83);
    return mix(mix(horizon, mid, smoothstep(0.06, 0.50, e)), top, smoothstep(0.34, 0.92, e));
  }
  float ridge(float x, float s) { return sin(x * 1.3 + s) * 0.5 + sin(x * 2.9 + s * 2.1) * 0.27 + sin(x * 6.7 + s * 3.7) * 0.12 + sin(x * 15.0 + s) * 0.045; }

  // Гледка с истинска дълбочина: всеки пласт е на различно разстояние зад стъклото
  vec3 view(vec2 p, vec2 d, float blur) {
    float soft = 0.004 + blur * 0.17;
    vec2 s = p + d * 10.0;
    float e = s.y * 0.20 + 0.34;
    vec3 col = sky(e);
    vec2 sun = (p + d * 9.0) * 0.21 - vec2(0.205, 0.040);
    float sd = length(sun);
    col = mix(col, vec3(1.0, 0.90, 0.655), 0.80 * exp(-sd * (5.4 - blur * 2.0)));
    col = mix(col, vec3(1.0, 0.965, 0.84), 0.75 * exp(-sd * 15.0));
    col = mix(col, vec3(1.0, 0.992, 0.955), smoothstep(0.036 + blur * 0.06, 0.031 - blur * 0.03, sd));
    vec2 c = p + d * 9.5;
    float cl = fbm(vec2(c.x * 0.55 + uTime * 0.006, c.y * 2.1)) ;
    col = mix(col, vec3(1.0, 0.985, 0.96), smoothstep(0.52, 0.82, cl) * 0.55 * smoothstep(0.1, 0.5, e) * (1.0 - blur * 0.6));

    vec2 q = p + d * 7.0;
    float h1 = -0.36 + 0.34 * ridge(q.x * 0.62, 1.7);
    col = mix(col, mix(vec3(0.74, 0.80, 0.94), vec3(0.60, 0.71, 0.94), clamp((h1 - q.y) * 0.8, 0.0, 1.0)), smoothstep(-soft, soft, (h1 - q.y) * 0.6));
    q = p + d * 5.2;
    float h2 = -0.56 + 0.26 * ridge(q.x * 0.85 + 2.0, 4.4);
    col = mix(col, mix(vec3(0.66, 0.745, 0.93), vec3(0.45, 0.58, 0.89), clamp((q.y + 1.2) * 0.8, 0.0, 1.0)), smoothstep(-soft, soft, (h2 - q.y) * 0.8));

    // размазът идва от по-малките копия на текстурата; uPix пази острия детайл според размера на екрана
    float soften = blur * 6.0;
    vec2 uf = (p + d * 3.2 - vec2(0.235, -0.285)) / vec2(3.7, 1.85) + 0.5;
    vec4 f = textureLod(uCity, uf, max(soften, log2(max(553.0 / uPix, 1.0))));
    float baseMist = smoothstep(0.56, 0.27, uf.y);
    vec3 far = mix(vec3(0.20, 0.325, 0.70), vec3(0.86, 0.835, 0.83), baseMist * 0.86);
    col = mix(col, far, f.r);
    col = mix(col, vec3(1.0, 0.87, 0.58), smoothstep(0.25, 0.5, f.b) * (1.0 - smoothstep(0.55, 0.8, f.b)) * f.r * 0.85 * (1.0 - f.g));

    vec2 un = (p + d * 1.5 - vec2(0.03, -0.375)) / vec2(1.96, 0.98) + 0.5;
    vec4 n = textureLod(uCity, un, max(soften, log2(max(1045.0 / uPix, 1.0))));
    vec3 near = mix(vec3(0.022, 0.066, 0.235), vec3(0.060, 0.150, 0.43), smoothstep(0.06, 0.36, un.y));
    col = mix(col, near, n.g);
    col = mix(col, vec3(1.0, 0.82, 0.46), smoothstep(0.55, 0.9, n.b) * n.g);
    return col;
  }

  void main() {
    vec3 ray = normalize(vP - uCam);
    vec2 d = ray.xy / max(-ray.z, 0.05);

    vec4 m = texture2D(uMask, vUv);
    float pane = vUv.x < 0.5 ? (vUv.y > 0.5 ? uOn[0] : uOn[2]) : (vUv.y > 0.5 ? uOn[1] : uOn[3]);
    float clean = max(m.r * uKeep, pane);
    float wet = m.g * uKeep;
    vec4 dirt = texture2D(uDirt, vUv);

    // мръсен слой с дебелина: по ръба на изчистеното остава пяна
    float gx = texture2D(uMask, vUv + vec2(uTexel.x, 0.0)).r - texture2D(uMask, vUv - vec2(uTexel.x, 0.0)).r;
    float gy = texture2D(uMask, vUv + vec2(0.0, uTexel.y)).r - texture2D(uMask, vUv - vec2(0.0, uTexel.y)).r;
    float suds = clamp(length(vec2(gx, gy)) * 1.5, 0.0, 1.0) * uKeep * (1.0 - pane);

    float film = clamp(dirt.r * 0.9 + 0.2 + dirt.b * 0.26 - dirt.g * 0.22, 0.0, 1.0);
    float amount = film * (1.0 - clean);

    vec2 jitter = (vec2(dirt.a, noise(vUv * 170.0 + 31.0)) - 0.5) * 0.013 * amount;
    vec2 ripple = vec2(noise(vUv * 26.0 + uTime * 0.7), noise(vUv * 26.0 - uTime * 0.6 + 9.0)) - 0.5;
    vec2 lens = jitter + vec2(gx, gy) * 0.05;
    // водата само потрепва: далечните неща се местят малко, за да не се кривят слънцето и колоните
    vec2 water = ripple * 0.015 * wet * clean;
    vec3 scene = view(vP.xy + lens + water, d + lens * 0.4 + water * 0.15, amount * 0.92);

    float luma = dot(scene, vec3(0.3, 0.59, 0.11));
    vec3 grime = mix(vec3(0.150, 0.142, 0.130), vec3(0.560, 0.520, 0.435), clamp(luma * 0.74 + (dirt.a - 0.5) * 0.16, 0.0, 1.0));
    grime *= 0.80 + 0.30 * dirt.r - dirt.g * 0.20 + dirt.b * 0.10;
    vec3 col = mix(scene, grime, clamp(amount * 1.12, 0.0, 0.94));

    // пяна и мокър блясък
    float bub = smoothstep(0.35, 0.9, noise(vUv * 150.0) * 0.7 + dirt.a * 0.5);
    col = mix(col, vec3(0.93, 0.96, 1.0), suds * (0.25 + 0.6 * bub));
    col += vec3(0.86, 0.92, 1.0) * wet * clean * smoothstep(0.60, 0.92, noise(vec2(vUv.x * 95.0, vUv.y * 9.0 + uTime * 0.9)) * 0.7 + dirt.a * 0.3) * 0.12;

    // отблясък от светлината, която следва посетителя, и диагонална лента по чистото стъкло
    float spot = exp(-dot(vUv - uLight, vUv - uLight) * 14.0);
    col += vec3(1.0, 0.95, 0.85) * spot * (0.05 + 0.13 * amount * dirt.a);
    float band = vUv.x * 0.9 + vUv.y * 0.55 + uCam.x * 0.14;
    float shine = smoothstep(0.50, 0.53, band) * smoothstep(0.66, 0.60, band) + 0.6 * smoothstep(0.70, 0.71, band) * smoothstep(0.75, 0.735, band);
    col += vec3(0.95, 0.98, 1.0) * shine * 0.085 * (0.25 + 0.75 * clean);

    // засенчване до рамката
    vec2 pc = abs(fract(vUv * 2.0) - 0.5) * 2.0;
    col *= 1.0 - 0.20 * smoothstep(0.82, 1.0, max(pc.x, pc.y)) * uLit;

    // отдалеч стъклата светят в бяло като в логото
    vec3 lamp = mix(vec3(0.985, 0.955, 0.875), vec3(1.0), clean) * (0.90 + 0.10 * dirt.r);
    col = mix(col, lamp, uGlow);
    // при зареждане стъклата светват едно по едно
    float lit = vUv.x < 0.5 ? (vUv.y > 0.5 ? uPane.x : uPane.z) : (vUv.y > 0.5 ? uPane.y : uPane.w);
    col = mix(vec3(0.012, 0.035, 0.115), col, lit);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const HALO_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv; uniform vec2 uHalf, uSize; uniform float uPower, uCool; uniform vec3 uColor;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec2 q = abs((vUv - 0.5) * uSize) - uHalf;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    d = max(d, 0.0);
    vec3 warm = uColor * (exp(-d * 8.5) * 0.40 + exp(-d * 3.4) * 0.16 * (1.0 - uCool));
    vec3 cool = vec3(0.030, 0.135, 0.60) * exp(-d * 2.3) * 0.46 * uCool;
    vec2 e = smoothstep(vec2(0.5), vec2(0.26), abs(vUv - 0.5));
    vec3 c = (warm + cool) * uPower * e.x * e.y;
    c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.002, c.b + c.r);
    gl_FragColor = vec4(max(c, 0.0), 1.0);
  }
`;

function bar(w, h, depth, bevel, material) {
  // профил със скосени ръбове, за да хваща светлина
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2);
  s.lineTo(w / 2, -h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(-w / 2, h / 2);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });
  return new THREE.Mesh(g, material);
}

// Ромбът на кръстачката: горе вляво е светъл, долу вдясно е тъмен, както в разделителите на страницата
const FACETS = ['#f0ddae', '#c2a569', '#a98a4d', '#7d6432'].map((hex) => new THREE.Color(hex));

function gemGeometry() {
  const g = new THREE.OctahedronGeometry(1, 0);
  const at = g.attributes.position;
  const tones = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 3) {
    const right = at.getX(i) + at.getX(i + 1) + at.getX(i + 2) > 0;
    const low = at.getY(i) + at.getY(i + 1) + at.getY(i + 2) < 0;
    const tone = FACETS[(low ? 2 : 0) + (right ? 1 : 0)];
    for (let j = 0; j < 3; j++) tone.toArray(tones, (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tones, 3));
  return g;
}

function outerFrame(material) {
  const t = 0.082;
  const o = new THREE.Shape();
  const W = GLASS.w / 2;
  const H = GLASS.h / 2;
  o.moveTo(-W - t, -H - t);
  o.lineTo(W + t, -H - t);
  o.lineTo(W + t, H + t);
  o.lineTo(-W - t, H + t);
  o.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-W, -H);
  hole.lineTo(-W, H);
  hole.lineTo(W, H);
  hole.lineTo(W, -H);
  hole.closePath();
  o.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(o, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.026,
    bevelOffset: -0.013,
    bevelSegments: 3,
  });
  return new THREE.Mesh(g, material);
}

export function createWindow(renderer, mat, cityTexture, { maskSize = 512, dirtSize = 1024 } = {}) {
  const root = new THREE.Group();

  // --- помощна сцена за рисуване в текстури
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  const passScene = new THREE.Scene();
  passScene.add(quad);
  const passCam = new THREE.Camera();
  const pass = (material, target) => {
    const prev = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(passScene, passCam);
    renderer.setRenderTarget(prev);
    renderer.autoClear = auto;
  };
  const pm = (fragmentShader, uniforms = {}, extra = {}) =>
    new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });

  const rt = (size, o = {}) => new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, ...o });
  const dirt = rt(dirtSize, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const dirtPass = pm(DIRT_FRAG);
  pass(dirtPass, dirt);
  dirtPass.dispose();

  const mask = rt(maskSize);
  const clear = () => {
    const prev = renderer.getRenderTarget();
    const color = new THREE.Color();
    renderer.getClearColor(color);
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(mask);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    renderer.setRenderTarget(prev);
    renderer.setClearColor(color, alpha);
  };
  clear();

  const stroke = pm(
    STROKE_FRAG,
    { uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uR: { value: 0.16 }, uAspect: { value: new THREE.Vector2(GLASS.w, GLASS.h) } },
    { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor },
  );
  const dry = pm('uniform float uK; void main(){ gl_FragColor = vec4(0.0, uK, 0.0, 0.0); }', { uK: { value: 0 } }, {
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.ReverseSubtractEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });

  // --- стъкло
  cityTexture.colorSpace = THREE.NoColorSpace;
  cityTexture.generateMipmaps = true;
  cityTexture.minFilter = THREE.LinearMipmapLinearFilter;
  cityTexture.wrapS = THREE.ClampToEdgeWrapping;
  cityTexture.wrapT = THREE.ClampToEdgeWrapping;

  const uniforms = {
    uMask: { value: mask.texture },
    uDirt: { value: dirt.texture },
    uCity: { value: cityTexture },
    uCam: { value: new THREE.Vector3(0, 0, 10) },
    uPane: { value: new THREE.Vector4(1, 1, 1, 1) },
    uLight: { value: new THREE.Vector2(0.7, 0.8) },
    uTexel: { value: new THREE.Vector2(1.5 / maskSize, 1.5 / maskSize) },
    uTime: { value: 0 },
    uGlow: { value: 1 },
    uKeep: { value: 1 },
    uLit: { value: 1 },
    uPix: { value: 600 },
    uOn: { value: [0, 0, 0, 0] },
  };
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(GLASS.w, GLASS.h),
    new THREE.ShaderMaterial({ vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG, uniforms, toneMapped: false }),
  );
  glass.position.z = GLASS.z;
  root.add(glass);

  // --- рамка, кръст и диамант
  const frame = outerFrame(mat.lacquer);
  frame.position.z = 0.01;
  root.add(frame);

  const vBar = bar(1, GLASS.h, 0.1, 0.02, mat.lacquer);
  const hBar = bar(GLASS.w, 1, 0.1, 0.02, mat.lacquer);
  vBar.position.z = hBar.position.z = GLASS.z + 0.004;
  root.add(vBar, hBar);

  const inlay = new THREE.Group();
  const strip = (w, h, x, y, z = 0.137) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.008), mat.goldLine);
    m.position.set(x, y, z);
    inlay.add(m);
    return m;
  };
  const e = 0.041;
  strip(GLASS.w + e * 2, 0.0065, 0, GLASS.h / 2 + e);
  strip(GLASS.w + e * 2, 0.0065, 0, -GLASS.h / 2 - e);
  strip(0.0065, GLASS.h + e * 2, -GLASS.w / 2 - e, 0);
  strip(0.0065, GLASS.h + e * 2, GLASS.w / 2 + e, 0);
  strip(0.0052, GLASS.h, 0, 0, 0.142);
  strip(GLASS.w, 0.0052, 0, 0, 0.142);
  root.add(inlay);

  const diamond = new THREE.Mesh(gemGeometry(), mat.goldFacet);
  diamond.scale.set(0.05, 0.062, 0.034);
  diamond.position.z = 0.15;
  root.add(diamond);

  // --- светлината, която излиза от прозореца
  const haloSize = new THREE.Vector2(4.4, 4.4);
  const haloU = {
    uHalf: { value: new THREE.Vector2(GLASS.w / 2, GLASS.h / 2) },
    uSize: { value: haloSize },
    uPower: { value: 0.4 },
    uCool: { value: 0 },
    uColor: { value: new THREE.Vector3(1.0, 0.76, 0.42) },
  };
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(haloSize.x, haloSize.y),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: HALO_FRAG,
      uniforms: haloU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  halo.position.z = 0.012;
  halo.renderOrder = 2;
  root.add(halo);

  let wetUntil = 0;

  // Отдалеч кръстът е дебел като в логото, отблизо изтънява и открива повече стъкло
  function setCloseness(k) {
    const gx = THREE.MathUtils.lerp(GAP_X, 0.072, k);
    const gy = THREE.MathUtils.lerp(GAP_Y, 0.072, k);
    vBar.scale.x = gx;
    hBar.scale.y = gy;
    diamond.visible = inlay.visible = k > 0.02;
    inlay.children.forEach((c) => (c.visible = k > 0.02));
  }

  return {
    root,
    glass,
    diamond,
    uniforms,
    halo: haloU,
    setCloseness,
    // координати в uv (0..1)
    wipe(ax, ay, bx, by, radius) {
      stroke.uniforms.uA.value.set(ax, ay);
      stroke.uniforms.uB.value.set(bx, by);
      stroke.uniforms.uR.value = radius;
      pass(stroke, mask);
      wetUntil = 2.4;
    },
    clear() {
      clear();
      uniforms.uKeep.value = 1;
      uniforms.uOn.value.fill(0);
    },
    update(dt, time, camera) {
      uniforms.uTime.value = time;
      root.worldToLocal(uniforms.uCam.value.copy(camera.position));
      uniforms.uCam.value.z -= GLASS.z;
      if (wetUntil > 0) {
        wetUntil -= dt;
        dry.uniforms.uK.value = Math.max(1 / 255, Math.min(0.05, dt * 0.6));
        pass(dry, mask);
      }
      return wetUntil > 0;
    },
    dispose() {
      mask.dispose();
      dirt.dispose();
    },
  };
}
