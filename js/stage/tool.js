// Екстракторът: дюза с прозорче, през което се вижда мръсната вода, дръжка и маркуч.
// Координатите са на килима: x надясно, y към далечния край, z нагоре. Устата на дюзата е в началото.
import * as THREE from '../../vendor/three/three.module.min.js';

const LEAN = 2.72; // дюзата лежи назад, към зрителя
const MOUTH = 0.336;

const WATER_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv; uniform float uTime, uFlow;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    float x = vUv.x - 0.5;
    float n = noise(vec2(x * 11.0, vUv.y * 3.4 - uTime * 7.0)) * 0.65 + noise(vec2(x * 26.0, vUv.y * 6.0 - uTime * 11.0)) * 0.35;
    float stream = smoothstep(0.34, 0.68, n) * uFlow;
    vec3 col = mix(vec3(0.16, 0.24, 0.46), vec3(0.33, 0.235, 0.15), 0.25 + 0.75 * stream);
    col = mix(col, vec3(0.80, 0.76, 0.68), smoothstep(0.70, 0.92, n) * uFlow * 0.55);
    // отблясък по прозорчето
    float glare = smoothstep(0.03, 0.0, abs(x + 0.20 + (vUv.y - 0.5) * 0.16) - 0.045);
    col += vec3(0.85, 0.92, 1.0) * glare * 0.38;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Тръба с променлива дебелина по крива
function tube(curve, rings, sides, radius, tint) {
  const frames = curve.computeFrenetFrames(rings, false);
  const pos = [];
  const nor = [];
  const col = [];
  const index = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    curve.getPointAt(t, p);
    const r = radius(t);
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      n.set(0, 0, 0).addScaledVector(frames.normals[i], Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a));
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      if (tint) col.push(...tint(t));
      if (i < rings && k < sides) {
        const q = i * (sides + 1) + k;
        index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (tint) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  return g;
}

const path = (points) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');

export function createTool(mat) {
  const root = new THREE.Group();
  const head = new THREE.Group();
  root.add(head);
  const add = (geometry, material, parent = head) => {
    const m = new THREE.Mesh(geometry, material);
    parent.add(m);
    return m;
  };

  // --- дюза
  const fan = new THREE.Group();
  fan.rotation.x = LEAN;
  fan.position.z = 0.018;
  head.add(fan);
  const half = MOUTH / 2;
  const s = new THREE.Shape();
  s.moveTo(-half + 0.012, 0);
  s.lineTo(half - 0.012, 0);
  s.quadraticCurveTo(half, 0, half - 0.002, 0.012);
  s.bezierCurveTo(half - 0.008, 0.104, 0.066, 0.104, 0.040, 0.198);
  s.lineTo(-0.040, 0.198);
  s.bezierCurveTo(-0.066, 0.104, -half + 0.008, 0.104, -half + 0.002, 0.012);
  s.quadraticCurveTo(-half, 0, -half + 0.012, 0);
  const body = add(
    new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.011, bevelOffset: -0.011, bevelSegments: 4, curveSegments: 18 }),
    mat.porcelain,
    fan,
  );
  body.position.z = -0.022;

  // прозорчето е от горната страна, тоест към зрителя
  const water = { uTime: { value: 0 }, uFlow: { value: 0 } };
  const w = new THREE.Shape();
  w.moveTo(-half + 0.048, 0.040);
  w.lineTo(half - 0.048, 0.040);
  w.bezierCurveTo(half - 0.056, 0.094, 0.048, 0.092, 0.026, 0.152);
  w.lineTo(-0.026, 0.152);
  w.bezierCurveTo(-0.048, 0.092, -half + 0.056, 0.094, -half + 0.048, 0.040);
  const pane = new THREE.ShapeGeometry(w, 14);
  const at = pane.attributes.position;
  const uv = pane.attributes.uv;
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / 0.232 + 0.5, (at.getY(i) - 0.04) / 0.112);
  const glass = add(
    pane,
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: WATER_FRAG,
      uniforms: water,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
    fan,
  );
  glass.position.z = -0.0345;

  // златен ръб на устата и тънка линия по горната страна
  const lip = add(new THREE.CapsuleGeometry(0.0125, MOUTH - 0.012, 4, 12), mat.gold);
  lip.rotation.z = Math.PI / 2;
  lip.position.set(0, 0.004, 0.014);
  const trim = add(new THREE.BoxGeometry(MOUTH - 0.034, 0.0065, 0.004), mat.goldLine, fan);
  trim.position.set(0, 0.021, -0.034);

  // --- врат, дръжка и къс край от маркуча по една плавна крива
  const wand = path([[0, -0.168, 0.090], [0.010, -0.232, 0.112], [0.052, -0.318, 0.140], [0.140, -0.404, 0.170], [0.262, -0.480, 0.200], [0.392, -0.546, 0.226]]);
  const grip = (t) => 0.0215 + 0.0125 * THREE.MathUtils.smoothstep(t, 0.38, 0.46) + 0.0022 * Math.cos((t - 0.72) * 9);
  add(tube(wand, 44, 18, (t) => (t < 0.38 ? 0.0215 + 0.010 * (1 - THREE.MathUtils.smoothstep(t, 0.02, 0.16)) : grip(t))), mat.lacquer);
  const ring = (t, r, thick) => {
    const m = add(new THREE.TorusGeometry(r, thick, 10, 28), mat.gold);
    m.position.copy(wand.getPointAt(t));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), wand.getTangentAt(t));
  };
  ring(0.13, 0.0265, 0.0065);
  ring(0.44, 0.0330, 0.0050);
  ring(0.97, 0.0345, 0.0065);

  const hose = path([[0.392, -0.546, 0.226], [0.500, -0.598, 0.246], [0.640, -0.650, 0.276], [0.800, -0.676, 0.330], [0.980, -0.672, 0.400]]);
  const long = hose.getLength();
  const tail = add(
    tube(hose, 170, 10, (t) => 0.0225 + 0.0018 * Math.sin((t * long * Math.PI * 2) / 0.018), (t) => [1, 1, 1, 1 - THREE.MathUtils.smoothstep(t, 0.22, 1)]),
    new THREE.MeshStandardMaterial({ color: '#1A2A63', roughness: 0.78, metalness: 0, envMapIntensity: 0.5, vertexColors: true, transparent: true }),
  );
  tail.renderOrder = 6; // след килима, за да се стопи върху него, а не върху тъмното отдолу

  root.visible = false;
  return { root, head, water };
}
