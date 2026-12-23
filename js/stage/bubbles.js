// Сапунени мехури и златни искри.
// Всеки мехур отразява прозорец с четири стъкла, както истинските мехури отразяват прозореца в стаята.
import * as THREE from '../../vendor/three/three.module.min.js';

const BUBBLE_VERT = /* glsl */ `
  attribute vec4 aPos; attribute vec4 aFx;
  uniform float uTime;
  varying vec2 vQ; varying vec3 vFx;
  void main() {
    vQ = position.xy;
    vFx = aFx.xyz;
    vec4 mv = modelViewMatrix * vec4(aPos.xyz, 1.0);
    float r = aPos.w * (1.0 + 0.35 * aFx.y);
    float w = sin(uTime * 2.1 + aFx.x * 40.0) * 0.022 + sin(uTime * 3.7 + aFx.x * 17.0) * 0.012;
    mv.xy += position.xy * r * vec2(1.0 + w, 1.0 - w);
    gl_Position = projectionMatrix * mv;
  }
`;

const BUBBLE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vQ; varying vec3 vFx;
  uniform float uTime, uFadeY;
  float pane(vec3 n, vec2 c, float s, float tilt) {
    vec2 a = vec2(atan(n.x, n.z), asin(clamp(n.y, -1.0, 1.0))) - c;
    a = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * a;
    vec2 g = abs(a);
    vec2 w = fwidth(a) * 1.2 + 0.004;
    vec2 outer = 1.0 - smoothstep(vec2(s) - w, vec2(s) + w, g);
    vec2 inner = smoothstep(vec2(s * 0.13) - w, vec2(s * 0.13) + w, g);
    return outer.x * outer.y * inner.x * inner.y;
  }
  void main() {
    float r2 = dot(vQ, vQ);
    if (r2 > 1.0) discard;
    float r = sqrt(r2), nz = sqrt(1.0 - r2), seed = vFx.x, pop = vFx.y;
    vec3 n = vec3(vQ, nz);
    float fres = pow(1.0 - nz, 2.2);
    // ципата тече надолу и цветът ѝ се мени с дебелината
    float th = 0.62 + 0.34 * vQ.y + 0.16 * sin(3.2 * vQ.x + 2.0 * vQ.y + uTime * 0.55 + seed * 6.3) + 0.09 * sin(7.0 * vQ.y - uTime * 0.4 + seed * 11.0);
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (th * vec3(1.0, 1.21, 1.46) * (0.9 + 0.5 * fres) + vec3(0.02, 0.36, 0.63)));
    film = mix(film, vec3(0.42, 0.60, 1.0), 0.34);
    film = mix(film, vec3(1.0, 0.86, 0.58), 0.22 * smoothstep(-0.2, 0.9, vQ.x + vQ.y));
    vec3 col = film * (fres * 0.92 + 0.035);
    float rim = smoothstep(0.90, 0.975, r) * (1.0 - smoothstep(0.985, 1.0, r));
    col += rim * vec3(0.72, 0.84, 1.0) * 0.55;
    col += pane(n, vec2(-0.62, 0.62), 0.24, 0.32) * vec3(1.0, 0.985, 0.95) * 0.92;
    col += pane(n, vec2(0.68, -0.62), 0.13, 0.32) * vec3(0.80, 0.88, 1.0) * 0.40;
    float open = smoothstep(pop * 1.25 - 0.25, pop * 1.25, r + 0.08 * sin(atan(vQ.y, vQ.x) * 7.0 + seed * 20.0));
    float alpha = vFx.z * mix(1.0, open * (1.0 - pop), step(0.001, pop));
    alpha *= smoothstep(0.0, uFadeY, gl_FragCoord.y);
    gl_FragColor = vec4(col * alpha, (fres * 0.22 + 0.02) * alpha);
  }
`;

const SPARK_VERT = /* glsl */ `
  attribute vec4 aFx; // фаза, скорост, размер, топлота
  uniform float uTime, uScale, uPower;
  varying float vA, vW;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.16 * aFx.y + aFx.x * 6.28) * 0.35;
    p.x += cos(uTime * 0.12 * aFx.y + aFx.x * 9.0) * 0.3;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float tw = pow(0.5 + 0.5 * sin(uTime * aFx.y + aFx.x * 31.0), 5.0);
    vA = (0.12 + 0.88 * tw) * uPower;
    vW = aFx.w;
    gl_PointSize = aFx.z * (0.55 + 0.45 * tw) * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const SPARK_FRAG = /* glsl */ `
  precision highp float; varying float vA, vW; uniform float uFadeY;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * 2.0;
    float r = length(p);
    float fall = max(0.0, 1.0 - r);
    // четирилъчен блясък като звездите в логото
    float cross = 0.030 / (abs(p.x) * abs(p.y) * 22.0 + 0.030) * fall * fall;
    float g = cross + exp(-r * r * 26.0) * 0.8;
    vec3 c = mix(vec3(0.76, 0.65, 0.41), vec3(1.0, 0.93, 0.74), clamp(g * 0.8 + vW * 0.3, 0.0, 1.0));
    gl_FragColor = vec4(c * g * vA * smoothstep(0.0, uFadeY, gl_FragCoord.y), 0.0);
  }
`;

const rnd = (seed) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

export function createBubbles(count) {
  const extra = 26; // дребни мехурчета, които излизат от стъклочистачката
  const total = count + extra;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aFx = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aPos', aPos);
  g.setAttribute('aFx', aFx);
  g.instanceCount = total;
  const uniforms = { uTime: { value: 0 }, uFadeY: { value: 90 } };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      vertexShader: BUBBLE_VERT,
      fragmentShader: BUBBLE_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;

  const r = rnd(73);
  const list = [];
  for (let i = 0; i < count; i++) {
    const big = i % 9 === 0;
    const near = i % 6 === 0;
    list.push({
      seed: r(),
      radius: big ? 0.34 + r() * 0.24 : 0.07 + r() ** 2 * 0.22,
      x: (r() * 2 - 1) * 6.4,
      y: -5.4 + r() * 11,
      z: near ? 2 + r() * 4 : -2.4 + r() * 3.6,
      speed: 0.16 + r() * 0.3,
      sway: 0.25 + r() * 0.5,
      ox: 0,
      oy: 0,
      pop: 0,
      wait: 0,
      alpha: 0,
      show: 1,
    });
  }
  const small = Array.from({ length: extra }, () => ({ seed: r(), life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, radius: 0.01 }));
  let cursor = 0;

  return {
    mesh,
    uniforms,
    list,
    setCount(n) {
      list.forEach((b, i) => (b.show = i < n ? 1 : 0));
    },
    burst(x, y, z, power) {
      const b = small[cursor++ % extra];
      b.life = 1;
      b.x = x + (Math.random() - 0.5) * 0.22;
      b.y = y + (Math.random() - 0.5) * 0.05;
      b.z = z + 0.05 + Math.random() * 0.12;
      b.vx = (Math.random() - 0.5) * 0.16;
      b.vy = 0.1 + Math.random() * 0.2;
      b.radius = (0.008 + Math.random() ** 2 * 0.026) * power;
    },
    // отговор на посетителя: пука най-близкия мехур под пръста
    popAt(ndcX, ndcY, camera, aspect) {
      const v = new THREE.Vector3();
      let best = null;
      let bestD = Infinity;
      for (const b of list) {
        if (!b.show || b.pop > 0 || b.alpha < 0.4) continue;
        v.set(b.x + b.ox, b.y + b.oy, b.z).project(camera);
        const e = new THREE.Vector3(b.x + b.ox, b.y + b.oy + b.radius, b.z).project(camera);
        const rad = Math.max(Math.abs(e.y - v.y), 0.02) * 1.25;
        const d = Math.hypot((v.x - ndcX) * aspect, v.y - ndcY);
        if (v.z < 1 && d < rad && d < bestD) {
          best = b;
          bestD = d;
        }
      }
      if (best) best.pop = 0.001;
      return Boolean(best);
    },
    // quiet: правоъгълникът с текста (в координати −1..1). Зад него мехурите избледняват, за да се чете.
    update(dt, time, { pointer, camera, appear, quiet }) {
      uniforms.uTime.value = time;
      const P = aPos.array;
      const F = aFx.array;
      const v = new THREE.Vector3();
      for (let i = 0; i < count; i++) {
        const b = list[i];
        if (b.wait > 0) {
          b.wait -= dt;
          b.alpha = 0;
        } else {
          b.y += b.speed * dt;
          if (b.y > 6.2) {
            b.y = -5.8;
            b.x = (Math.random() * 2 - 1) * 6.4;
            b.alpha = 0;
          }
          b.alpha = Math.min(1, b.alpha + dt * 0.8);
        }
        if (b.pop > 0) {
          b.pop = Math.min(1, b.pop + dt * 4.2);
          if (b.pop >= 1) {
            b.pop = 0;
            b.wait = 1.2 + Math.random() * 2;
            b.y = -5.8;
          }
        }
        if (pointer) {
          v.set(b.x, b.y, b.z).project(camera);
          const dx = v.x - pointer.x;
          const dy = v.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          const f = Math.exp(-d2 * 16) * 0.9;
          const l = Math.sqrt(d2) + 0.05;
          b.ox += ((dx / l) * f - b.ox) * Math.min(1, dt * 3);
          b.oy += ((dy / l) * f - b.oy) * Math.min(1, dt * 3);
        } else {
          b.ox *= 1 - Math.min(1, dt * 2);
          b.oy *= 1 - Math.min(1, dt * 2);
        }
        const k = i * 4;
        P[k] = b.x + Math.sin(time * b.sway + b.seed * 20) * 0.28 + b.ox;
        P[k + 1] = b.y + b.oy;
        P[k + 2] = b.z;
        v.set(P[k], P[k + 1], P[k + 2]).project(camera);
        const away = Math.hypot(Math.max(quiet.left - v.x, 0, v.x - quiet.right), Math.max(quiet.bottom - v.y, 0, v.y - quiet.top));
        const calm = 0.12 + 0.88 * THREE.MathUtils.smoothstep(away, 0.02, 0.26);
        P[k + 3] = b.radius;
        F[k] = b.seed;
        F[k + 1] = b.pop;
        F[k + 2] = b.alpha * b.show * appear * calm;
      }
      for (let i = 0; i < extra; i++) {
        const b = small[i];
        const k = (count + i) * 4;
        if (b.life > 0) {
          b.life -= dt * 0.7;
          b.vy += dt * 0.08;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }
        P[k] = b.x;
        P[k + 1] = b.y;
        P[k + 2] = b.z;
        P[k + 3] = b.radius;
        F[k] = b.seed;
        F[k + 1] = 0;
        F[k + 2] = Math.max(0, Math.min(1, b.life * 2.2)) * 0.95;
      }
      aPos.needsUpdate = true;
      aFx.needsUpdate = true;
    },
  };
}

export function createSparks(count) {
  const r = rnd(991);
  const pos = new Float32Array(count * 3);
  const fx = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2;
    const d = 2.4 + r() ** 0.7 * 5.2;
    pos.set([Math.cos(a) * d * 1.05, 0.5 + Math.sin(a) * d * 0.95, -3 + r() * 6], i * 3);
    fx.set([r(), 0.5 + r() * 1.5, 0.16 + r() ** 3 * 0.62, r()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4));
  const uniforms = { uTime: { value: 0 }, uScale: { value: 900 }, uPower: { value: 0 }, uFadeY: { value: 90 } };
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      toneMapped: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 5;
  return { points, uniforms, setCount: (n) => g.setDrawRange(0, n) };
}

// Няколко отделни искри за момента, в който едно стъкло стане чисто
export function createGlints(count = 14) {
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const uniforms = { uScale: { value: 900 } };
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      vertexShader:
        'attribute float aSize; uniform float uScale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `precision highp float; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float r=length(p), f=max(0.,1.-r);
        float g=.026/(abs(p.x)*abs(p.y)*20.+.026)*f*f + exp(-r*r*30.); gl_FragColor=vec4(mix(vec3(1.,.82,.45),vec3(1.),clamp(g,0.,1.))*g,0.); }`,
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      toneMapped: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 8;
  const items = Array.from({ length: count }, () => ({ life: 0, size: 0 }));
  let cur = 0;
  return {
    points,
    uniforms,
    fire(x, y, z, s) {
      const i = cur++ % count;
      items[i].life = 1;
      items[i].size = s;
      pos.set([x, y, z], i * 3);
      g.attributes.position.needsUpdate = true;
    },
    update(dt) {
      let active = false;
      for (let i = 0; i < count; i++) {
        const it = items[i];
        if (it.life > 0) {
          it.life = Math.max(0, it.life - dt * 1.25);
          active = true;
        }
        const t = 1 - it.life;
        size[i] = it.size * (it.life > 0 ? Math.sin(Math.min(1, t * 1.06) * Math.PI) ** 0.8 : 0);
      }
      g.attributes.aSize.needsUpdate = true;
      points.visible = active;
      return active;
    },
  };
}
