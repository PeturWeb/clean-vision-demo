// Меню, политика и преглед на снимки ползват <dialog>: браузърът сам държи фокуса и клавиша Esc
import { $$ } from '../lib/env.js';

const root = document.documentElement;
const timers = new WeakMap();

export function openDialog(dialog) {
  clearTimeout(timers.get(dialog));
  if (!dialog.open) {
    root.style.setProperty('--gutter', `${window.innerWidth - root.clientWidth}px`);
    dialog.showModal();
    root.classList.add('has-dialog');
  }
  requestAnimationFrame(() => dialog.classList.add('is-open'));
}

export function closeDialog(dialog) {
  if (!dialog.open) return;
  dialog.classList.remove('is-open');
  clearTimeout(timers.get(dialog));
  timers.set(dialog, setTimeout(() => dialog.close(), 240));
}

export function initDialogs() {
  for (const button of $$('[data-open]')) {
    button.addEventListener('click', () => openDialog(document.getElementById(button.dataset.open)));
  }

  for (const dialog of $$('dialog')) {
    dialog.addEventListener('close', () => {
      dialog.classList.remove('is-open');
      if (!$$('dialog[open]').length) root.classList.remove('has-dialog');
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeDialog(dialog);
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) closeDialog(dialog);
      // линк към секция: първо пускаме страницата, после браузърът превърта до нея
      const link = e.target.closest('a[href^="#"]');
      if (link) {
        dialog.classList.remove('is-open');
        dialog.close();
      }
    });
  }
}
