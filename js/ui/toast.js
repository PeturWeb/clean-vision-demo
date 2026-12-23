// Кратко известие долу на екрана, с едно действие по желание
import { $ } from '../lib/env.js';

let timer = 0;

export function toast(text, action) {
  const box = $('[data-toast]');
  clearTimeout(timer);
  box.replaceChildren(Object.assign(document.createElement('span'), { textContent: text }));
  if (action) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: action.label });
    button.addEventListener('click', () => action.run());
    box.append(button);
  }
  box.classList.add('is-on');
  timer = setTimeout(() => box.classList.remove('is-on'), action ? 9000 : 4500);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // без https или без разрешение: стар начин през избран текст
    const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    const host = document.querySelector('dialog[open]') ?? document.body;
    host.append(area);
    area.select();
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch {
      done = false;
    }
    area.remove();
    return done;
  }
}
