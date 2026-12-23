// Анимации при превъртане. Движат се само transform и opacity.
import { gsap, ScrollTrigger } from '../lib/gsap.js';
import { $, $$ } from '../lib/env.js';

const once = (trigger, start = 'top 82%') => ({ trigger, start, once: true });

// Заглавието се открива отляво надясно зад тънко златно перо, като стъкло под чистачка:
// кутията влиза отляво, а текстът в нея се движи наобратно и стои на място.
function wipeHeading(h) {
  const inner = document.createElement('span');
  inner.className = 'wipe__in';
  inner.append(...h.childNodes);
  h.append(inner);
  h.classList.add('wipe', 'is-ready');
  gsap
    .timeline({
      scrollTrigger: once(h, 'top 86%'),
      defaults: { duration: 0.95, ease: 'power3.inOut' },
      onComplete: () => {
        h.classList.remove('is-ready');
        gsap.set([h, inner], { clearProps: 'all' });
      },
    })
    .fromTo(h, { xPercent: -100 }, { xPercent: 0 }, 0)
    .fromTo(inner, { xPercent: 100 }, { xPercent: 0 }, 0)
    .to(h, { '--blade': 0, duration: 0.25, ease: 'none' }, 0.8);
}

function rule(el) {
  const [left, right] = $$('i', el);
  gsap
    .timeline({ scrollTrigger: once(el, 'top 92%'), defaults: { duration: 1.1, ease: 'power3.out' } })
    .from([left, right], { scaleX: 0 }, 0.1)
    .from($('.gem', el), { rotationY: 180, opacity: 0, duration: 0.8 }, 0);
}

function wall(el) {
  const panes = $$('.pane', el);
  gsap.set(panes, { opacity: 0, rotationX: -22, transformPerspective: 900, transformOrigin: '50% 0%' });
  ScrollTrigger.batch(panes, {
    start: 'top 90%',
    once: true,
    onEnter: (group) => gsap.to(group, { opacity: 1, rotationX: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07, clearProps: 'transform,opacity,perspective' }),
  });
}

// Прозорците на фасадата светват един по един, в реда на дните
function facade(el) {
  const lit = $$('.on', el);
  gsap.fromTo(lit, { '--lit': 0 }, { '--lit': 1, duration: 0.5, ease: 'power2.out', stagger: 0.12, scrollTrigger: once(el, 'top 74%') });
}

function steps(el) {
  const line = $('.steps__line i', el);
  const items = $$('.step', el);
  const media = gsap.matchMedia();
  const build = (axis) => {
    const tl = gsap.timeline({ paused: true });
    // линията върви със скрола, но само напред: изминатото остава начертано
    let reached = 0;
    ScrollTrigger.create({
      trigger: el,
      start: 'top 78%',
      end: axis === 'scaleX' ? 'top 28%' : 'bottom 62%',
      onUpdate: ({ progress }) => {
        if (progress <= reached) return;
        reached = progress;
        gsap.to(tl, { progress, duration: 0.6, ease: 'power2.out', overwrite: true });
      },
    });
    tl.fromTo(line, { [axis]: 0 }, { [axis]: 1, ease: 'none', duration: 1 }, 0);
    items.forEach((item, i) => tl.from($('.gem', item), { scale: 0.4, opacity: 0.15, rotationY: 120, duration: 0.14, ease: 'power2.out' }, (i / items.length) * 0.95));
  };
  media.add('(min-width: 761px)', () => build('scaleX'));
  media.add('(max-width: 760px)', () => build('scaleY'));
}

// Кадрите се откриват, като че ли някой дръпва перде от тъмно стъкло
function shots(el) {
  const covers = $$('[data-shot]', el).map((a) => {
    const cover = document.createElement('i');
    cover.className = 'cover';
    a.append(cover);
    return cover;
  });
  ScrollTrigger.batch(covers, {
    start: 'top 88%',
    once: true,
    onEnter: (group) => gsap.to(group, { xPercent: 101, duration: 0.9, ease: 'power3.inOut', stagger: 0.08, onComplete: () => group.forEach((c) => c.remove()) }),
  });
}

function bigWindow(el) {
  gsap
    .timeline({ scrollTrigger: once(el, 'top 72%') })
    .from($$('.light', el), { opacity: 0.12, duration: 0.8, ease: 'power2.out', stagger: 0.14 }, 0)
    .from($('.bigwin__gem', el), { opacity: 0, rotationY: 160, duration: 0.9, ease: 'power3.out' }, 0.35);
}

function counter(el) {
  const goal = Number(el.dataset.count);
  const digits = Number(el.dataset.decimals ?? 0);
  const suffix = el.dataset.suffix ?? '';
  const text = (n) => n.toFixed(digits).replace('.', ',') + suffix;
  const state = { n: 0 };
  // екранният четец чува крайната стойност, а не броенето
  el.setAttribute('aria-label', text(goal));
  gsap.to(state, {
    n: goal,
    duration: 1.5,
    ease: 'power3.out',
    scrollTrigger: once(el, 'top 88%'),
    onUpdate: () => (el.textContent = text(state.n)),
    onStart: () => (el.textContent = text(0)),
  });
}

export function initMotion() {
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    $$('[data-wipe]').forEach(wipeHeading);
    $$('[data-rule]').forEach(rule);
    $$('[data-wall]').forEach(wall);
    $$('[data-facade]').forEach(facade);
    $$('[data-steps]').forEach(steps);
    $$('[data-shots]').forEach(shots);
    $$('[data-bigwin]').forEach(bigWindow);
    $$('[data-count]').forEach(counter);
  });
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}
