// Цените от публикациите на фирмата. Тук няма формули: ако за избора няма публикувана цена, отговорът е „по оферта“.

export const ONE_TIME = [
  { area: 50, price: 70 },
  { area: 70, price: 80 },
  { area: 100, price: 95 },
];

export const SUBSCRIPTION = { area: 100, visits: 4, month: 200, visit: 50 };

export const TYPES = {
  apartament: { label: 'Апартамент', home: true },
  kashta: { label: 'Къща', home: true },
  ofis: { label: 'Офис', home: false },
  obekt: { label: 'Друг обект', home: false },
};

export const EXTRAS = {
  prozortsi: 'Прозорци',
  furna: 'Фурна отвътре',
  hladilnik: 'Хладилник отвътре',
  mebel: 'Пране на мека мебел',
  para: 'Парно почистване на баня',
};

export const ON_REQUEST = 'по оферта';
export const euro = (n) => `${n} €`;
export const isArea = (n) => Number.isInteger(n) && n >= 1 && n <= 100000;

// Услугата във формата, която отговаря на избора в калкулатора
export function serviceFor({ type, kind }) {
  if (kind === 'abonament') return 'Абонаментна поддръжка';
  if (kind === 'remont') return 'Почистване след ремонт';
  return TYPES[type].home ? 'Домове и апартаменти' : 'Офиси и бизнес обекти';
}

function whyNoPrice({ type, kind, area }) {
  if (kind === 'remont') return 'Почистването след ремонт зависи от състоянието на имота, затова първо идваме на безплатен оглед.';
  if (!TYPES[type].home) return 'За офиси и други обекти правим оферта след безплатен оглед.';
  if (kind === 'abonament') {
    const s = SUBSCRIPTION;
    return `Публикуваният ни пример е за ${s.area} м² с ${s.visits} посещения месечно: ${euro(s.month)} на месец. За Вашия избор ще направим оферта.`;
  }
  const below = ONE_TIME.filter((p) => p.area < area).at(-1);
  const above = ONE_TIME.find((p) => p.area > area);
  const known = [below, above].filter(Boolean).map((p) => `${p.area} м² са ${euro(p.price)}`);
  return `За сравнение: ${known.join(', а ')}. За Вашата площ ще направим оферта след безплатен оглед.`;
}

export function quote({ type, kind, visits = 4, area, extras = [] }) {
  const { label, home } = TYPES[type];
  const what = {
    ednokratno: 'Еднократно почистване',
    abonament: `Абонамент с ${visits} посещения месечно`,
    remont: 'Почистване след ремонт',
  }[kind];

  let price = null;
  let perVisit = null;
  if (home && kind === 'ednokratno') price = ONE_TIME.find((p) => p.area === area)?.price ?? null;
  if (home && kind === 'abonament' && area === SUBSCRIPTION.area && visits === SUBSCRIPTION.visits) {
    price = SUBSCRIPTION.month;
    perVisit = SUBSCRIPTION.visit;
  }

  const added = extras.filter((e) => EXTRAS[e]);
  const rows = [
    { text: `${what}, ${label.toLowerCase()}, ${area} м²`, price: price === null ? ON_REQUEST : euro(price) },
    ...added.map((e) => ({ text: EXTRAS[e], price: ON_REQUEST })),
  ];

  const sub = [];
  if (perVisit !== null) sub.push(`на месец, по ${euro(perVisit)} на посещение`);
  if (price !== null && added.length) sub.push(`плюс ${added.length === 1 ? 'добавената услуга' : 'добавените услуги'} по оферта`);

  return {
    price,
    rows,
    total: price === null ? 'По оферта' : euro(price),
    sub: sub.join(', '),
    note: price === null ? whyNoPrice({ type, kind, area }) : 'Цената е ориентировъчна и се потвърждава след безплатен оглед.',
    service: serviceFor({ type, kind }),
    summary: [
      rows[0].text,
      added.length ? `плюс: ${added.map((e) => EXTRAS[e].toLowerCase()).join(', ')}` : '',
      price === null ? 'цена по оферта' : `ориентировъчно ${euro(price)}${perVisit !== null ? ' на месец' : ''}${added.length ? ' без добавките' : ''}`,
    ]
      .filter(Boolean)
      .join('; '),
  };
}
