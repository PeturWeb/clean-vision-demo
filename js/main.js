import { initNav } from './ui/nav.js';
import { initDialogs } from './ui/dialogs.js';
import { initButtons } from './ui/buttons.js';
import { initCards } from './ui/cards.js';
import { initInquiry } from './ui/inquiry.js';
import { initCalculator } from './ui/calculator.js';
import { initLightbox } from './ui/lightbox.js';
import { initMap } from './ui/map.js';
import { initMotion } from './ui/motion.js';
import { initStage } from './stage/index.js';

// Всяка част тръгва отделно: ако една се счупи, останалите работят
const parts = { initNav, initDialogs, initButtons, initCards, initInquiry, initCalculator, initLightbox, initMap, initMotion, initStage };

for (const [name, start] of Object.entries(parts)) {
  try {
    start();
  } catch (error) {
    console.error(`${name}:`, error);
  }
}
