// Пътят на екстрактора: пет ивици, всяка от далечния към близкия край на килима.
// Един и същ е за 3D сцената и за варианта без WebGL.
export const LANES = 5;

const PULL = [1.15, 0.86, 0.74, 0.68, 0.76]; // първата ивица е по-бавна, за да се разбере какво става
const HOP = 0.34; // вдигане и връщане до далечния край на следващата
const LAND = 0.35;
const LIFT = 0.16;
const TEASE = 0.2; // толкова от първата ивица се изчиства само, преди да натиснат бутона

const smooth = (t) => t * t * (3 - 2 * t);
const glide = (t) => 0.5 - Math.cos(Math.PI * t) / 2;
const laneX = (i) => (i + 0.5) / LANES;

export function createSweep() {
  const fronts = new Float32Array(LANES).fill(1); // докъде е стигнал екстракторът: 1 далечен край, 0 близък
  const tool = { x: laneX(0), y: 1, lift: LIFT, on: 0, pulling: false, lane: 0 };
  let steps = [];
  let doneAt = 0; // краят на последната ивица, преди екстракторът да се прибере

  // Пътят започва от мястото, на което е екстракторът сега: натискане по средата на пробата не прави скок
  function plan({ until = null } = {}) {
    steps = [];
    let at = 0;
    const add = (kind, lane, duration, from, to) => {
      steps.push({ kind, lane, start: at, duration, from, to, lift: tool.lift, on: tool.on });
      at += duration;
    };
    const first = fronts[0];
    if (tool.on < 1 || tool.lift > 0) add('land', 0, LAND, first, first);
    if (until !== null) {
      add('pull', 0, 0.6, first, until);
      return at;
    }
    add('pull', 0, PULL[0] * Math.max(0.4, first), first, 0);
    for (let i = 1; i < LANES; i++) {
      add('hop', i, HOP, 0, 1);
      add('pull', i, PULL[i], 1, 0);
    }
    doneAt = at;
    add('leave', LANES - 1, 0.5, 0, 0);
    return at;
  }

  function seek(t) {
    for (const s of steps) {
      const k = Math.min(1, Math.max(0, (t - s.start) / s.duration));
      if (t < s.start) break;
      tool.lane = s.lane;
      tool.pulling = false;
      if (s.kind === 'land') {
        tool.x = laneX(0);
        tool.y = s.from;
        tool.lift = s.lift * (1 - smooth(k));
        tool.on = s.on + (1 - s.on) * smooth(Math.min(1, k * 1.6));
      } else if (s.kind === 'pull') {
        tool.x = laneX(s.lane);
        tool.y = s.from + (s.to - s.from) * glide(k);
        tool.lift = 0;
        tool.on = 1;
        tool.pulling = k < 1;
        fronts[s.lane] = tool.y;
      } else if (s.kind === 'hop') {
        tool.x = laneX(s.lane - 1) + (laneX(s.lane) - laneX(s.lane - 1)) * smooth(k);
        tool.y = smooth(k);
        tool.lift = LIFT * Math.sin(Math.PI * k);
      } else {
        tool.lift = LIFT * 1.6 * smooth(k);
        tool.on = 1 - smooth(Math.max(0, k * 1.4 - 0.4));
      }
    }
  }

  function put(front) {
    fronts.fill(front);
    Object.assign(tool, { on: 0, lift: LIFT, pulling: false });
  }

  return {
    fronts,
    tool,
    seek,
    isDone: (t) => t >= doneAt,
    clean: () => plan(),
    tease: () => plan({ until: 1 - TEASE }),
    share: () => fronts.reduce((sum, f) => sum + (1 - Math.min(1, Math.max(0, f))), 0) / LANES,
    // целият килим наведнъж: чист или пак мръсен, без екстрактор
    finish: () => put(0),
    reset: () => put(1),
  };
}
