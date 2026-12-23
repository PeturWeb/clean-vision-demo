// Какво може и какво иска устройството
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
export const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
