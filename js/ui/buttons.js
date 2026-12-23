// Бутони: леко магнитно привличане с мишка, вълна при натискане и помощ, когато Viber го няма
import { $$, clamp, reducedMotion, finePointer, EASE_OUT } from '../lib/env.js';
import { follow } from '../lib/follow.js';
import { PHONE, PHONE_TEXT } from '../config.js';
import { toast, copyText } from './toast.js';

const PULL = 0.22;
const REACH = 9;

function magnet(button) {
  let sx = 0;
  let sy = 0;
  const pull = follow((x, y) => {
    sx = x;
    sy = y;
    button.style.translate = x || y ? `${x.toFixed(2)}px ${y.toFixed(2)}px` : '';
  });
  button.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reducedMotion.matches || !finePointer.matches) return;
    // мерим от мястото в покой, за да не се гони бутонът сам
    const r = button.getBoundingClientRect();
    const dx = e.clientX - (r.left - sx + r.width / 2);
    const dy = e.clientY - (r.top - sy + r.height / 2);
    pull(clamp(dx * PULL, -REACH, REACH), clamp(dy * PULL, -REACH, REACH));
  });
  button.addEventListener('pointerleave', () => pull(0, 0));
}

function ripple(e) {
  const button = e.target.closest('.btn');
  if (!button || e.button > 0) return;
  const r = button.getBoundingClientRect();
  const px = e.clientX - r.left;
  const py = e.clientY - r.top;
  const radius = Math.hypot(Math.max(px, r.width - px), Math.max(py, r.height - py));
  const drop = document.createElement('i');
  drop.className = 'ripple';
  drop.setAttribute('aria-hidden', 'true');
  drop.style.cssText = `left:${px - radius}px;top:${py - radius}px;width:${radius * 2}px;height:${radius * 2}px`;
  button.append(drop);
  const calm = reducedMotion.matches;
  const wave = drop.animate(
    calm ? [{ opacity: 0.16 }, { opacity: 0 }] : [{ opacity: 0.26, transform: 'scale(0.12)' }, { opacity: 0.18, transform: 'scale(1)', offset: 0.55 }, { opacity: 0, transform: 'scale(1)' }],
    { duration: calm ? 240 : 620, easing: EASE_OUT },
  );
  wave.finished.finally(() => drop.remove());
}

// Линкът viber:// мълчи, ако програмата липсва. Затова след малко предлагаме номера.
function viberHelp() {
  let left = false;
  const leave = () => (left = true);
  window.addEventListener('blur', leave, { once: true });
  document.addEventListener('visibilitychange', leave, { once: true });
  setTimeout(() => {
    window.removeEventListener('blur', leave);
    document.removeEventListener('visibilitychange', leave);
    if (left) return;
    toast(`Viber не се отвори? Номерът е ${PHONE_TEXT}.`, {
      label: 'Копирай',
      run: async () => toast((await copyText(PHONE)) ? 'Номерът е копиран.' : `Запишете номера: ${PHONE_TEXT}.`),
    });
  }, 1600);
}

export function initButtons() {
  $$('[data-magnet]').forEach(magnet);
  document.addEventListener('pointerdown', ripple);
  $$('[data-viber]').forEach((a) => a.addEventListener('click', viberHelp));
}
