import { DESIGN } from "./layout";

export type CanvasColorSpaceMode = "srgb" | "display-p3";

export type CurvePoint = {
  input: number;
  output: number;
};

export type HandTuning = {
  durationMs: number;
  overshootDeg: number;
};

export type ClockTuning = {
  centerX: number;
  centerY: number;
  clockScale: number;
  colorSpace: CanvasColorSpaceMode;
  debug: boolean;
  secondCurve: CurvePoint[];
  minuteExposure: number;
  hourExposure: number;
  second: HandTuning;
  minute: HandTuning;
  hour: HandTuning;
};

export const DEFAULT_CLOCK_COLOR_SPACE: CanvasColorSpaceMode = "srgb";

const DEFAULT_SECOND_CURVE: CurvePoint[] = [
  { input: 0, output: 0 },
  { input: 30, output: 128 },
  { input: 56, output: 252 },
  { input: 255, output: 255 },
];

const DEFAULT_TUNING: ClockTuning = {
  centerX: DESIGN.width / 2,
  centerY: DESIGN.height / 2,
  clockScale: 1,
  colorSpace: DEFAULT_CLOCK_COLOR_SPACE,
  debug: false,
  secondCurve: DEFAULT_SECOND_CURVE,
  minuteExposure: 7.5,
  hourExposure: 7.5,
  second: {
    durationMs: 420,
    overshootDeg: 0.5,
  },
  minute: {
    durationMs: 520,
    overshootDeg: 0.11,
  },
  hour: {
    durationMs: 620,
    overshootDeg: 0.03,
  },
};

export function getClockTuning(search = readCurrentSearch()): ClockTuning {
  const params = new URLSearchParams(search);

  return {
    ...DEFAULT_TUNING,
    centerX: readFiniteNumber(params, "clockX", DEFAULT_TUNING.centerX),
    centerY: readFiniteNumber(params, "clockY", DEFAULT_TUNING.centerY),
    clockScale: readFiniteNumber(params, "clockScale", DEFAULT_TUNING.clockScale, 0.35, 2.5),
    debug: params.get("clockDebug") === "1",
    secondCurve: readCurve(params.get("secondCurve")) ?? DEFAULT_SECOND_CURVE,
    minuteExposure: readFiniteNumber(params, "minuteExposure", DEFAULT_TUNING.minuteExposure, 0, 8),
    hourExposure: readFiniteNumber(params, "hourExposure", DEFAULT_TUNING.hourExposure, 0, 8),
  };
}

function readCurrentSearch() {
  if (typeof window === "undefined") {
    return "";
  }

  return window.location.search;
}

function readFiniteNumber(
  params: URLSearchParams,
  name: string,
  fallback: number,
  min = -Infinity,
  max = Infinity,
) {
  const rawValue = params.get(name);

  if (rawValue === null || rawValue.trim() === "") {
    return fallback;
  }

  const value = Number(rawValue);

  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, value));
}

function readCurve(value: string | null): CurvePoint[] | null {
  if (!value) {
    return null;
  }

  const points = value
    .split(",")
    .map((point) => {
      const [input, output] = point.split(":").map(Number);

      if (!Number.isFinite(input) || !Number.isFinite(output)) {
        return null;
      }

      return {
        input: clampByte(input),
        output: clampByte(output),
      };
    })
    .filter((point): point is CurvePoint => point !== null)
    .slice()
    .sort((a, b) => a.input - b.input);

  return points.length >= 2 ? points : null;
}

function clampByte(value: number) {
  return Math.min(255, Math.max(0, Math.round(value)));
}
