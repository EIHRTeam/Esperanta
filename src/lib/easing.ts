export function backOut(t: number, overshoot = 1.7) {
  const clamped = Math.min(1, Math.max(0, t));
  const x = clamped - 1;

  return 1 + x * x * ((overshoot + 1) * x + overshoot);
}

export function easeOutCubic(t: number) {
  const clamped = Math.min(1, Math.max(0, t));
  const x = 1 - clamped;

  return 1 - x * x * x;
}
