// Прозорецът от логото: рамка, две крила с по две стъкла и ромб за дръжка.
// Отдалеч стъклата светят в бяло като в знака. Отблизо крилата се отварят и камерата влиза в стаята.
import * as THREE from '../../vendor/three/three.module.min.js';
import { WINDOW, UNIT } from './shapes.js';

export const GLASS = { w: WINDOW.w / UNIT, h: WINDOW.h / UNIT, z: 0.03 };
const GAP_X = WINDOW.gapX / UNIT;
const GAP_Y = WINDOW.gapY / UNIT;
const { lerp } = THREE.MathUtils;

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const GLASS_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv;
  uniform vec4 uPane; uniform float uGlow;
  void main() {
    // при зареждане стъклата светват едно по едно
    float lit = vUv.x < 0.5 ? (vUv.y > 0.5 ? uPane.x : uPane.z) : (vUv.y > 0.5 ? uPane.y : uPane.w);
    vec3 lamp = vec3(0.985, 0.952, 0.868) * (0.93 + 0.07 * vUv.y);
    vec3 col = mix(vec3(0.012, 0.035, 0.115), lamp, lit);
    // отблизо остава само отблясък
    float band = vUv.x * 0.9 + vUv.y * 0.55;
    float shine = smoothstep(0.50, 0.53, band) * smoothstep(0.66, 0.60, band) + 0.6 * smoothstep(0.70, 0.71, band) * smoothstep(0.75, 0.735, band);
    gl_FragColor = vec4(mix(vec3(0.72, 0.80, 1.0), col, uGlow), mix(0.03 + 0.10 * shine, 1.0, uGlow));
  }
`;

const HALO_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv; uniform vec2 uHalf, uSize; uniform float uPower;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec2 q = abs((vUv - 0.5) * uSize) - uHalf;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    vec3 c = vec3(1.0, 0.76, 0.42) * (exp(-max(d, 0.0) * 8.5) * 0.40 + exp(-max(d, 0.0) * 3.4) * 0.16) * uPower;
    vec2 e = smoothstep(vec2(0.5), vec2(0.26), abs(vUv - 0.5));
    // в самия отвор няма ореол: оттам се гледа навътре
    c *= e.x * e.y * smoothstep(-0.01, 0.0, d);
    c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.002, c.r);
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

export function createWindow(mat) {
  const root = new THREE.Group();
  const W = GLASS.w;
  const H = GLASS.h;

  const frame = outerFrame(mat.lacquer);
  frame.position.z = 0.01;
  root.add(frame);

  const uniforms = { uPane: { value: new THREE.Vector4(1, 1, 1, 1) }, uGlow: { value: 1 } };
  const glassMaterial = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: GLASS_FRAG,
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  // златните линии и рейките по крилата се виждат само отблизо
  const details = [];
  const strip = (parent, w, h, x, y, z = 0.137) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.008), mat.goldLine);
    m.position.set(x, y, z);
    parent.add(m);
    details.push(m);
  };
  const e = 0.041;
  strip(root, W + e * 2, 0.0065, 0, H / 2 + e);
  strip(root, W + e * 2, 0.0065, 0, -H / 2 - e);
  strip(root, 0.0065, H + e * 2, -W / 2 - e, 0);
  strip(root, 0.0065, H + e * 2, W / 2 + e, 0);

  // --- крило: пантата е на външния ръб, side −1 е лявото, 1 е дясното
  const stiles = [];
  const rails = [];
  function sash(side) {
    const hinge = new THREE.Group();
    hinge.position.x = (side * W) / 2;
    const leaf = new THREE.Group();
    leaf.position.x = (-side * W) / 2;
    hinge.add(leaf);
    root.add(hinge);

    const pane = new THREE.PlaneGeometry(W / 2, H);
    const uv = pane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (side > 0 ? 0.5 : 0));
    const glass = new THREE.Mesh(pane, glassMaterial);
    glass.position.set((side * W) / 4, 0, GLASS.z);
    glass.renderOrder = 4;
    leaf.add(glass);

    const stile = bar(1, H, 0.1, 0.02, mat.lacquer);
    const rail = bar(W / 2, 1, 0.1, 0.02, mat.lacquer);
    stile.position.z = rail.position.z = GLASS.z + 0.004;
    rail.position.x = (side * W) / 4;
    leaf.add(stile, rail);
    stiles.push([stile, side]);
    rails.push(rail);
    for (const [w, h, x, y] of [[W / 2, 0.022, (side * W) / 4, H / 2 - 0.011], [W / 2, 0.022, (side * W) / 4, 0.011 - H / 2], [0.022, H, side * (W / 2 - 0.011), 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), mat.lacquer);
      m.position.set(x, y, GLASS.z + 0.03);
      leaf.add(m);
      details.push(m);
    }
    strip(leaf, W / 2, 0.0052, (side * W) / 4, 0, 0.142);
    return { hinge, leaf, side };
  }
  const sashes = [sash(-1), sash(1)];
  const right = sashes[1].leaf;
  strip(right, 0.0052, H, 0, 0, 0.142);

  // ромбът е дръжката: завърта се, преди крилата да се отворят
  const diamond = new THREE.Mesh(gemGeometry(), mat.goldFacet);
  diamond.scale.set(0.05, 0.062, 0.034);
  diamond.position.z = 0.15;
  right.add(diamond);
  details.push(diamond);

  // --- светлината, която излиза от прозореца
  const haloSize = new THREE.Vector2(4.4, 4.4);
  const haloU = { uHalf: { value: new THREE.Vector2(W / 2, H / 2) }, uSize: { value: haloSize }, uPower: { value: 0.4 } };
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(haloSize.x, haloSize.y),
    new THREE.ShaderMaterial({
      vertexShader: VERT,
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

  return {
    root,
    diamond,
    uniforms,
    halo: haloU,
    // отдалеч кръстът е дебел като в логото, отблизо изтънява
    setCloseness(k) {
      const gx = lerp(GAP_X, 0.072, k) / 2;
      const gy = lerp(GAP_Y, 0.072, k);
      for (const [stile, side] of stiles) {
        stile.scale.x = gx;
        stile.position.x = (side * gx) / 2;
      }
      rails.forEach((r) => (r.scale.y = gy));
      details.forEach((d) => (d.visible = k > 0.02));
    },
    // 0 затворен, 1 отворен навътре
    open(k) {
      sashes.forEach(({ hinge, side }) => (hinge.rotation.y = -side * k * 1.52));
    },
  };
}
