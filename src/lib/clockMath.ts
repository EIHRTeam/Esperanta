export type ClockAngles = {
  second: number;
  minute: number;
  hour: number;
};

export function getClockAngles(date: Date): ClockAngles {
  const seconds = date.getSeconds();
  const minutes = date.getMinutes();
  const hours = date.getHours() % 12;

  return {
    second: seconds * 6,
    minute: minutes * 6 + seconds * 0.1,
    hour: hours * 30 + minutes * 0.5 + seconds * (0.5 / 60),
  };
}

export function getContinuousClockAngles(date: Date): ClockAngles {
  const seconds = date.getSeconds() + date.getMilliseconds() / 1000;
  const minutes = date.getMinutes();
  const hours = date.getHours() % 12;

  return {
    second: date.getSeconds() * 6,
    minute: minutes * 6 + seconds * 0.1,
    hour: hours * 30 + minutes * 0.5 + seconds * (0.5 / 60),
  };
}

export function normalizeAngle(angle: number) {
  const normalized = angle % 360;

  return normalized < 0 ? normalized + 360 : normalized;
}

export function clockwiseDelta(from: number, to: number) {
  let delta = (normalizeAngle(to) - normalizeAngle(from)) % 360;

  if (delta < 0) {
    delta += 360;
  }

  return delta;
}

export function interpolateClockwiseAngle(from: number, to: number, progress: number) {
  return from + clockwiseDelta(from, to) * progress;
}
