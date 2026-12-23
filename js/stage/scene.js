// 3D сцената: знакът от логото, прозорецът му и килимът в стаята. Камерата влиза през прозореца и спира над килима.
import * as THREE from '../../vendor/three/three.module.min.js';
import { gsap } from '../lib/gsap.js';
import { createMaterials, createReflections } from './materials.js';
import { createSculpture, MARK_CENTER, RING_RADIUS } from './sculpture.js';
import { createWindow } from './window.js';
import { createCarpet, RUG } from './carpet.js';
import { createSweep, LANES } from './sweep.js';
import { createBubbles, createSparks, createGlints } from './bubbles.js';
import { createTool } from './tool.js';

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

export async function createScene({ canvas, tier, onClean, onState }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor('#010717', 1);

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
  const win = createWindow(mat);
  world.add(win.root);
  const carpet = createCarpet(renderer, { dirtSize: tier > 0 ? 768 : 512 });
  world.add(carpet.root);
  const bubbles = createBubbles(TIERS[2].bubbles);
  const sparks = createSparks(TIERS[2].sparks);
  const glints = createGlints();
  world.add(bubbles.mesh, sparks.points, glints.points);
  const tool = createTool(mat);
  carpet.root.add(tool.root);
  const sweep = createSweep();

  // --- състояние
  const view = { w: 1, h: 1, dpr: 1 };
  const frames = { hero: { x: 0, y: 0, size: 1 }, demo: { x: 0, y: 0, w: 1, h: 1 } };
  const seat = { d: 5, x: 0, y: 0, deep: 9 }; // къде лежи килимът и от колко далеч го гледаме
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
    busy: false,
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
    carpet.floor.uFadeY.value = fade;
    backU.uRes.value.set(view.w * view.dpr, view.h * view.dpr);
  }

  function resize(w, h) {
    view.w = w;
    view.h = h;
    camera.aspect = w / h;
    setTier(s.tier);
  }

  const unitOf = () => view.h / (2 * Math.tan((FOV * Math.PI) / 360));

  // DOM елементите казват къде да стоят скулптурата, килимът и текстът
  function setFrames(hero, demo, copy) {
    quiet.left = (copy.left / view.w) * 2 - 1;
    quiet.right = ((copy.left + copy.width) / view.w) * 2 - 1;
    quiet.top = 1 - (copy.top / view.h) * 2;
    quiet.bottom = 1 - ((copy.top + copy.height) / view.h) * 2;
    frames.hero = { x: hero.left + hero.width / 2, y: hero.top + hero.height / 2, size: Math.min(hero.width, hero.height) };
    frames.demo = { x: demo.left + demo.width / 2, y: demo.top + demo.height / 2, w: demo.width, h: demo.height };
    seatCarpet();
  }

  // Килимът се побира точно в своето място на страницата, с ресните и перспективата
  const corner = new THREE.Vector3();
  function seatCarpet() {
    const unit = unitOf();
    let d = 5;
    let ox = 0;
    let oy = 0;
    for (let i = 0; i < 8; i++) {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        corner.set((cx * RUG.w) / 2, cy * (RUG.h / 2 + RUG.fringe), RUG.thick / 2).applyQuaternion(carpet.root.quaternion);
        const x = ((corner.x + ox) / (d - corner.z)) * unit;
        const y = ((corner.y + oy) / (d - corner.z)) * unit;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      ox -= (((x0 + x1) / 2) * d) / unit;
      oy -= (((y0 + y1) / 2) * d) / unit;
      d *= Math.max((x1 - x0) / frames.demo.w, (y1 - y0) / frames.demo.h);
    }
    Object.assign(seat, { d, x: ox, y: oy, deep: d + Math.max(1.6, d * 0.7) });
    carpet.root.position.set(ox, oy, -seat.deep);
  }

  const target = new THREE.Vector3();
  function placeCamera(k) {
    const unit = unitOf();
    const d0 = (HERO_SIZE * unit) / frames.hero.size;
    // разстоянието до килима намалява с постоянен темп; прозорецът остава зад нас, преди да стигнем
    const far = d0 + seat.deep;
    const left = Math.exp(lerp(Math.log(far), Math.log(seat.d), k));
    const z = left - seat.deep;
    // първо гледаме знака, после килима
    const aim = smoothstep(k, 0.3, 0.7);
    target.set(MARK_CENTER.x, MARK_CENTER.y, 0).multiplyScalar(1 - smoothstep(k, 0.04, 0.4));
    target.z = -seat.deep * aim;
    const dist = z - target.z;
    const x = lerp(frames.hero.x, frames.demo.x, smoothstep(k, 0, 1));
    const y = lerp(frames.hero.y, frames.demo.y, smoothstep(k, 0, 1));
    // отвън и вътре погледът следва мишката и телефона, а през прозореца камерата върви право,
    // за да се вижда килимът в средата и да не закачи рамката
    const outside = 1 - smoothstep(k, 0.1, 0.4);
    const amp = outside + 0.34 * smoothstep(k, 0.8, 1);
    const yaw = s.look.x * 0.3 * amp - 0.12 * outside;
    const pitch = s.look.y * 0.18 * amp + 0.03 * outside;
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(target);
    camera.setViewOffset(view.w, view.h, view.w / 2 - x, view.h / 2 - y, view.w, view.h);
    camera.updateMatrixWorld();
    backU.uC.value.set(x * view.dpr, (view.h - y) * view.dpr);
    backU.uS.value = frames.hero.size * view.dpr * lerp(0.86, 1.25, k);
    backU.uK.value = k;
  }

  // --- чистене: започва само от бутона
  const spot = new THREE.Vector3();
  const onRug = (u, v, z = 0) => carpet.root.localToWorld(spot.set((u - 0.5) * RUG.w, (v - 0.5) * RUG.h, RUG.thick + z));
  let run = null;
  let fading = null;

  function report() {
    const share = sweep.share();
    if (share === s.clean) return;
    s.clean = share;
    onClean?.(share);
  }

  function play(total, { onUpdate, onComplete } = {}) {
    const clock = { t: 0 };
    run?.kill();
    run = gsap.to(clock, {
      t: total,
      duration: total,
      ease: 'none',
      onUpdate: () => {
        sweep.seek(clock.t);
        onUpdate?.(clock.t);
      },
      onComplete,
    });
  }

  function finish() {
    if (!s.busy) return;
    s.busy = false;
    s.clean = 1;
    onClean?.(1);
    onState?.('clean');
    if (s.still) return;
    gsap.fromTo(carpet.uniforms.uGleam, { value: -0.3 }, { value: 2.1, duration: 1.2, ease: 'power2.inOut' });
    [[0.2, 0.86, 0.17], [0.52, 0.56, 0.24], [0.82, 0.76, 0.15], [0.3, 0.3, 0.14], [0.76, 0.2, 0.19]].forEach(([u, v, size], i) =>
      gsap.delayedCall(0.12 + i * 0.11, () => {
        const p = onRug(u, v, 0.03);
        glints.fire(p.x, p.y, p.z, size);
      }),
    );
  }

  function clean() {
    if (s.busy) {
      // второ натискане: довършва бързо, без да се чака
      run?.timeScale(3.5);
      return;
    }
    s.busy = true;
    onState?.('busy');
    if (s.clean >= 1) {
      restart();
      return;
    }
    if (s.still) {
      // намалено движение: чистото се появява, без да се движи нищо
      const keep = carpet.uniforms.uKeep;
      keep.value = 0;
      sweep.finish();
      gsap.to(keep, { value: 1, duration: 0.45, ease: 'power1.out', onComplete: finish });
      return;
    }
    // резултатът се показва с края на последната ивица, а екстракторът се прибира след това
    play(sweep.clean(), {
      onUpdate: (t) => (sweep.isDone(t) ? finish() : report()),
      onComplete: sweep.finish,
    });
  }

  // мръсотията се връща плавно и чистенето тръгва отначало
  function restart() {
    const keep = carpet.uniforms.uKeep;
    run?.progress(1);
    fading?.kill();
    fading = gsap.to(keep, {
      value: 0,
      duration: s.still ? 0.3 : 0.55,
      ease: 'power2.inOut',
      onComplete: () => {
        sweep.reset();
        keep.value = 1;
        s.clean = 0;
        s.busy = false;
        onClean?.(0);
        clean();
      },
    });
  }

  // екстракторът идва, прави къса проба и чака бутона
  function tease() {
    if (s.still || s.busy || s.clean > 0 || sweep.tool.on > 0) return;
    play(sweep.tease());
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
    // бялото сияние на стъклата отстъпва, ромбът се завърта, крилата се отварят
    win.setCloseness(smoothstep(k, 0.08, 0.4));
    win.uniforms.uGlow.value = 1 - smoothstep(k, 0.2, 0.46);
    win.diamond.rotation.z = (smoothstep(k, 0.34, 0.45) * Math.PI) / 2;
    win.open(smoothstep(k, 0.42, 0.64));
    win.halo.uPower.value = lerp(0.95, 0.35, smoothstep(k, 0.2, 0.6)) * a.panes[3];
    lamp.intensity = lerp(2.4, 0, smoothstep(k, 0.2, 0.7)) * a.panes[3];
    rimLight.intensity = lerp(2.4, 0.5, smoothstep(k, 0.3, 0.9));
    key.position.set(-5 + s.look.x * 7, 7 + s.look.y * 4, 9);

    if (idle) {
      sculpture.rings.rotation.z = Math.sin(t * 0.1) * 0.12;
      sculpture.stars.forEach((g, i) => {
        g.rotation.y = Math.sin(t * (0.55 + i * 0.13) + i * 2.1) * 0.6;
        g.rotation.x = Math.cos(t * (0.45 + i * 0.1) + i) * 0.25;
      });
      sculpture.moon.rotation.y = Math.sin(t * 0.4) * 0.05;
    }
    win.diamond.rotation.y = 0.35 + s.look.x * 0.9 + Math.sin(t * 0.5) * 0.25 * idle;

    // мехурите и искрите остават отвън, пред къщата
    const outside = 1 - smoothstep(k, 0.26, 0.5);
    bubbles.mesh.visible = sparks.points.visible = !s.still;
    if (!s.still) {
      bubbles.update(dt, t, { pointer: s.pointer && k < 0.5 ? s.pointer : null, camera, appear: a.life * outside, quiet });
      sparks.uniforms.uTime.value = t;
      sparks.uniforms.uPower.value *= outside;
    }

    // --- в стаята
    carpet.root.visible = k > 0.16;
    if (carpet.root.visible) {
      carpet.uniforms.uShow.value = smoothstep(k, 0.18, 0.42);
      carpet.update(dt, sweep);
      placeTool(dt, t, idle);
    }
    glints.update(dt);
  }

  const hand = { x: 0, sway: 0, foam: 0 };
  function placeTool(dt, t, idle) {
    const w = sweep.tool;
    tool.root.visible = w.on > 0.02;
    if (!tool.root.visible) return;
    const x = (w.x - 0.5) * RUG.w;
    const speed = dt > 0 ? (x - hand.x) / dt : 0;
    hand.x = x;
    // дръжката изостава леко, когато екстракторът се мести настрани
    hand.sway = damp(hand.sway, clamp(speed * 0.16, -0.3, 0.3), 9, dt);
    const waiting = !s.busy && !w.pulling ? idle : 0;
    tool.root.position.set(x, (w.y - 0.5) * RUG.h, RUG.thick + w.lift + Math.sin(t * 1.5) * 0.004 * waiting);
    tool.head.rotation.set(-w.lift * 0.9, 0, hand.sway);
    tool.root.scale.setScalar(lerp(0.92, 1, w.on));
    const { uTime, uFlow } = tool.water;
    uTime.value = t;
    uFlow.value = damp(uFlow.value, w.pulling ? 1 : 0.12, 7, dt);
    if (!w.pulling) return;
    // дребна пяна по ръба на дюзата
    hand.foam += dt * 26;
    for (; hand.foam > 1; hand.foam--) {
      const p = onRug(w.x + (Math.random() - 0.5) / LANES, w.y + 0.012, 0.01);
      bubbles.burst(p.x, p.y, p.z, 0.8);
    }
  }

  const render = () => renderer.render(scene, camera);

  return {
    renderer,
    state: s,
    seat,
    resize,
    setFrames,
    setTier,
    maxTier: TIERS.length - 1,
    intro,
    update,
    render,
    clean,
    tease,
    pop: (x, y) => bubbles.popAt(x, y, camera, view.w / view.h),
    // шейдърите и текстурите се подготвят предварително, за да няма засечка при първия скрол
    warm() {
      carpet.textures.forEach((t) => renderer.initTexture(t));
      return renderer.compileAsync(scene, camera);
    },
    dispose() {
      run?.kill();
      fading?.kill();
      carpet.dispose();
      renderer.dispose();
    },
  };
}
