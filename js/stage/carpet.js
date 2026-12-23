// Килимът: шарка от възли, дебел косъм, ресни и мръсен слой, който се изтегля ивица по ивица.
// Чистото се смята направо от докъдето е стигнал екстракторът, без помощни текстури за рисуване,
// затова работи еднакво на телефон и на компютър.
import * as THREE from '../../vendor/three/three.module.min.js';
import { KNOTS, weave } from './knots.js';
import { LANES } from './sweep.js';

export const RUG = { w: 1.6, h: 2.24, thick: 0.034, fringe: 0.13 };
export const TILT = 0.7; // наклон на пода спрямо погледа: все едно гледаме килима отгоре
export const TURN = 0.075;

const COMMON = /* glsl */ `
  precision highp float;
  const vec2 SIZE = vec2(${RUG.w.toFixed(3)}, ${RUG.h.toFixed(3)});
  const float LANES = ${LANES}.0;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
  // стойност за ивица: сравнения вместо масив, за да върви и на стари телефони
  float pick(vec4 a, float b, float i) { return i < 0.5 ? a.x : i < 1.5 ? a.y : i < 2.5 ? a.z : i < 3.5 ? a.w : b; }
  // светлината от прозореца пада на пода като четири стъкла
  float panes(vec2 p) {
    p.x += p.y * 0.20 + 0.10; p.y -= 0.26;
    vec2 a = abs(p), h = vec2(0.60, 0.92);
    vec2 e = smoothstep(h + 0.07, h - 0.07, a), m = smoothstep(0.012, 0.075, a);
    return e.x * e.y * m.x * m.y;
  }
`;

// Мръсотията се смята веднъж: R прах и сивота, G петно с тъмен ръб, B кални лапи, A трохи
const DIRT_FRAG = /* glsl */ `
  varying vec2 vUv;
  ${COMMON}
  float ell(vec2 p, vec2 c, vec2 r, float a) {
    p -= c; float s = sin(a), k = cos(a); p = vec2(k * p.x + s * p.y, -s * p.x + k * p.y);
    return length(p / r) - 1.0;
  }
  // лапа с четири пръста, гледа нагоре
  float paw(vec2 p, vec2 at, float turn) {
    p -= at; float s = sin(turn), k = cos(turn); p = vec2(k * p.x + s * p.y, -s * p.x + k * p.y);
    float d = ell(p, vec2(0.0, -0.012), vec2(0.040, 0.033), 0.0);
    d = min(d, ell(p, vec2(-0.043, 0.022), vec2(0.0135, 0.0200), 0.45));
    d = min(d, ell(p, vec2(-0.016, 0.046), vec2(0.0140, 0.0215), 0.12));
    d = min(d, ell(p, vec2(0.016, 0.046), vec2(0.0140, 0.0215), -0.12));
    d = min(d, ell(p, vec2(0.043, 0.022), vec2(0.0135, 0.0200), -0.45));
    return d;
  }
  void main() {
    vec2 p = (vUv - 0.5) * SIZE;
    float grime = fbm(p * 2.1 + 3.7) * 0.72 + fbm(p * 7.5 - 1.3) * 0.42;
    // най-мръсно е там, където се върви
    float walk = exp(-pow((p.x + 0.05 + sin(p.y * 1.7) * 0.10) / 0.44, 2.0));
    grime = clamp(grime * 0.92 + walk * 0.26 - 0.02, 0.0, 1.0);

    float warp = (fbm(p * 5.0 + 9.0) - 0.5) * 0.34;
    float d = length((p - vec2(0.33, 0.34)) * vec2(1.0, 1.12)) + warp * 0.34;
    float blot = smoothstep(0.27, 0.235, d) * (0.52 + 0.48 * smoothstep(0.10, 0.245, d));
    d = length(p - vec2(0.52, 0.02)) + warp * 0.10;
    blot = max(blot, smoothstep(0.062, 0.045, d) * 0.85);
    d = length(p - vec2(0.12, 0.62)) + warp * 0.08;
    blot = max(blot, smoothstep(0.044, 0.030, d) * 0.8);
    d = length((p - vec2(-0.47, 0.72)) * vec2(1.0, 0.8)) + warp * 0.26;
    blot = max(blot, smoothstep(0.17, 0.10, d) * 0.46);

    float paws = 1.0;
    vec2 at = vec2(-0.62, -0.94); float dir = -0.62;
    for (int i = 0; i < 7; i++) {
      float side = mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0;
      vec2 fwd = vec2(-sin(dir), cos(dir));
      paws = min(paws, paw(p, at + vec2(fwd.y, -fwd.x) * side * 0.062, dir + side * 0.10));
      at += fwd * 0.205; dir += 0.045;
    }
    float mud = smoothstep(0.14, -0.16, paws + (noise(p * 46.0) - 0.5) * 0.55) * (0.62 + 0.38 * noise(p * 21.0));

    float crumbs = 0.0;
    for (int i = 0; i < 2; i++) {
      float k = 15.0 + float(i) * 12.0; vec2 g = p * k, id = floor(g), f = fract(g) - 0.5;
      vec2 o = (vec2(hash(id + 2.1), hash(id + 8.4)) - 0.5) * 0.6;
      crumbs = max(crumbs, step(0.80, hash(id + 5.0)) * smoothstep(0.17, 0.08, length((f - o) * vec2(1.0, 1.0 + hash(id)))));
    }
    gl_FragColor = vec4(grime, clamp(blot, 0.0, 1.0), clamp(mud, 0.0, 1.0), crumbs);
  }
`;

const RUG_VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vN, vV; varying vec2 vP;
  float lift(vec2 p) {
    return 0.0065 * sin(p.x * 3.1 + 0.6) * cos(p.y * 2.3 - 0.4) + 0.0035 * sin(p.x * 6.3 + p.y * 4.1);
  }
  void main() {
    vUv = uv; vP = position.xy;
    vec3 p = position; float e = 0.02;
    p.z += lift(p.xy);
    vec3 n = normalize(vec3(lift(p.xy - vec2(e, 0.0)) - lift(p.xy + vec2(e, 0.0)), lift(p.xy - vec2(0.0, e)) - lift(p.xy + vec2(0.0, e)), 2.0 * e));
    vN = n;
    vV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const RUG_FRAG = /* glsl */ `
  varying vec2 vUv; varying vec3 vN, vV; varying vec2 vP;
  uniform sampler2D uKnots, uDirt, uFibre;
  uniform vec4 uFrontA, uWetA; uniform float uFrontB, uWetB, uKeep, uShow, uGleam;
  uniform vec4 uTool; // x, y в единици на килима, височина, видимост
  ${COMMON}
  void main() {
    const vec2 COUNT = vec2(${KNOTS.x}.0, ${KNOTS.y}.0);
    vec4 fib = texture2D(uFibre, vUv * vec2(7.0, 9.8));
    vec4 fine = texture2D(uFibre, vUv * vec2(17.0, 15.0) + 0.37);
    vec4 dirt = texture2D(uDirt, vUv);
    vec2 g = vUv * COUNT, dg = fwidth(g);
    // цветовете се срещат с вълнен, а не с изрязан ръб
    vec2 fuzz = g + (vec2(fine.r, fine.g) - 0.5) * 0.62;
    vec2 seam = floor(fuzz + 0.5);
    vec3 dye = texture2D(uKnots, (seam + clamp((fuzz - seam) / max(dg, vec2(0.16)), -0.5, 0.5)) / COUNT).rgb;
    // във всяко квадратче от шарката има по четири снопчета косъм
    vec2 g2 = g * 2.0, id = floor(g2), f = fract(g2) - 0.5;
    float r1 = hash(id + 0.5), r2 = hash(id + 41.5);
    float close = clamp(1.3 - max(dg.x, dg.y) * 3.2, 0.0, 1.0); // отдалеч снопчетата се сливат

    // ивицата, в която сме; границата между две ивици е леко накъсана
    float lx = vUv.x * LANES + (fib.b - 0.5) * 0.07 + (fib.a - 0.5) * 0.06;
    float lane = clamp(floor(lx), 0.0, LANES - 1.0);
    float front = pick(uFrontA, uFrontB, lane);
    float clean = smoothstep(-0.003, 0.010, vUv.y - front + (fine.r - 0.5) * 0.010) * uKeep;
    float wet = pick(uWetA, uWetB, lane) * clean;

    // косъм: всеки възел е отделно снопче с тъмно около него
    vec2 lean = vec2((r1 - 0.5) * 0.55, (r2 - 0.5) * 0.50 - 0.10);
    float tuft = 1.0 - smoothstep(0.05, 0.72, length((f - lean) * vec2(1.0, 0.85)));
    float raised = mix(0.42, 1.0, clean); // мръсният косъм е сплъстен
    float pile = 1.0 + ((tuft - 0.42) * 0.55 * raised + (r2 - 0.5) * 0.16) * close + (fine.r - 0.5) * 0.36 + (fib.g - 0.5) * 0.16 + (fib.a - 0.5) * 0.14;

    // следите от екстрактора: косъмът лежи на различна страна във всяка ивица
    float across = fract(lx) - 0.5;
    float nap = (mod(lane, 2.0) < 0.5 ? 1.0 : -1.0) * 0.045 + across * 0.17;
    pile *= 1.0 + nap * clean;

    vec3 fresh = dye * pile;
    fresh = mix(fresh, fresh * fresh * 1.05, 0.16);

    float grey = dot(dye, vec3(0.30, 0.55, 0.15));
    float cover = 0.56 + 0.40 * dirt.r;
    vec3 dull = mix(dye, vec3(grey), 0.60) * vec3(0.80, 0.72, 0.60);
    dull = mix(dull, vec3(0.490, 0.428, 0.335), cover * 0.66);
    dull *= 1.02 - 0.24 * dirt.r + 0.12 * fib.a;
    dull = mix(dull, vec3(0.130, 0.080, 0.045) * (0.8 + 0.5 * fib.a), dirt.g * 0.80);
    dull = mix(dull, vec3(0.105, 0.072, 0.045), dirt.b * 0.86);
    dull *= pile;
    dull = mix(dull, vec3(0.62, 0.54, 0.40), dirt.a * 0.62);

    vec3 col = mix(dull, fresh, clean);

    // влажно: по-наситено и с блясък, после изсъхва
    vec3 n = normalize(vN + vec3((fine.r - 0.5) * 0.35, (fine.g - 0.5) * 0.35, 0.0));
    vec3 v = normalize(vV), l = normalize(vec3(-0.42, 0.55, 0.72));
    float gloss = pow(max(dot(n, normalize(l + v)), 0.0), 26.0);
    col *= 1.0 - 0.20 * wet;
    col += vec3(0.80, 0.88, 1.0) * gloss * wet * 0.20;

    // светлина: топли стъкла върху хладен полумрак
    float sun = panes(vP);
    float shade = 0.60 + 0.34 * dot(normalize(vN), l);
    vec3 light = vec3(0.76, 0.80, 0.90) * shade + vec3(0.44, 0.38, 0.28) * sun * (0.75 + 0.25 * clean);
    col *= light;
    col += vec3(0.10, 0.15, 0.34) * pow(1.0 - max(dot(normalize(vN), v), 0.0), 3.0) * 0.6 * clean;
    // лъч, който минава по чистия килим накрая
    float beam = vUv.x * 0.8 + vUv.y - uGleam;
    col += vec3(1.0, 0.93, 0.74) * exp(-beam * beam * 60.0) * 0.26 * clean;

    // сянка на екстрактора
    vec2 off = vP - uTool.xy - vec2(0.05, -0.16) - uTool.z * vec2(0.5, -0.4);
    float blob = length(max(abs(off) - vec2(0.09, 0.13), 0.0));
    col *= 1.0 - 0.52 * uTool.w * smoothstep(0.10 + uTool.z * 0.5, 0.0, blob) * (1.0 - uTool.z * 1.6);

    // ръбът потъва леко към пода
    vec2 rim = (SIZE * 0.5 - abs(vP));
    col *= mix(0.62, 1.0, smoothstep(0.0, 0.022, min(rim.x, rim.y)));
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, uShow);
  }
`;

const FRINGE_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform vec4 uFrontA; uniform float uFrontB, uKeep, uShow, uEnd;
  ${COMMON}
  void main() {
    float t = 1.0 - vUv.y;
    float c = vUv.x * 44.0, id = floor(c), f = fract(c) - 0.5;
    float r = hash(vec2(id, uEnd * 7.0 + 1.5)), q = hash(vec2(id, uEnd * 3.0 + 9.5));
    float sway = (r - 0.5) * 0.85 * t * t + sin(t * 5.0 + q * 20.0) * 0.07 * t;
    float w = mix(0.30, 0.20, t) + 0.13 * exp(-pow((t - 0.17) / 0.055, 2.0)) + 0.10 * smoothstep(0.62, 0.95, t);
    float d = abs(f - sway);
    float a = smoothstep(w, w - 0.13, d) * smoothstep(0.74 + 0.26 * q, 0.68 + 0.26 * q, t);
    float lane = clamp(floor(vUv.x * LANES), 0.0, LANES - 1.0);
    float clean = step(pick(uFrontA, uFrontB, lane), uEnd > 0.5 ? 0.97 : 0.02) * uKeep;
    float cord = (0.78 + 0.22 * sin(t * 44.0 + f * 9.0)) * (1.0 - 0.55 * smoothstep(0.0, w, d));
    vec3 col = mix(vec3(0.40, 0.35, 0.27), vec3(0.93, 0.87, 0.74), clean) * cord * (0.86 + 0.24 * r) * 0.92;
    gl_FragColor = vec4(col, a * uShow);
  }
`;

const FLOOR_FRAG = /* glsl */ `
  varying vec2 vP;
  uniform sampler2D uFibre; uniform float uShow, uFadeY, uWarm;
  ${COMMON}
  void main() {
    // тъмни дъски, които водят погледа към килима
    float bx = vP.x / 0.47 + 0.21, board = floor(bx), fx = fract(bx);
    float along = fract(vP.y / 3.1 + hash(vec2(board, 4.0)) * 5.0);
    float gap = smoothstep(0.0, 0.016, min(fx, 1.0 - fx)) * smoothstep(0.0, 0.003, min(along, 1.0 - along));
    vec4 grain = texture2D(uFibre, vec2(vP.x * 1.9 + board * 0.37, vP.y * 0.16 + board * 0.11));
    float tone = 0.5 + (hash(vec2(board, 9.0)) - 0.5) * 0.7 + (grain.g - 0.5) * 0.8 + (grain.r - 0.5) * 0.22;
    vec3 wood = mix(vec3(0.012, 0.038, 0.135), vec3(0.036, 0.090, 0.280), tone) * mix(0.30, 1.0, gap);
    vec2 q = vP / vec2(1.95, 2.35);
    float pool = exp(-dot(q, q) * 1.15);
    float sun = panes(vP);
    vec3 col = wood * (0.35 + 1.25 * pool) + vec3(0.30, 0.24, 0.15) * sun * (0.55 + 0.45 * tone) * gap * uWarm;
    // сянка под килима
    vec2 b = abs(vP - vec2(0.035, -0.045)) - SIZE * 0.5;
    float d = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
    col *= 1.0 - 0.82 * exp(-max(d, 0.0) * 11.0);
    float mask = exp(-pow(dot(q, q), 1.5) * 0.62) * smoothstep(0.0, uFadeY, gl_FragCoord.y);
    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(col, mask * uShow);
  }
`;

// Малка повтаряща се текстура с влакна: R ситно, G и B по-едро, A петнисто
function fibreTexture() {
  const N = 128;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const layer = (cell, stretch) => {
    const n = N / cell;
    const m = N / (cell * stretch);
    const grid = Float32Array.from({ length: n * m }, rnd);
    return (x, y) => {
      const gx = x / cell;
      const gy = y / (cell * stretch);
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const s = (t) => t * t * (3 - 2 * t);
      const fx = s(gx - ix);
      const fy = s(gy - iy);
      const at = (a, b) => grid[((b + m) % m) * n + ((a + n) % n)];
      return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
    };
  };
  const a = layer(1, 2);
  const b = layer(4, 2);
  const c = layer(8, 1);
  const d = layer(16, 1);
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) data.set([a(x, y), b(x, y) * 0.6 + a(y, x) * 0.4, c(x, y), d(x, y) * 0.65 + c(y, x) * 0.35].map((v) => v * 255), (y * N + x) * 4);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function bakeDirt(renderer, size) {
  const target = new THREE.WebGLRenderTarget(size, Math.round((size * RUG.h) / RUG.w), {
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: DIRT_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(new THREE.Scene().add(quad), new THREE.Camera());
  renderer.setRenderTarget(prev);
  quad.geometry.dispose();
  material.dispose();
  return target;
}

export function createCarpet(renderer, { dirtSize = 768 } = {}) {
  const root = new THREE.Group();
  root.rotation.set(-TILT, 0, TURN);

  const knots = new THREE.DataTexture(weave(), KNOTS.x, KNOTS.y);
  knots.magFilter = THREE.LinearFilter;
  knots.minFilter = THREE.LinearMipmapLinearFilter;
  knots.generateMipmaps = true;
  knots.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  knots.needsUpdate = true;
  const fibre = fibreTexture();
  const dirt = bakeDirt(renderer, dirtSize);
  dirt.texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const shared = {
    uFrontA: { value: new THREE.Vector4(1.02, 1.02, 1.02, 1.02) },
    uFrontB: { value: 1.02 },
    uWetA: { value: new THREE.Vector4() },
    uWetB: { value: 0 },
    uKeep: { value: 1 },
    uShow: { value: 1 },
    uFibre: { value: fibre },
  };
  const rugU = {
    ...shared,
    uKnots: { value: knots },
    uDirt: { value: dirt.texture },
    uTool: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGleam: { value: -1 },
  };
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(RUG.w, RUG.h, 32, 44),
    new THREE.ShaderMaterial({ vertexShader: RUG_VERT, fragmentShader: RUG_FRAG, uniforms: rugU, transparent: true, toneMapped: false }),
  );
  top.position.z = RUG.thick;
  top.renderOrder = 3;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(RUG.w - 0.004, RUG.h - 0.004, RUG.thick - 0.013),
    new THREE.MeshBasicMaterial({ color: '#050B24', toneMapped: false, transparent: true }),
  );
  body.position.z = (RUG.thick - 0.013) / 2;
  body.renderOrder = 2;

  const fringe = (end) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(RUG.w * 0.985, RUG.fringe),
      new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: FRINGE_FRAG,
        uniforms: { ...shared, uEnd: { value: end } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    // далечните ресни са обърнати: винаги започват от ръба на килима
    m.scale.y = end ? -1 : 1;
    m.position.set(0, (end ? 1 : -1) * (RUG.h / 2 + RUG.fringe / 2 - 0.004), 0.012);
    m.renderOrder = 1;
    return m;
  };

  const floorU = { uFibre: shared.uFibre, uShow: shared.uShow, uFadeY: { value: 90 }, uWarm: { value: 1 } };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 9),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: FLOOR_FRAG,
      uniforms: floorU,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  floor.position.z = -0.002;
  floor.renderOrder = 0;
  root.add(floor, fringe(0), fringe(1), body, top);

  const wet = new Float32Array(LANES);
  return {
    root,
    textures: [knots, fibre],
    uniforms: rugU,
    floor: floorU,
    // sweep: докъде е стигнал екстракторът във всяка ивица и къде е самият той
    update(dt, sweep) {
      const F = sweep.fronts;
      for (let i = 0; i < LANES; i++) {
        const busy = sweep.tool.pulling && sweep.tool.lane === i;
        wet[i] = busy ? 1 : Math.max(0, wet[i] - dt / 2.4);
      }
      // 1 и 0 са ръбовете на килима: малко отвъд тях, за да няма мръсна или чиста нишка по края
      const edge = (f) => (f >= 1 ? 1.03 : f <= 0 ? -0.03 : f);
      shared.uFrontA.value.set(edge(F[0]), edge(F[1]), edge(F[2]), edge(F[3]));
      shared.uFrontB.value = edge(F[4]);
      shared.uWetA.value.set(wet[0], wet[1], wet[2], wet[3]);
      shared.uWetB.value = wet[4];
      const t = sweep.tool;
      rugU.uTool.value.set((t.x - 0.5) * RUG.w, (t.y - 0.5) * RUG.h, t.lift, t.on);
      body.material.opacity = shared.uShow.value;
      return wet.some((v) => v > 0);
    },
    dispose() {
      knots.dispose();
      fibre.dispose();
      dirt.dispose();
    },
  };
}
