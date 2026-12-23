// Галерия: голям кадър със стрелки, клавиши и плъзгане с пръст
import { $, $$, reducedMotion, EASE_OUT } from '../lib/env.js';
import { openDialog } from './dialogs.js';

const SMALL = 400; // малките снимки се показват до тази ширина

export function initLightbox() {
  const box = $('[data-lightbox]');
  const stage = $('[data-lb-stage]', box);
  const img = $('[data-lb-img]', box);
  const shots = $$('[data-shot]');
  let index = 0;

  const warm = (i) => (new Image().src = shots[(i + shots.length) % shots.length].href);

  function show(i, direction = 0) {
    index = (i + shots.length) % shots.length;
    const shot = shots[index];
    const width = Number(shot.dataset.w);
    img.src = shot.href;
    img.alt = $('img', shot).alt;
    img.width = width;
    img.height = Number(shot.dataset.h);
    img.style.setProperty('--shot-w', `${width < 1600 ? Math.min(width, SMALL) : width}px`);
    $('[data-lb-cap]', box).textContent = shot.dataset.cap;
    $('[data-lb-n]', box).textContent = `${index + 1} от ${shots.length}`;
    if (direction) {
      const from = reducedMotion.matches ? 'none' : `translateX(${direction * 28}px)`;
      img.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE_OUT });
    }
    warm(index + 1);
    warm(index - 1);
  }

  shots.forEach((shot, i) =>
    shot.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      show(i);
      openDialog(box);
    }),
  );
  $('[data-lb-prev]', box).addEventListener('click', () => show(index - 1, -1));
  $('[data-lb-next]', box).addEventListener('click', () => show(index + 1, 1));
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(index - 1, -1);
    if (e.key === 'ArrowRight') show(index + 1, 1);
  });

  // плъзгане: кадърът върви с пръста и се сменя след достатъчно движение
  let start = null;
  stage.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.pointerType === 'mouse') return;
    start = { x: e.clientX, id: e.pointerId, time: e.timeStamp };
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (start && e.pointerId === start.id) img.style.transform = `translateX(${e.clientX - start.x}px)`;
  });
  const release = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const speed = Math.abs(dx) / Math.max(1, e.timeStamp - start.time);
    start = null;
    img.style.transform = '';
    if (e.type === 'pointerup' && (Math.abs(dx) > 70 || (Math.abs(dx) > 16 && speed > 0.35))) show(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    else if (dx) img.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 260, easing: EASE_OUT });
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('click', (e) => {
    if (e.target === stage) $('[data-close]', box).click();
  });
}
