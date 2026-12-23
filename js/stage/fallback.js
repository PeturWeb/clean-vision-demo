// Прозорец без WebGL: две готови картинки, от които горната се изтрива с пръст или мишка.
const CLEAN = 'assets/img/prozorec-chist.webp';
const DIRTY = 'assets/img/prozorec-mrasen.webp';
// Картинките са с рамката. Стъклото вътре в тях започва на FRAME (дял от стъклото).
const FRAME = { x: 0.1117, top: 0.1056, bottom: 0.1095 };
const SIZE = { w: 888, h: 930 };
const CELLS = 16;

const load = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export function createFlatWindow(glass, { onClean, onTouch }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'demo__flat';
  canvas.width = SIZE.w;
  canvas.height = SIZE.h;
  const wide = 1 + FRAME.x * 2;
  const tall = 1 + FRAME.top + FRAME.bottom;
  Object.assign(canvas.style, {
    left: `${-FRAME.x * 100}%`,
    top: `${-FRAME.top * 100}%`,
    width: `${wide * 100}%`,
    height: `${tall * 100}%`,
  });
  canvas.setAttribute('aria-hidden', 'true');
  glass.prepend(canvas);

  const ctx = canvas.getContext('2d');
  let dirty = null;
  let last = null;
  const done = new Uint8Array(CELLS * CELLS);

  function paintDirty() {
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (dirty) ctx.drawImage(dirty, 0, 0, canvas.width, canvas.height);
  }

  function report() {
    const share = done.reduce((a, b) => a + b, 0) / done.length;
    if (share > 0.95) {
      done.fill(1);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      onClean(1);
    } else {
      onClean(share);
    }
  }

  function wipe(x, y) {
    const radius = canvas.width * 0.12;
    const from = last ?? { x, y };
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = radius * 2;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(x + 0.01, y);
    ctx.stroke();
    const w = canvas.width / wide;
    const h = canvas.height / tall;
    const inner = { x: w * FRAME.x, y: h * FRAME.top };
    const length = Math.hypot(x - from.x, y - from.y);
    for (let i = 0; i < done.length; i++) {
      if (done[i]) continue;
      const cx = inner.x + (((i % CELLS) + 0.5) / CELLS) * w;
      const cy = inner.y + ((Math.floor(i / CELLS) + 0.5) / CELLS) * h;
      const t = length ? Math.min(1, Math.max(0, ((cx - from.x) * (x - from.x) + (cy - from.y) * (y - from.y)) / length ** 2)) : 0;
      if (Math.hypot(cx - from.x - (x - from.x) * t, cy - from.y - (y - from.y) * t) < radius) done[i] = 1;
    }
    last = { x, y };
    report();
  }

  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * canvas.width, ((e.clientY - r.top) / r.height) * canvas.height];
  };
  let held = null;
  glass.addEventListener('pointerdown', (e) => {
    held = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (e.pointerType !== 'mouse') glass.setPointerCapture(e.pointerId);
  });
  glass.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') {
      if (!held || held.id !== e.pointerId) return;
      if (!last && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 5) return;
    }
    onTouch();
    wipe(...at(e));
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    glass.addEventListener(type, () => {
      held = null;
      last = null;
    });
  }

  const both = Promise.all([load(CLEAN), load(DIRTY)]).then(([, d]) => {
    dirty = d;
    canvas.style.backgroundImage = `url("${CLEAN}")`;
    paintDirty();
  });
  both.catch(() => canvas.remove());

  return {
    cleanAll() {
      done.fill(1);
      report();
    },
    reset() {
      done.fill(0);
      last = null;
      paintDirty();
      onClean(0);
    },
  };
}
