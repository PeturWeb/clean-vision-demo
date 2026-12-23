// Килимът без WebGL: чистата картинка е отдолу, мръсната е отгоре на пет ивици.
// Всяка ивица се скъсява от далечния към близкия край, по същия път като екстрактора в 3D сцената.
import { gsap } from '../lib/gsap.js';
import { createSweep, LANES } from './sweep.js';

const CLEAN = 'assets/img/kilim-chist.webp';
const DIRTY = 'assets/img/kilim-mrasen.webp';
// Ъглите на килима като дял от картинката: близък ляв, близък десен, далечен десен, далечен ляв
const CORNERS = [[0.1437, 0.8058], [0.8478, 0.7637], [0.7123, 0.1659], [0.1677, 0.191]];

// От място върху килима (u надясно, v към далечния край) до място в картинката, с перспективата
function perspective([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w];
  };
}

export function createFlatCarpet(box, { calm, onClean, onState }) {
  const at = perspective(CORNERS);
  const percent = (u, v) => at(u, v).map((n) => `${(n * 100).toFixed(2)}%`).join(' ');
  const points = (list) => list.map(([u, v]) => at(u, v).map((n) => (n * 100).toFixed(2)).join(',')).join(' ');

  const flat = document.createElement('div');
  flat.className = 'rug-flat';
  flat.setAttribute('aria-hidden', 'true');
  const picture = (src) => {
    const img = new Image();
    img.src = src;
    img.alt = '';
    img.decoding = 'async';
    flat.append(img);
    return img;
  };
  picture(CLEAN);
  const strips = Array.from({ length: LANES }, () => picture(DIRTY));
  flat.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon fill="#f4f4f2"/><polygon fill="#c2a569"/></svg>');
  const [nozzle, lip] = flat.querySelectorAll('polygon');
  box.prepend(flat);

  const sweep = createSweep();
  let run = null;
  let state = 'dirty';
  const set = (next) => onState((state = next));

  function draw() {
    strips.forEach((img, i) => {
      const v = sweep.fronts[i];
      const left = i ? i / LANES : -0.3;
      const right = i < LANES - 1 ? (i + 1) / LANES : 1.3;
      const far = v >= 1 ? 1.3 : v;
      img.style.clipPath = v <= 0 ? 'inset(100%)' : `polygon(${percent(left, -0.3)}, ${percent(right, -0.3)}, ${percent(right, far)}, ${percent(left, far)})`;
    });
    const { x, y, on } = sweep.tool;
    const half = 0.52 / LANES;
    nozzle.setAttribute('points', points([[x - half, y], [x + half, y], [x + 0.03, y - 0.09], [x - 0.03, y - 0.09]]));
    lip.setAttribute('points', points([[x - half, y + 0.006], [x + half, y + 0.006], [x + half, y - 0.006], [x - half, y - 0.006]]));
    nozzle.parentNode.style.opacity = on;
    onClean(sweep.share());
  }

  function start() {
    set('busy');
    if (calm) {
      // намалено движение: мръсното избледнява, без да се движи нищо
      gsap.to(strips, {
        opacity: 0,
        duration: 0.45,
        ease: 'power1.out',
        onComplete: () => {
          sweep.finish();
          draw();
          gsap.set(strips, { clearProps: 'opacity' });
          set('clean');
        },
      });
      return;
    }
    const clock = { t: 0 };
    const total = sweep.clean();
    run = gsap.to(clock, {
      t: total,
      duration: total,
      ease: 'none',
      onUpdate: () => {
        sweep.seek(clock.t);
        draw();
        if (state === 'busy' && sweep.isDone(clock.t)) set('clean');
      },
      onComplete: () => {
        sweep.finish();
        draw();
      },
    });
  }

  draw();
  return {
    clean() {
      if (state === 'busy') {
        run?.timeScale(3.5);
        return;
      }
      if (state === 'dirty') {
        start();
        return;
      }
      run?.progress(1);
      sweep.reset();
      draw();
      gsap.from(strips, { opacity: 0, duration: 0.5, ease: 'power1.inOut', clearProps: 'opacity', onComplete: start });
      set('busy');
    },
  };
}
