// 3D сцената: събира скулптурата, прозореца и мехурите и движи камерата от едрия план до стъклото.
import * as THREE from '../../vendor/three/three.module.min.js';
import { gsap } from '../lib/gsap.js';
import { createMaterials, createReflections } from './materials.js';
import { createSculpture, MARK_CENTER, RING_RADIUS } from './sculpture.js';
import { createWindow, GLASS } from './window.js';
import { createBubbles, createSparks, createGlints } from './bubbles.js';
import { createTool, BLADE } from './tool.js';

const FOV = 28;
const HERO_SIZE = RING_RADIUS * 2 + 0.36; // колко единици влизат в квадрата на началния екран
const { lerp, clamp, smoothstep, damp } = THREE.MathUtils;

const TIERS = [
  { dpr: 1, bubbles: 12, sparks: 34 },
  { dpr: 1.5, bubbles: 22, sparks: 70 },
  { dpr: 2, bubbles: 34, sparks: 120 },
];

const BACK_FRAG = /* glsl */ `
  precision highp float; varying vec2 vUv;
  uniform vec2 uRes, uC; uniform float uS, uK, uPower;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    vec2 px = gl_FragCoord.xy;
    vec3 navy = vec3(1.0, 7.0, 23.0) / 255.0;
    vec2 q = (px - uC) / uS;
    float d = length(q);
    float glow = exp(-d * d * 4.6) * 0.20 + exp(-length(q - vec2(-0.20, -0.08)) * 3.4) * 0.40;
    vec3 c = navy + vec3(0.012, 0.125, 0.62) * glow * (1.0 - uK * 0.72) * uPower;
    c = mix(navy, c, smoothstep(0.0, uRes.y * 0.26, px.y));
    c += (hash(px) + hash(px + 17.3) - 1.0) / 255.0;
    gl_FragColor = vec4(c, 1.0);
  }
`;

export async function createScene({ canvas, tier, cityUrl, onClean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor('#010717', 1);

  const city = await new THREE.TextureLoader().loadAsync(cityUrl);
  city.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.environment = createReflections(renderer);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 90);

  // --- фон
  const backU = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uC: { value: new THREE.Vector2() },
    uS: { value: 1 },
    uK: { value: 0 },
    uPower: { value: 0 },
  };
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: BACK_FRAG,
      uniforms: backU,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  back.frustumCulled = false;
  back.renderOrder = -10;
  scene.add(back);

  // --- светлини
  const key = new THREE.DirectionalLight('#FFF9EF', 2.3);
  key.position.set(-5, 7, 9);
  const rimLight = new THREE.DirectionalLight('#5C86FF', 2.4);
  rimLight.position.set(7, -2, -5);
  const fill = new THREE.DirectionalLight('#C9D6FF', 0.5);
  fill.position.set(6, 2, 8);
  // топла светлина под стряхата, все едно излиза от прозореца
  const lamp = new THREE.PointLight('#FFD48C', 2.4, 3.4, 1.6);
  lamp.position.set(0, 0.86, 0.5);
  scene.add(key, rimLight, fill, lamp);

  // --- съдържание
  const rich = tier > 0;
  const mat = createMaterials(rich);
  const world = new THREE.Group();
  scene.add(world);
  const sculpture = createSculpture(mat, { detail: tier });
  world.add(sculpture.root);
  const win = createWindow(renderer, mat, city, { maskSize: 512, dirtSize: tier > 0 ? 1024 : 512 });
  world.add(win.root);
  const bubbles = createBubbles(TIERS[2].bubbles);
  const sparks = createSparks(TIERS[2].sparks);
  const glints = createGlints();
  world.add(bubbles.mesh, sparks.points, glints.points);
  const tool = createTool(mat);
  win.root.add(tool.root);

  // --- състояние
  const view = { w: 1, h: 1, dpr: 1 };
  const frames = { hero: { x: 0, y: 0, size: 1 }, demo: { x: 0, y: 0, size: 1 } };
  const quiet = { left: 9, right: 9, top: 9, bottom: 9 };
  const s = {
    tier,
    progress: 0,
    shown: 0,
    yaw: 0,
    pitch: 0,
    time: 0,
    still: false, // без движение (reduced motion)
    pointer: null,
    tilt: { x: 0, y: 0 },
    look: { x: 0, y: 0 },
    clean: 0,
  };
  const a = { ring: 1, blue: 1, rims: 1, moon: 1, arc: 1, roof: 1, stars: [1, 1, 1], panes: [1, 1, 1, 1], life: 1, glow: 1 };

  function setTier(t) {
    s.tier = t;
    const q = TIERS[t];
    view.dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
    bubbles.setCount(q.bubbles);
    sparks.setCount(q.sparks);
    renderer.setPixelRatio(view.dpr);
    renderer.setSize(view.w, view.h, false);
    const px = (view.h * view.dpr) / (2 * Math.tan((FOV * Math.PI) / 360));
    sparks.uniforms.uScale.value = px;
    glints.uniforms.uScale.value = px;
    const fade = view.h * view.dpr * 0.14;
    bubbles.uniforms.uFadeY.value = fade;
    sparks.uniforms.uFadeY.value = fade;
    backU.uRes.value.set(view.w * view.dpr, view.h * view.dpr);
  }

  function resize(w, h) {
    view.w = w;
    view.h = h;
    camera.aspect = w / h;
    setTier(s.tier);
  }

  // DOM елементите казват къде да стоят скулптурата, прозорецът и текстът
  function setFrames(hero, demo, copy) {
    quiet.left = (copy.left / view.w) * 2 - 1;
    quiet.right = ((copy.left + copy.width) / view.w) * 2 - 1;
    quiet.top = 1 - (copy.top / view.h) * 2;
    quiet.bottom = 1 - ((copy.top + copy.height) / view.h) * 2;
    frames.hero = { x: hero.left + hero.width / 2, y: hero.top + hero.height / 2, size: Math.min(hero.width, hero.height) };
    frames.demo = { x: demo.left + demo.width / 2, y: demo.top + demo.height / 2, size: demo.height };
  }

  const target = new THREE.Vector3();
  const glassCenter = new THREE.Vector3(0, 0, GLASS.z);
  const toolPos = new THREE.Vector3();
  function placeCamera(k) {
    const unit = view.h / (2 * Math.tan((FOV * Math.PI) / 360));
    const d0 = (HERO_SIZE * unit) / frames.hero.size;
    const d1 = (GLASS.h * unit) / frames.demo.size;
    const dist = Math.exp(lerp(Math.log(d0), Math.log(d1), k));
    // позицията върви с мащаба, за да не „плува“ прозорецът встрани по пътя
    const m = (dist - d0) / (d1 - d0 || 1);
    const mm = lerp(k, m, 0.5);
    target.lerpVectors(MARK_CENTER, glassCenter, mm);
    const x = lerp(frames.hero.x, frames.demo.x, smoothstep(k, 0, 1));
    const y = lerp(frames.hero.y, frames.demo.y, smoothstep(k, 0, 1));
    const amp = lerp(1, 0.2, smoothstep(k, 0.1, 0.9));
    const yaw = s.look.x * 0.3 * amp + (1 - k) * -0.12;
    const pitch = s.look.y * 0.18 * amp + (1 - k) * 0.03;
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(target);
    camera.setViewOffset(view.w, view.h, view.w / 2 - x, view.h / 2 - y, view.w, view.h);
    camera.updateMatrixWorld();
    win.uniforms.uPix.value = (unit * view.dpr) / dist;
    backU.uC.value.set(x * view.dpr, (view.h - y) * view.dpr);
    backU.uS.value = frames.hero.size * view.dpr * lerp(0.86, 1.25, k);
    backU.uK.value = k;
  }

  // --- чистене
  const N = 18;
  const cells = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      const v = (j + 0.5) / N;
      if (Math.abs(u - 0.5) < 0.03 || Math.abs(v - 0.5) < 0.03) continue;
      cells.push({ u, v, pane: (u < 0.5 ? 0 : 1) + (v > 0.5 ? 0 : 2), on: false });
    }
  }
  const perPane = [0, 1, 2, 3].map((p) => cells.filter((c) => c.pane === p).length);
  const wiper = { x: 0, y: 0, tx: 0, ty: 0, rot: 0, trot: 0, active: false, last: null, show: 0, idle: 0 };

  function tally() {
    const got = [0, 0, 0, 0];
    for (const c of cells) if (c.on) got[c.pane]++;
    got.forEach((g, p) => {
      if (g / perPane[p] >= 0.9 && !win.uniforms.uOn.value[p]) finishPane(p);
    });
    const done = cells.reduce((n, c) => n + (c.on ? 1 : 0), 0) / cells.length;
    if (done !== s.clean) {
      s.clean = done;
      onClean?.(done);
    }
  }

  function finishPane(p) {
    for (const c of cells) if (c.pane === p) c.on = true;
    const v = { k: 0.001 };
    win.uniforms.uOn.value[p] = v.k;
    const cx = ((p % 2 ? 1 : -1) * GLASS.w) / 4;
    const cy = ((p < 2 ? 1 : -1) * GLASS.h) / 4;
    if (s.still) {
      win.uniforms.uOn.value[p] = 1;
      return;
    }
    gsap.to(v, { k: 1, duration: 0.7, ease: 'power2.out', onUpdate: () => (win.uniforms.uOn.value[p] = v.k) });
    glints.fire(cx + GLASS.w * 0.15, cy + GLASS.h * 0.16, 0.12, 0.2);
    gsap.delayedCall(0.12, () => glints.fire(cx + GLASS.w * 0.2, cy + GLASS.h * 0.08, 0.12, 0.1));
    gsap.delayedCall(0.2, () => glints.fire(cx - GLASS.w * 0.12, cy - GLASS.h * 0.13, 0.12, 0.08));
  }

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -GLASS.z);
  const hit = new THREE.Vector3();
  function toGlass(px, py) {
    ray.setFromCamera(new THREE.Vector2((px / view.w) * 2 - 1, 1 - (py / view.h) * 2), camera);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { u: hit.x / GLASS.w + 0.5, v: hit.y / GLASS.h + 0.5 };
  }

  function wipe(u, v, begin = false) {
    if (fading?.isActive()) fading.progress(1);
    const from = begin || !wiper.last ? { u, v } : wiper.last;
    const R = BLADE / 2;
    win.wipe(from.u, from.v, u, v, R);
    const ax = from.u * GLASS.w;
    const ay = from.v * GLASS.h;
    const bx = u * GLASS.w;
    const by = v * GLASS.h;
    const dx = bx - ax;
    const dy = by - ay;
    const L = dx * dx + dy * dy;
    for (const c of cells) {
      if (c.on) continue;
      const cx = c.u * GLASS.w;
      const cy = c.v * GLASS.h;
      const h = L > 1e-8 ? clamp(((cx - ax) * dx + (cy - ay) * dy) / L, 0, 1) : 0;
      if (Math.hypot(cx - ax - dx * h, cy - ay - dy * h) < R * 0.96) c.on = true;
    }
    if (L > 2e-5) {
      let r = Math.atan2(dy, dx) - Math.PI / 2;
      while (r > Math.PI / 2) r -= Math.PI;
      while (r <= -Math.PI / 2) r += Math.PI;
      wiper.trot = clamp(r, -1.05, 1.05);
      if (!s.still && Math.random() < 0.7) bubbles.burst((u - 0.5) * GLASS.w, (v - 0.5) * GLASS.h, GLASS.z + 0.04, 1);
    }
    wiper.last = { u, v };
    tally();
  }

  function moveTool(u, v, jump = false) {
    wiper.tx = (u - 0.5) * GLASS.w;
    wiper.ty = (v - 0.5) * GLASS.h;
    if (jump) {
      wiper.x = wiper.tx;
      wiper.y = wiper.ty;
    }
  }

  let auto = null;
  let fading = null;
  function autoClean() {
    fading?.progress(1);
    auto?.kill();
    if (s.still) {
      for (const c of cells) c.on = true;
      [0, 1, 2, 3].forEach((p) => (win.uniforms.uOn.value[p] = 1));
      s.clean = 1;
      onClean?.(1);
      return null;
    }
    const rows = [0.86, 0.62, 0.38, 0.14];
    const path = [];
    rows.forEach((v, i) => path.push(i % 2 ? [0.93, v] : [0.07, v], i % 2 ? [0.07, v] : [0.93, v]));
    const pos = { u: path[0][0], v: path[0][1] };
    wiper.last = null;
    moveTool(pos.u, pos.v, wiper.show < 0.2);
    wiper.active = true;
    auto = gsap.timeline({
      onComplete: () => {
        wiper.active = false;
        wiper.last = null;
        cells.forEach((c) => (c.on = true));
        [0, 1, 2, 3].forEach((p) => !win.uniforms.uOn.value[p] && finishPane(p));
        tally();
        s.clean = 1;
        onClean?.(1);
      },
    });
    path.slice(1).forEach(([u, v], i) => {
      auto.to(pos, {
        u,
        v,
        duration: i % 2 ? 0.2 : 0.56,
        ease: i % 2 ? 'sine.inOut' : 'power1.inOut',
        onUpdate: () => {
          moveTool(pos.u, pos.v);
          wipe(pos.u, pos.v);
        },
      });
    });
    return auto;
  }

  // показва с едно късо движение какво прави чистачката
  function hint() {
    if (s.still || s.clean > 0 || wiper.active) return;
    const pos = { u: 0.2, v: 0.8 };
    moveTool(pos.u, pos.v, true);
    wiper.last = null;
    wiper.active = true;
    auto = gsap.timeline({
      delay: 0.25,
      onComplete: () => {
        wiper.active = false;
        wiper.last = null;
      },
    });
    auto.to(pos, {
      u: 0.44,
      duration: 0.7,
      ease: 'power2.inOut',
      onUpdate: () => {
        moveTool(pos.u, pos.v);
        wipe(pos.u, pos.v);
      },
    });
  }

  function reset() {
    auto?.kill();
    auto = null;
    wiper.active = false;
    wiper.last = null;
    cells.forEach((c) => (c.on = false));
    s.clean = 0;
    onClean?.(0);
    if (s.still) {
      win.clear();
      return;
    }
    const v = { k: 1 };
    const on = [...win.uniforms.uOn.value];
    fading?.kill();
    fading = gsap.to(v, {
      k: 0,
      duration: 0.6,
      ease: 'power2.inOut',
      onUpdate: () => {
        win.uniforms.uKeep.value = v.k;
        on.forEach((o, i) => (win.uniforms.uOn.value[i] = o * v.k));
      },
      onComplete: win.clear,
    });
  }

  // --- начало: знакът се изписва, прозорецът светва стъкло по стъкло
  function intro() {
    Object.assign(a, { ring: 0, blue: 0, rims: 0, moon: 0, arc: 0, roof: 0, stars: [0, 0, 0], panes: [0, 0, 0, 0], life: 0, glow: 0 });
    const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
    tl.to(a, { glow: 1, duration: 1.8, ease: 'sine.out' }, 0)
      .to(a, { ring: 1, duration: 1.5 }, 0)
      .to(a, { blue: 1, duration: 1.5 }, 0.12)
      .to(a, { rims: 1, duration: 1.05 }, 0.2)
      .to(a, { moon: 1, duration: 1.05 }, 0.36)
      .to(a, { roof: 1, duration: 0.95, ease: 'power3.out' }, 0.72)
      .to(a, { arc: 1, duration: 0.8 }, 1.0)
      .to(a, { life: 1, duration: 1.6, ease: 'sine.out' }, 1.1);
    [0, 1, 3, 2].forEach((p, i) => tl.to(a.panes, { [p]: 1, duration: 0.34, ease: 'power1.out' }, 1.22 + i * 0.13));
    [0, 1, 2].forEach((i) => tl.to(a.stars, { [i]: 1, duration: 0.62, ease: 'back.out(1.7)' }, 1.5 + i * 0.11));
    return tl;
  }

  function applyIntro() {
    const { draw } = sculpture;
    draw(sculpture.goldRing, a.ring);
    draw(sculpture.blueRing, a.blue);
    draw(sculpture.moon.children[0], a.moon);
    draw(sculpture.moon.children[1], a.rims);
    draw(sculpture.moon.children[2], a.rims);
    draw(sculpture.arc, a.arc);
    const r = a.roof;
    sculpture.roof.visible = sculpture.wall.visible = r > 0.01;
    win.root.visible = r > 0.01;
    sculpture.roof.position.y = (1 - r) * 1.5;
    const fading = r < 1;
    if (mat.porcelain.transparent !== fading) {
      mat.porcelain.transparent = fading;
      mat.porcelain.needsUpdate = true;
    }
    mat.porcelain.opacity = fading ? r : 1;
    sculpture.stars.forEach((g, i) => {
      const k = a.stars[i];
      g.visible = k > 0.01;
      g.scale.setScalar(Math.max(0.3, k));
      g.rotation.z = (1 - k) * 1.2;
    });
    win.uniforms.uPane.value.set(a.panes[0], a.panes[1], a.panes[2], a.panes[3]);
    backU.uPower.value = a.glow;
    sparks.uniforms.uPower.value = a.life;
  }

  function update(dt) {
    s.time += dt;
    const t = s.time;
    const ease = s.still ? 1 : 1 - Math.exp(-dt * 7.5);
    s.shown += (s.progress - s.shown) * ease;
    if (Math.abs(s.progress - s.shown) < 0.0004) s.shown = s.progress;
    const k = smoothstep(s.shown, 0.02, 0.985);

    const px = s.pointer ? s.pointer.x : 0;
    const py = s.pointer ? s.pointer.y : 0;
    const idle = s.still ? 0 : 1;
    s.look.x = damp(s.look.x, clamp(px + s.tilt.x, -1, 1) + Math.sin(t * 0.35) * 0.12 * idle, 3.2, dt);
    s.look.y = damp(s.look.y, clamp(-py * 0.8 + s.tilt.y, -1, 1) + Math.sin(t * 0.27 + 1) * 0.1 * idle, 3.2, dt);
    placeCamera(k);

    applyIntro();
    win.setCloseness(smoothstep(k, 0.35, 0.95));
    // бялото сияние на стъклата отстъпва на истинската гледка, щом се приближим
    win.uniforms.uGlow.value = 1 - smoothstep(k, 0.3, 0.86);
    win.uniforms.uLit.value = smoothstep(k, 0.4, 0.9);
    win.halo.uPower.value = lerp(0.95, 0.5 + 0.7 * s.clean, smoothstep(k, 0.2, 0.9)) * a.panes[3];
    win.halo.uCool.value = smoothstep(k, 0.25, 0.9);
    lamp.intensity = lerp(2.4, 0, smoothstep(k, 0.2, 0.7)) * a.panes[3];
    rimLight.intensity = lerp(2.4, 0.35, smoothstep(k, 0.3, 0.9));
    win.uniforms.uLight.value.set(damp(win.uniforms.uLight.value.x, 0.5 + px * 0.7, 5, dt), damp(win.uniforms.uLight.value.y, 0.5 + py * 0.7, 5, dt));
    key.position.set(-5 + s.look.x * 7, 7 + s.look.y * 4, 9);

    // по пътя към прозореца покривът и луната се отдръпват от кадъра
    const away = smoothstep(k, 0.45, 1);
    sculpture.roof.position.y += away * 1.7;
    sculpture.moon.position.set(-away * 0.8, -away * 1.3, 0);
    sculpture.arc.position.y = -away * 1.9;
    // стената и пръстенът излизат от кадъра, иначе на широк екран ръбовете им остават да се виждат отстрани
    sculpture.wall.scale.set(1 + away * 2.2, 1 + away * 1.2, 1);
    sculpture.rings.scale.setScalar(1 + away * 1.6);

    if (idle) {
      sculpture.rings.rotation.z = Math.sin(t * 0.1) * 0.12;
      sculpture.stars.forEach((g, i) => {
        g.rotation.y = Math.sin(t * (0.55 + i * 0.13) + i * 2.1) * 0.6;
        g.rotation.x = Math.cos(t * (0.45 + i * 0.1) + i) * 0.25;
      });
      sculpture.moon.rotation.y = Math.sin(t * 0.4) * 0.05;
    }
    win.diamond.rotation.y = 0.35 + s.look.x * 0.9 + Math.sin(t * 0.5) * 0.25 * idle;

    const near = smoothstep(k, 0.5, 1);
    bubbles.mesh.visible = sparks.points.visible = !s.still;
    if (!s.still) {
      bubbles.update(dt, t, { pointer: s.pointer && k < 0.6 ? s.pointer : null, camera, appear: a.life * (1 - near), quiet });
      sparks.uniforms.uTime.value = t;
      sparks.uniforms.uPower.value *= lerp(1, 0.35, near);
    }

    // стъклочистачката
    const want = near > 0.6 && (wiper.active || wiper.idle > 0) ? 1 : 0;
    wiper.show = damp(wiper.show, want, 9, dt);
    tool.root.visible = wiper.show > 0.02;
    if (tool.root.visible) {
      wiper.x = damp(wiper.x, wiper.tx, wiper.active ? 26 : 9, dt);
      wiper.y = damp(wiper.y, wiper.ty, wiper.active ? 26 : 9, dt);
      wiper.rot = damp(wiper.rot, wiper.trot, 11, dt);
      // държим я пред кръста, но на същата точка от екрана, до която опира перото
      const lift = 0.22 + (1 - wiper.show) * 0.3 + (wiper.active ? 0 : 0.03);
      toolPos.set(wiper.x, wiper.y, GLASS.z);
      toolPos.lerp(camera.position, lift / (camera.position.z - GLASS.z));
      tool.root.position.copy(toolPos);
      tool.root.rotation.z = wiper.rot;
      tool.head.rotation.x = wiper.active ? 0 : -0.12;
      tool.root.scale.setScalar(lerp(0.9, 1, wiper.show));
    }
    glints.update(dt);
    win.update(dt, t, camera);
  }

  const render = () => renderer.render(scene, camera);

  return {
    renderer,
    state: s,
    wiper,
    resize,
    setFrames,
    setTier,
    maxTier: TIERS.length - 1,
    intro,
    update,
    render,
    toGlass,
    wipe,
    moveTool,
    autoClean,
    hint,
    stopAuto() {
      if (auto?.isActive()) {
        auto.kill();
        wiper.active = false;
        wiper.last = null;
      }
    },
    reset,
    pop: (x, y) => bubbles.popAt(x, y, camera, view.w / view.h),
    // компилира шейдърите предварително, за да няма засечка при първия скрол
    warm: () => renderer.compileAsync(scene, camera),
    dispose() {
      win.dispose();
      renderer.dispose();
    },
  };
}
