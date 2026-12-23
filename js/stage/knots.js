// Шарката на килима, възел по възел: стъпаловидни ромбове и триъгълници като в чипровските килими,
// в цветовете на логото. В сърцето е прозорецът с четири стъкла.
export const KNOTS = { x: 100, y: 140 };

const DYES = {
  navy: [13, 27, 82],
  royal: [14, 54, 182],
  sky: [92, 132, 232],
  gold: [200, 160, 86],
  light: [235, 212, 160],
  ivory: [240, 234, 220],
};

const HALF_X = KNOTS.x / 2;
const HALF_Y = KNOTS.y / 2;
const step2 = (v) => Math.floor(v / 2) * 2; // стъпала по два възела
const wrap = (v, period) => Math.abs((((v + period / 2) % period) + period) % period - period / 2);

// Кант: насрещни стъпаловидни триъгълници върху слонова кост
function border(along, depth) {
  const outer = step2(wrap(along, 14));
  const inner = step2(wrap(along + 7, 14));
  if (depth < 6 - outer) return depth < 3 - outer ? 'gold' : 'royal';
  if (10 - depth < 6 - inner) return 10 - depth < 3 - inner ? 'gold' : 'navy';
  return 'ivory';
}

function corner(ex, ey) {
  const m = step2(Math.abs(ex - 9.5)) + step2(Math.abs(ey - 9.5));
  if (m < 2) return 'ivory';
  if (m < 4) return 'royal';
  if (m < 6) return 'gold';
  return 'navy';
}

function medallion(x, y) {
  const m = step2(x) + step2(y);
  if (m >= 34) return null;
  // куки навън, по една на всеки осем възела
  if (m >= 30) return wrap(x - y, 8) < 1.6 && x > 3 && y > 3 ? 'gold' : null;
  if (m >= 28) return 'gold';
  if (m >= 24) return 'navy';
  if (m >= 22) return 'light';
  if (m >= 16) return wrap(x - y, 10) < 1.6 ? 'royal' : 'ivory';
  if (m >= 14) return 'gold';
  // прозорецът от логото
  if (x < 7 && y < 7) return x < 1 || y < 1 ? 'navy' : 'ivory';
  return 'navy';
}

function small(x, y, reach) {
  const m = step2(x) + step2(y);
  if (m >= reach) return null;
  if (m >= reach - 2) return 'gold';
  if (m >= reach - 6) return 'navy';
  if (m >= reach - 8) return 'light';
  if (m < 2) return 'ivory';
  return m < 4 ? 'gold' : 'royal';
}

function gem(x, y) {
  const m = x + y;
  if (m > 4) return null;
  return m < 2 ? 'ivory' : 'gold';
}

function knot(i, j) {
  const x = Math.abs(i + 0.5 - HALF_X);
  const y = Math.abs(j + 0.5 - HALF_Y);
  const ex = HALF_X - 0.5 - x;
  const ey = HALF_Y - 0.5 - y;
  const e = Math.min(ex, ey);
  if (e < 2) return 'navy';
  if (e < 3) return 'gold';
  if (e < 4) return 'navy';
  if (e < 15) {
    if (ex < 15 && ey < 15) return corner(ex, ey);
    return ex < ey ? border(y, ex - 4) : border(x, ey - 4);
  }
  if (e < 16) return 'navy';
  if (e < 17) return 'gold';
  if (e < 18) return 'navy';

  // ъгли на полето
  const c = step2(ex - 18) + step2(ey - 18);
  if (c < 12) return c < 4 ? 'gold' : c < 8 ? 'navy' : c < 10 ? 'navy' : 'light';
  return (
    medallion(x, y) ??
    small(x, Math.abs(y - 40), 16) ??
    gem(Math.abs(x - 24), Math.abs(y - 26)) ??
    gem(Math.abs(x - 22), Math.abs(y - 36)) ??
    'royal'
  );
}

export function weave() {
  const data = new Uint8Array(KNOTS.x * KNOTS.y * 4);
  for (let j = 0; j < KNOTS.y; j++) {
    for (let i = 0; i < KNOTS.x; i++) data.set([...DYES[knot(i, j)], 255], (j * KNOTS.x + i) * 4);
  }
  return data;
}
