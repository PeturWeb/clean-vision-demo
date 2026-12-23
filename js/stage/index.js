// Свързва 3D сцената със страницата: зареждане, скрол, бутонът за чистене, накланяне и резервни варианти.
import { gsap, ScrollTrigger } from '../lib/gsap.js';
import { $, clamp, reducedMotion } from '../lib/env.js';
import { createFlatCarpet } from './fallback.js';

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
  const rug = $('[data-rug]', root);
  const art = $('[data-art]', root);
  const hero = art.closest('.hero');
  const copy = $('.hero__copy', hero);
  const caption = $('.demo__copy', demo);
  const pin = $('.demo__pin', demo);
  let canvas = $('[data-canvas]', root);

  // --- отчетът и бутонът са общи за трите варианта
  const percent = $('[data-percent]', demo);
  const meter = $('[data-meter]', demo);
  const button = $('[data-auto]', demo);
  const LABEL = { dirty: 'Почисти вместо мен', busy: 'Чистим…', clean: 'Покажи отново' };
  const onClean = (share) => {
    percent.textContent = String(Math.round(share * 100));
    meter.style.transform = `scaleX(${share})`;
  };
  const onState = (state) => {
    if (demo.dataset.state === state) return;
    demo.dataset.state = state;
    $('span', button).textContent = LABEL[state];
  };

  const showPoster = () => {
    root.classList.add('is-static');
    const poster = $('[data-poster]', root);
    if (!poster.src.endsWith(poster.dataset.poster)) poster.src = poster.dataset.poster;
  };

  // прозрачен текст не хваща натискания
  const fade = (el, shown) => {
    el.style.opacity = shown < 1 ? shown.toFixed(3) : '';
    el.classList.toggle('is-gone', shown < 0.2);
  };

  function goFlat() {
    showPoster();
    fade(copy, 1);
    fade(caption, 1);
    root.classList.add('no-canvas');
    canvas.remove();
    const flat = createFlatCarpet(rug, { calm: reducedMotion.matches, onClean, onState });
    button.onclick = flat.clean;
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
    const scene = await createScene({ canvas, tier: firstLevel(), onClean, onState });
    const { state } = scene;
    const off = new AbortController();
    const on = (target, type, run, options = {}) => target.addEventListener(type, run, { signal: off.signal, ...options });

    // --- размери: DOM елементите казват къде е знакът и къде е килимът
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
      scene.setFrames(inside(art, hero), inside(rug, pin), inside(copy, hero));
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

    // --- скрол: камерата влиза през прозореца
    let travel = null;
    if (calm) {
      state.still = true;
      state.progress = state.shown = 1;
    } else {
      // Знакът расте и минава зад текста, затова текстът избледнява навреме, а следващият излиза чак в стаята.
      // На телефон знакът и текстът са един под друг и се срещат по-рано.
      const stacked = window.matchMedia('(max-width: 760px)');
      const go = ({ progress }) => {
        state.progress = progress;
        demo.classList.toggle('is-here', progress > 0.9);
        fade(copy, 1 - clamp((progress - (stacked.matches ? 0.1 : 0.32)) / 0.26, 0, 1));
        fade(caption, clamp((progress - 0.66) / 0.2, 0, 1));
      };
      travel = ScrollTrigger.create({ trigger: demo, start: 'top bottom', end: 'top top', onUpdate: go, onRefresh: go });
    }

    const resizer = new ResizeObserver(measure);
    [canvas, art, rug, copy].forEach((el) => resizer.observe(el));
    measure();

    // --- чистене: само от бутона, еднакво на телефон и на компютър
    button.onclick = () => {
      scene.clean();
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
        onEnter: () => gsap.delayedCall(0.5, scene.tease),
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
      scene.dispose();
      root.classList.remove('is-live');
      onClean(0);
      onState('dirty');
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
