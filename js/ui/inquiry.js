// Запитване: проверява полетата, подрежда съобщението и го дава на човека да го изпрати.
// Нищо не се нарича „изпратено“, освен ако бъдещият сървър не го е потвърдил.
import { $, $$, reducedMotion, finePointer } from '../lib/env.js';
import { EMAIL, FORM_ENDPOINT, PHONE_TEXT, VIBER, WHATSAPP } from '../config.js';
import { isArea } from '../prices.js';
import { copyText } from './toast.js';

let form = null;
let choice = '';
let ready = false;

const value = (name) => form.elements[name].value.trim();
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function isPhone(text) {
  if (/[^\d\s()+\-./]/.test(text)) return false;
  const digits = text.replace(/\D/g, '');
  const international = /^\s*(\+|00)/.test(text);
  return international ? digits.length >= 10 && digits.length <= 15 : digits.startsWith('0') && digits.length >= 9 && digits.length <= 10;
}

const rules = {
  ime: () => (value('ime').length < 2 ? 'Напишете името си.' : ''),
  telefon: () => {
    if (!value('telefon')) return 'Напишете телефон, на който да Ви се обадим.';
    return isPhone(value('telefon')) ? '' : 'Проверете номера. Трябва да започва с 0 или +, например 08 и още осем цифри.';
  },
  usluga: () => (value('usluga') ? '' : 'Изберете услуга.'),
  plosht: () => {
    const field = form.elements.plosht;
    if (!field.value && !field.validity.badInput) return '';
    return isArea(Number(field.value)) && !field.validity.badInput ? '' : 'Напишете площта като цяло число, например 70.';
  },
  data: () => {
    const field = form.elements.data;
    if (field.validity.badInput) return 'Попълнете цялата дата.';
    return field.value && field.value < today() ? 'Изберете днешна или бъдеща дата.' : '';
  },
  saglasie: () => (form.elements.saglasie.checked ? '' : 'Отбележете съгласието, за да подготвим съобщението.'),
};

function check(name) {
  const field = form.elements[name];
  const error = rules[name]();
  const box = field.closest('.field').querySelector('.field__err');
  box.textContent = error;
  box.hidden = !error;
  if (error) {
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', box.id);
  } else {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  }
  return !error;
}

function dateText(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y} г.`;
}

export function message() {
  const lines = [
    ['Име', value('ime')],
    ['Телефон', value('telefon')],
    ['Услуга', value('usluga')],
    ['Площ', isArea(Number(value('plosht'))) ? `${value('plosht')} м²` : ''],
    ['Квартал', value('kvartal')],
    ['Желана дата', value('data') ? dateText(value('data')) : ''],
  ]
    .filter(([, text]) => text)
    .map(([label, text]) => `${label}: ${text}`);
  return [
    'Здравейте! Искам безплатен оглед.',
    lines.join('\n'),
    choice ? `Избор от сайта: ${choice}.` : '',
    value('saobshtenie') ? `Съобщение: ${value('saobshtenie')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function status(text) {
  $('[data-status]').textContent = text;
}

function refresh() {
  const text = message();
  $('[data-preview]').textContent = text;
  $('[data-send-wa]').href = `${WHATSAPP}?text=${encodeURIComponent(text)}`;
  $('[data-send-mail]').href = `mailto:${EMAIL}?subject=${encodeURIComponent('Запитване за оглед от сайта')}&body=${encodeURIComponent(text.replaceAll('\n', '\r\n'))}`;
}

function setReady(on) {
  ready = on;
  $('[data-send]').hidden = !on;
  $('[data-letter-hint]').hidden = on;
  $('[data-letter-title]').textContent = on ? 'Съобщението е готово' : 'Вашето съобщение';
}

function showLetter() {
  const letter = $('[data-letter]');
  letter.focus({ preventScroll: true });
  const { top, bottom } = letter.getBoundingClientRect();
  if (top < 60 || bottom > window.innerHeight) letter.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

async function sendToServer(button) {
  const data = Object.fromEntries(['ime', 'telefon', 'usluga', 'plosht', 'kvartal', 'data', 'saobshtenie'].map((n) => [n, value(n)]));
  button.disabled = true;
  try {
    const answer = await fetch(FORM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, izbor: choice, tekst: message() }),
    });
    if (!answer.ok) throw new Error(`Код ${answer.status}`);
    setReady(false);
    $('[data-letter-title]').textContent = 'Получихме запитването Ви';
    $('[data-letter-hint]').textContent = `Ако е спешно, обадете се на ${PHONE_TEXT}.`;
  } catch {
    setReady(true);
    status('Запитването не тръгна от сайта. Изпратете същия текст по един от тези начини:');
  } finally {
    button.disabled = false;
  }
}

function onSubmit(e) {
  e.preventDefault();
  const wrong = Object.keys(rules).filter((name) => !check(name));
  if (wrong.length) {
    setReady(false);
    form.elements[wrong[0]].focus();
    return;
  }
  refresh();
  if (FORM_ENDPOINT) {
    sendToServer($('[type="submit"]', form)).then(showLetter);
    return;
  }
  setReady(true);
  status('Още не е изпратено. Изберете как да ни го пратите:');
  showLetter();
}

// Останалите секции пълнят формата през тези две функции
export function chooseService(service) {
  const select = form.elements.usluga;
  const option = [...select.options].find((o) => o.value === service);
  if (option) select.value = service;
  check('usluga');
  refresh();
}

function setChoice(text) {
  choice = text;
  $('[data-picked]').hidden = !text;
  $('[data-picked-text]').textContent = text;
  refresh();
}

export function goToForm() {
  document.getElementById('zapitvane').scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  // на телефон фокус в полето отваря клавиатурата, преди човек да е видял какво е пренесено
  const target = finePointer.matches ? form.elements.ime : $('[data-picked]');
  target.focus({ preventScroll: true });
}

export function fillFromCalculator({ service, area, summary }) {
  form.elements.plosht.value = String(area);
  check('plosht');
  chooseService(service);
  setChoice(summary);
  goToForm();
}

export function initInquiry() {
  form = $('[data-form]');
  form.elements.data.min = today();

  form.addEventListener('submit', onSubmit);
  form.addEventListener('input', (e) => {
    const { name } = e.target;
    // грешката изчезва веднага щом полето се оправи, но не се появява, докато човек пише
    if (rules[name] && e.target.hasAttribute('aria-invalid')) check(name);
    refresh();
    if (ready && Object.values(rules).some((rule) => rule())) setReady(false);
  });
  form.addEventListener('change', (e) => {
    const { name } = e.target;
    if (rules[name] && (e.target.value || e.target.type === 'checkbox')) check(name);
  });

  $('[data-picked-clear]').addEventListener('click', () => setChoice(''));

  $('[data-send-wa]').addEventListener('click', () => status('Отваряме WhatsApp с готовия текст. Съобщението тръгва, когато го изпратите оттам.'));
  $('[data-send-mail]').addEventListener('click', () => status('Отваряме пощата Ви с готовия текст. Писмото тръгва, когато го изпратите оттам.'));
  $('[data-send-viber]').addEventListener('click', async (e) => {
    const button = e.currentTarget;
    if (button.dataset.copied === message()) {
      window.location.href = VIBER;
      status('Поставете текста в чата във Viber и го изпратете.');
      return;
    }
    if (await copyText(message())) {
      button.dataset.copied = message();
      $('span', button).textContent = 'Отвори Viber';
      status('Текстът е копиран. Отворете Viber, поставете го в чата и го изпратете.');
    } else {
      status(`Браузърът не позволи копиране. Маркирайте текста по-горе и го пратете на ${PHONE_TEXT} във Viber.`);
      getSelection().selectAllChildren($('[data-preview]'));
    }
  });
  form.addEventListener('input', () => {
    $('[data-send-viber] span').textContent = 'Копирай за Viber';
  });

  for (const link of $$('[data-service]')) {
    link.addEventListener('click', () => {
      setChoice('');
      chooseService(link.dataset.service);
    });
  }
  for (const link of $$('[data-plan]')) {
    link.addEventListener('click', () => {
      chooseService('Абонаментна поддръжка');
      setChoice(`план ${link.dataset.plan}, ${link.dataset.visits} посещения месечно`);
    });
  }
  refresh();
}
