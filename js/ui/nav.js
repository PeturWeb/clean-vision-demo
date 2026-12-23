// Горното меню: плътен фон след началото и отбелязана текуща секция
import { $, $$ } from '../lib/env.js';

export function initNav() {
  const top = $('[data-top]');
  const hints = $$('.hero__cue, .tilt-ask');
  const mark = () => {
    const moved = window.scrollY > 24;
    top.classList.toggle('is-solid', moved);
    hints.forEach((hint) => hint.classList.toggle('is-gone', moved));
  };
  mark();
  window.addEventListener('scroll', mark, { passive: true });

  const links = new Map($$('[data-nav] a').map((a) => [a.hash.slice(1), a]));
  const watch = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const link = links.get(e.target.id);
        if (e.isIntersecting) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    },
    { rootMargin: '-42% 0px -56% 0px' },
  );
  for (const id of links.keys()) {
    const section = document.getElementById(id);
    if (section) watch.observe(section);
  }
}
