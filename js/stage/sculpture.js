// Знакът от логото като скулптура: полумесец, покрив, дъга, звезди и двата пръстена.
import * as THREE from '../../vendor/three/three.module.min.js';
import { MOON_OUTER, MOON_INNER, ARC_TOP, ARC_BOTTOM, ROOF, CHIMNEY, WALL, WINDOW, STARS, UNIT, toWorld } from './shapes.js';

// Център на целия знак спрямо центъра на прозореца
export const MARK_CENTER = new THREE.Vector3(0.14, 0.53, 0);
export const RING_RADIUS = 4.32;

function gridGeometry(rows, cols, point) {
  const pos = new Float32Array(rows * cols * 3);
  const index = [];
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < cols; k++) {
      const p = point(i, k);
      pos.set(p, (i * cols + k) * 3);
      if (i < rows - 1) {
        const a = i * cols + k;
        const b = i * cols + ((k + 1) % cols);
        index.push(a, b, a + cols, b, b + cols, a + cols);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// „Надуто“ тяло между два ръба: дебело в средата, остро във върховете
function inflated(edgeA, edgeB, { depth, power, segments }) {
  const A = edgeA.map(toWorld);
  const B = edgeB.map(toWorld);
  return gridGeometry(A.length, segments, (i, k) => {
    const [ax, ay] = A[i];
    const [bx, by] = B[i];
    const hx = (ax - bx) / 2;
    const hy = (ay - by) / 2;
    const half = Math.hypot(hx, hy);
    const a = (k / segments) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const u = Math.sign(c) * Math.abs(c) ** power;
    const v = Math.sign(s) * Math.abs(s) ** power;
    return [(ax + bx) / 2 + hx * u, (ay + by) / 2 + hy * u, depth * half * v];
  });
}

// Златен кант по ръба, изтънява към краищата
function rim(points, radius, { closed = false, segments = 8, taper = 0.12 } = {}) {
  const P = points;
  const n = P.length;
  return gridGeometry(closed ? n + 1 : n, segments, (row, k) => {
    const i = row % n;
    const prev = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const l = Math.hypot(tx, ty) || 1;
    const t = i / (n - 1);
    const r = closed ? radius : radius * Math.min(1, 0.25 + Math.min(t, 1 - t) / taper);
    const a = (k / segments) * Math.PI * 2;
    return [P[i][0] + (-ty / l) * Math.cos(a) * r, P[i][1] + (tx / l) * Math.cos(a) * r, Math.sin(a) * r];
  });
}

function extrude(points, depth, bevel, material, hole) {
  const shape = new THREE.Shape(points.map(toWorld).map(([x, y]) => new THREE.Vector2(x, y)));
  if (hole) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 4,
  });
  return new THREE.Mesh(g, material);
}

// Четирилъчна звезда с фасети и златен контур
function star([cx, cy, rx, ry], mat) {
  const outline = [];
  const steps = 7;
  const p = 0.6;
  for (let q = 0; q < 4; q++) {
    for (let s = 0; s < steps; s++) {
      const a = (q + s / steps) * (Math.PI / 2);
      const c = Math.cos(a);
      const d = Math.sin(a);
      const k = (Math.abs(c) ** p + Math.abs(d) ** p) ** (-1 / p);
      outline.push([(c * k * rx) / UNIT, (d * k * ry) / UNIT]);
    }
  }
  const h = (rx / UNIT) * 0.42;
  const pos = [];
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % n];
    pos.push(0, 0, h, a[0], a[1], 0, b[0], b[1], 0);
    pos.push(0, 0, -h, b[0], b[1], 0, a[0], a[1], 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, mat.enamelFacet), new THREE.Mesh(rim(outline, 0.016, { closed: true, segments: 6 }), mat.gold));
  const [x, y] = toWorld([cx, cy]);
  group.position.set(x, y, 0.12);
  return group;
}

export function createSculpture(mat, { detail = 1 } = {}) {
  const root = new THREE.Group();
  const seg = detail > 0 ? 22 : 14;

  const moon = new THREE.Group();
  moon.add(new THREE.Mesh(inflated(MOON_OUTER, MOON_INNER, { depth: 0.95, power: 0.86, segments: seg }), mat.enamel));
  for (const edge of [MOON_OUTER, MOON_INNER]) moon.add(new THREE.Mesh(rim(edge.map(toWorld), 0.032), mat.gold));
  root.add(moon);

  const arc = new THREE.Mesh(inflated(ARC_TOP, ARC_BOTTOM, { depth: 1.1, power: 0.82, segments: 16 }), mat.porcelain);
  arc.position.z = 0.3;
  root.add(arc);

  const roof = new THREE.Group();
  const gable = extrude(ROOF, 1.25, 0.035, mat.porcelain);
  gable.position.z = -0.95;
  roof.add(gable);
  const chimney = extrude(CHIMNEY, 0.42, 0.02, mat.porcelain);
  chimney.position.z = -0.34;
  roof.add(chimney);
  root.add(roof);

  // отворът е колкото прозореца: през него камерата влиза в стаята
  const hw = WINDOW.w / UNIT / 2 + 0.02;
  const hh = WINDOW.h / UNIT / 2 + 0.02;
  const wall = extrude(WALL, 0.95, 0, mat.wall, [[-hw, -hh], [-hw, hh], [hw, hh], [hw, -hh]]);
  wall.position.z = -0.96;
  const trim = [[285, 231], [285, 300], [434, 300], [434, 231]].map(toWorld);
  const wallRim = new THREE.Mesh(rim(trim, 0.013, { taper: 1e-6, segments: 6 }), mat.gold);
  wallRim.position.z = 0.96;
  wall.add(wallRim);
  root.add(wall);

  const stars = STARS.map((s) => star(s, mat));
  root.add(...stars);

  const rings = new THREE.Group();
  const ring = (r, tube, m) => {
    const n = detail > 0 ? 220 : 140;
    const circle = Array.from({ length: n }, (_, i) => {
      const a = Math.PI * 0.72 - (i / n) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    return new THREE.Mesh(rim(circle, tube, { closed: true, segments: 8 }), m);
  };
  const goldRing = ring(RING_RADIUS, 0.02, mat.gold);
  const blueRing = ring(RING_RADIUS - 0.17, 0.013, new THREE.MeshBasicMaterial({ color: '#2450D8' }));
  rings.add(goldRing, blueRing);
  rings.position.copy(MARK_CENTER);
  rings.position.z = -0.5;
  root.add(rings);

  // показва само първата част от тялото: така полумесецът и пръстените се „изписват“ при зареждане
  const draw = (mesh, t) => {
    const total = mesh.geometry.index.count;
    mesh.visible = t > 0;
    mesh.geometry.setDrawRange(0, t >= 1 ? total : Math.floor((total * t) / 6) * 6);
  };

  return { root, moon, arc, roof, wall, stars, rings, goldRing, blueRing, draw };
}
