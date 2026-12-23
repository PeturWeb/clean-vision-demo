// Плавно догонване на курсора. Работи само докато има какво да догонва.
export function follow(apply, speed = 0.16) {
  const now = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let raf = 0;
  let last = 0;

  const step = (time) => {
    const k = 1 - (1 - speed) ** Math.min(4, (time - last) / 16.7);
    last = time;
    now.x += (goal.x - now.x) * k;
    now.y += (goal.y - now.y) * k;
    const resting = Math.hypot(goal.x - now.x, goal.y - now.y) < 0.02;
    if (resting) Object.assign(now, goal);
    apply(now.x, now.y);
    raf = resting ? 0 : requestAnimationFrame(step);
  };

  return (x, y) => {
    goal.x = x;
    goal.y = y;
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  };
}
