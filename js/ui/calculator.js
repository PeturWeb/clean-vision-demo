// Калкулаторът само чете публикуваните цени от prices.js и показва сметката
import { $, $$, clamp, reducedMotion, EASE_OUT } from '../lib/env.js';
import { ONE_TIME, TYPES, isArea, quote } from '../prices.js';
import { fillFromCalculator } from './inquiry.js';

const SNAP = 2;

export function initCalculator() {
  const form = $('[data-calc]');
  const range = $('#ploshtRange');
  const number = $('#ploshtNum');
  const visits = $('[data-visit-pick]', form);
  const rows = $('[data-rows]');
  const total = $('[data-total]');
  let area = Number(number.value);
  let current = null;

  const picked = (name) => form.elements[name].value;

  function showRange() {
    const min = Number(range.min);
    const max = Number(range.max);
    const at = (clamp(area, min, max) - min) / (max - min);
    range.value = String(clamp(area, min, max));
    range.style.setProperty('--fill', `calc(17px + (100% - 34px) * ${at.toFixed(4)})`);
    range.setAttribute('aria-valuetext', `${area} квадратни метра`);
  }

  function render() {
    const type = picked('tip');
    const kind = picked('vid');
    visits.hidden = kind !== 'abonament';
    const next = quote({
      type,
      kind,
      area,
      visits: Number(picked('poseshteniya')),
      extras: $$('input[name="extra"]:checked', form).map((i) => i.value),
    });
    const changed = current && current.total !== next.total;
    current = next;

    rows.replaceChildren(
      ...next.rows.map(({ text, price }) => {
        const li = document.createElement('li');
        li.append(Object.assign(document.createElement('span'), { textContent: text }), Object.assign(document.createElement('b'), { textContent: price }));
        return li;
      }),
    );
    total.textContent = next.total;
    $('[data-total-label]').textContent = next.price === null ? 'За този избор' : 'Ориентировъчна цена';
    $('[data-total-sub]').textContent = next.sub;
    $('[data-total-note]').textContent = next.note;
    $('[data-live-what]').textContent = `${TYPES[type].label}, ${area} м²`;
    $('[data-live-price]').textContent = next.total;

    if (changed && !reducedMotion.matches) {
      for (const el of [total, $('[data-live-price]')]) {
        el.animate([{ opacity: 0.2, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE_OUT });
      }
    }
  }

  range.addEventListener('input', () => {
    const value = Number(range.value);
    // при плъзгане ромбът се закача за площите с публикувана цена
    const mark = ONE_TIME.find((p) => Math.abs(p.area - value) <= SNAP);
    area = mark ? mark.area : value;
    number.value = String(area);
    showRange();
    render();
  });
  // със стрелките се минава през всяка стойност, без закачане
  range.addEventListener('keydown', (e) => {
    const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!move) return;
    e.preventDefault();
    area = clamp(area + move, Number(range.min), Number(range.max));
    number.value = String(area);
    showRange();
    render();
  });
  number.addEventListener('input', () => {
    const value = Number(number.value);
    if (!isArea(value)) return;
    area = value;
    showRange();
    render();
  });
  number.addEventListener('blur', () => {
    number.value = String(area);
  });
  for (const mark of $$('[data-mark]', form)) {
    mark.addEventListener('click', () => {
      area = Number(mark.dataset.mark);
      number.value = String(area);
      showRange();
      render();
    });
  }
  form.addEventListener('change', (e) => {
    if (e.target !== range && e.target !== number) render();
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  $('[data-to-form]').addEventListener('click', () => fillFromCalculator({ service: current.service, area, summary: current.summary }));

  showRange();
  render();
}
