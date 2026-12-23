// Картата идва от Google чак след натискане: дотогава няма заявки навън
import { $ } from '../lib/env.js';
import { MAP_EMBED } from '../config.js';

export function initMap() {
  const box = $('[data-map]');
  $('[data-map-show]', box).addEventListener('click', () => {
    const frame = Object.assign(document.createElement('iframe'), {
      src: MAP_EMBED,
      title: 'Карта: кв. Остромила, Пловдив',
      loading: 'eager',
      allowFullscreen: true,
      referrerPolicy: 'no-referrer-when-downgrade',
    });
    box.replaceChildren(frame);
    frame.focus({ preventScroll: true });
  });
}
