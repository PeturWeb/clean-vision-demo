// Свързва 3D сцената със страницата: зареждане, скрол, мишка, пръст, накланяне и резервни варианти.
import { gsap, ScrollTrigger } from '../lib/gsap.js';
import { $, clamp, reducedMotion } from '../lib/env.js';
import { createFlatWindow } from './fallback.js';

const CITY = 'assets/img/plovdiv-siluet.webp';

/*
  За проба на различни устройства: добавете ?3d= към адреса.
  high, mid, low: заключва качеството; off: показва варианта без WebGL.
*/
const forced = new URLSearchParams(window.location.search).get('3d');
const LEVELS = { low: 0, mid: 1, high: 2 };

function hasWebGL() {
  if (forced === 'off') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

// Начална преценка. После сцената сама слиза с едно ниво, ако кадрите закъсняват.
function firstLevel() {
  if (forced in LEVELS) return LEVELS[forced];
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  if (navigator.connection?.saveData || cores <= 2 || memory <= 2) return 0;
  if (cores <= 4 || memory <= 4) return 1;
  return 2;
}

export function initStage() {
  const root = $('[data-stage]');
  const demo = $('[data-demo]', root);
  const glass = $('[data-window]', root);
  const art = $('[data-art]', root);
  const hero = art.closest('.hero');
  const copy = $('.hero__copy', hero);
  const pin = $('.demo__pin', demo);
  let canvas = $('[data-canvas]', root);

  // --- отчетът под прозореца е общ за трите варианта
  const percent = $('[data-percent]', demo);
  const meter = $('[data-meter]', demo);
  const onClean = (share) => {
    percent.textContent = String(Math.round(share * 100));
    meter.style.transform = `scaleX(${share})`;
    demo.classList.toggle('is-clean', share >= 1);
  };
  const touched = () => demo.classList.add('is-touched');

  const showPoster = () => {
    root.classList.add('is-static');
    const poster = $('[data-poster]', root);
    if (!poster.src.endsWith(poster.dataset.poster)) poster.src = poster.dataset.poster;
  };

  function goFlat() {
    showPoster();
    copy.style.opacity = '';
    copy.classList.remove('is-gone');
    root.classList.add('no-canvas');
    canvas.remove();
    const flat = createFlatWindow(glass, { onClean, onTouch: touched });
    $('[data-auto]', demo).onclick = () => {
      touched();
      flat.cleanAll();
    };
    $('[data-reset]', demo).onclick = () => flat.reset();
    ScrollTrigger.refresh();
  }

  if (!hasWebGL()) {
    goFlat();
    return;
  }

  let lost = 0;

  async function goLive() {
    const calm = reducedMotion.matches;
    if (calm) {
      showPoster();
      pin.prepend(canvas);
    }

    const { createScene } = await import('./scene.js');
    const scene = await createScene({ canvas, tier: firstLevel(), cityUrl: CITY, onClean });
    const { state, wiper } = scene;
    const off = new AbortController();
    const on = (target, type, run, options = {}) => target.addEventListener(type, run, { signal: off.signal, ...options });

    // --- размери: DOM елементите казват къде е знакът и къде е стъклото
    let box = { left: 0, top: 0, width: 1, height: 1 };
    const inside = (el, frame) => {
      const a = el.getBoundingClientRect();
      const b = frame.getBoundingClientRect();
      return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height };
    };
    let lastW = 0;
    let lastH = 0;
    function measure() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      if (w !== lastW || h !== lastH) {
        lastW = w;
        lastH = h;
        scene.resize(w, h);
      }
      scene.setFrames(inside(art, hero), inside(glass, pin), inside(copy, hero));
      wake();
    }
    const locate = () => (box = canvas.getBoundingClientRect());

    // --- цикъл: работи само докато сцената се вижда
    let raf = 0;
    let last = 0;
    let visible = false;
    let until = 0;
    const samples = [];

    function watchSpeed(ms) {
      if (forced in LEVELS || document.hidden || ms > 400) return;
      samples.push(ms);
      if (samples.length < 50) return;
      const middle = [...samples].sort((a, b) => a - b)[25];
      samples.length = 0;
      if (middle > 24 && state.tier > 0) scene.setTier(state.tier - 1);
    }

    function frame(now) {
      const ms = now - last;
      last = now;
      scene.update(Math.min(0.05, ms / 1000));
      scene.render();
      watchSpeed(ms);
      raf = visible && (!calm || now < until) ? requestAnimationFrame(frame) : 0;
    }

    // при намалено движение рисуваме само около действие на посетителя
    function wake(ms = 1400) {
      until = performance.now() + ms;
      if (raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && !document.hidden;
      if (visible) wake();
    });
    seen.observe(calm ? pin : root);
    on(document, 'visibilitychange', () => {
      const r = (calm ? pin : root).getBoundingClientRect();
      visible = !document.hidden && r.bottom > 0 && r.top < window.innerHeight;
      if (visible) wake();
    });

    // --- скрол: камерата влиза в прозореца
    let travel = null;
    if (calm) {
      state.still = true;
      state.progress = state.shown = 1;
    } else {
      // Знакът расте и минава зад текста, затова текстът избледнява навреме.
      // На телефон двете са едно под друго и се срещат по-рано.
      const stacked = window.matchMedia('(max-width: 760px)');
      const go = ({ progress }) => {
        state.progress = progress;
        demo.classList.toggle('is-here', progress > 0.9);
        const shown = 1 - clamp((progress - (stacked.matches ? 0.1 : 0.32)) / 0.26, 0, 1);
        copy.style.opacity = shown < 1 ? shown.toFixed(3) : '';
        copy.classList.toggle('is-gone', shown < 0.2);
      };
      travel = ScrollTrigger.create({ trigger: demo, start: 'top bottom', end: 'top top', onUpdate: go, onRefresh: go });
    }

    const resizer = new ResizeObserver(measure);
    [canvas, art, glass, copy].forEach((el) => resizer.observe(el));
    measure();

    // --- чистене
    let held = null;
    const point = (e) => scene.toGlass(e.clientX - box.left, e.clientY - box.top);
    const near = (p) => p && p.u > -0.25 && p.u < 1.25 && p.v > -0.25 && p.v < 1.25;

    function takeOver() {
      scene.stopAuto();
      touched();
    }

    function wipeTo(e) {
      const p = point(e);
      if (!near(p)) return;
      const begin = !wiper.active;
      scene.moveTool(p.u, p.v, wiper.show < 0.1);
      scene.wipe(p.u, p.v, begin);
      wiper.active = true;
      wake();
    }

    function lift() {
      wiper.active = false;
      wiper.last = null;
    }

    const ready = () => calm || state.shown > 0.9;

    on(glass, 'pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !ready()) return;
      locate();
      wiper.idle = 1;
    });
    on(glass, 'pointerdown', (e) => {
      if (!ready() || !e.isPrimary) return;
      locate();
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, going: e.pointerType === 'mouse' };
      wiper.idle = 1;
      if (e.pointerType !== 'mouse') glass.setPointerCapture(e.pointerId);
    });
    on(glass, 'pointermove', (e) => {
      if (!ready()) return;
      if (e.pointerType === 'mouse') {
        locate();
        wiper.idle = 1;
        takeOver();
        wipeTo(e);
        return;
      }
      if (!held || held.id !== e.pointerId) return;
      // изчакваме посоката: движение нагоре или надолу си остава превъртане на страницата
      if (!held.going) {
        if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) return;
        held.going = true;
        takeOver();
      }
      wipeTo(e);
    });
    const drop = (e) => {
      if (e.pointerType === 'mouse' && e.type === 'pointerup') return;
      held = null;
      wiper.idle = 0;
      lift();
      wake();
    };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => on(glass, type, drop));

    $('[data-auto]', demo).onclick = () => {
      touched();
      if (state.clean >= 1) scene.reset();
      scene.autoClean();
      wake();
    };
    $('[data-reset]', demo).onclick = () => {
      scene.stopAuto();
      scene.reset();
      wake();
    };

    // --- мишка и накланяне
    if (!calm) {
      on(window, 'pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        state.pointer = { x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 };
      }, { passive: true });
      on(document.documentElement, 'mouseleave', () => (state.pointer = null));

      // мехурите в началото се пукат при допир
      on(hero, 'pointerdown', (e) => {
        if (e.target.closest('a, button')) return;
        locate();
        scene.pop(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
      });

      let base = null;
      let held90 = 0;
      const onTilt = (e) => {
        if (e.gamma === null || e.beta === null) return;
        // при легнал телефон осите се разменят, а посоката зависи от страната, на която е легнал
        const angle = window.screen.orientation?.angle ?? window.orientation ?? 0;
        const turn = angle === 90 ? 1 : angle === 270 || angle === -90 ? -1 : 0;
        const x = turn ? e.beta * turn : e.gamma;
        const y = turn ? -e.gamma * turn : e.beta;
        if (turn !== held90) base = null;
        held90 = turn;
        base ??= { x, y };
        // нулата бавно следва ръката, за да не остане сцената наклонена
        base.x += (x - base.x) * 0.006;
        base.y += (y - base.y) * 0.006;
        state.tilt.x = clamp((x - base.x) / 22, -1, 1);
        state.tilt.y = clamp((y - base.y) / 22, -1, 1);
      };
      on(window, 'deviceorientation', onTilt, { passive: true });

      // Android дава данните сам. iPhone иска съгласие след натискане, затова там показваме бутон.
      const ask = $('[data-tilt]', root);
      const askable = window.DeviceOrientationEvent?.requestPermission && window.matchMedia('(pointer: coarse)').matches;
      if (askable) {
        gsap.delayedCall(2.4, () => (ask.hidden = base !== null));
        ask.onclick = () => {
          ask.hidden = true;
          window.DeviceOrientationEvent.requestPermission().catch(() => {});
        };
      }
    }

    // --- тръгване: шейдърите се подготвят, после знакът се изписва
    await scene.warm();
    root.classList.add('is-live');
    if (!calm) {
      if (travel.progress < 0.3 && !lost) scene.intro();
      const arrive = ScrollTrigger.create({
        trigger: demo,
        start: 'top 4%',
        once: true,
        onEnter: () => gsap.delayedCall(0.7, () => !demo.classList.contains('is-touched') && scene.hint()),
      });
      off.signal.addEventListener('abort', () => arrive.kill());
    }
    visible = true;
    wake();

    // --- ако системата вземе видеокартата, сглобяваме сцената наново
    on(canvas, 'webglcontextlost', (e) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      off.abort();
      seen.disconnect();
      resizer.disconnect();
      travel?.kill();
      root.classList.remove('is-live');
      onClean(0);
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
      lost += 1;
      if (lost > 2) goFlat();
      else setTimeout(() => goLive().catch(goFlat), 400);
    });
  }

  goLive().catch((error) => {
    console.error('3D сцената не тръгна, остава статичният вариант:', error);
    goFlat();
  });
}
