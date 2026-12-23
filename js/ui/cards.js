// Услуги: стъклото се накланя към курсора и се завърта около оста си при натискане
import { $, $$, reducedMotion, finePointer } from '../lib/env.js';
import { follow } from '../lib/follow.js';

const MAX_TILT = 8;

function tilt(pane) {
  const flip = $('.pane__flip', pane);
  const front = $('.pane__front', pane);
  // една ос вместо две завъртания: така не се бие с обръщането на картата
  const lean = follow((x, y) => {
    const size = Math.hypot(x, y);
    flip.style.rotate = size ? `${(-y).toFixed(3)} ${x.toFixed(3)} 0 ${size.toFixed(2)}deg` : '';
  });

  pane.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reducedMotion.matches || !finePointer.matches) return;
    const r = pane.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width;
    const ny = (e.clientY - r.top) / r.height;
    lean((nx - 0.5) * 2 * MAX_TILT, (ny - 0.5) * 2 * MAX_TILT);
    front.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
    front.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
  });
  pane.addEventListener('pointerleave', () => lean(0, 0));
}

export function initCards() {
  for (const pane of $$('[data-pane]')) {
    const front = $('.pane__front', pane);
    const back = $('.pane__back', pane);
    const open = $('.pane__open', pane);
    const close = $('.pane__close', pane);
    back.inert = true;

    const turn = (on) => {
      pane.classList.add('is-moving');
      setTimeout(() => pane.classList.remove('is-moving'), 700);
      pane.classList.toggle('is-open', on);
      open.setAttribute('aria-expanded', String(on));
      front.inert = on;
      back.inert = !on;
      (on ? close : open).focus({ preventScroll: true });
    };

    open.addEventListener('click', () => turn(true));
    close.addEventListener('click', () => turn(false));
    back.addEventListener('click', (e) => {
      if (!e.target.closest('a, button')) turn(false);
    });
    pane.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && pane.classList.contains('is-open')) turn(false);
    });
    tilt(pane);
  }
}
