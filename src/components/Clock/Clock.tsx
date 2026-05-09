import { useEffect, useRef } from "react";
import { getClockAngles, type ClockAngles } from "../../lib/clockMath";
import { easeOutCubic } from "../../lib/easing";
import { DESIGN } from "../../lib/layout";
import {
  getClockTuning,
  type CanvasColorSpaceMode,
  type ClockTuning,
  type CurvePoint,
  type HandTuning,
} from "../../lib/clockTuning";
import "./Clock.css";

type ClockProps = {
  date: Date;
  backgroundSrc: string;
};

type HandName = keyof ClockAngles;

type ClockResources = {
  width: number;
  height: number;
  scale: number;
  colorSpace: CanvasColorSpaceMode;
  sourceContext: CanvasRenderingContext2D;
};

type AnimatedHand = {
  current: number;
  from: number;
  to: number;
  startedAt: number;
  texture: HandTexture | null;
};

type AnimatedHands = Record<HandName, AnimatedHand>;

type HandTexture = {
  x: number;
  y: number;
  canvas: HTMLCanvasElement;
};

type HandTextureRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Point = {
  x: number;
  y: number;
};

type HandSpec = {
  length: number;
  backLength: number;
  width: number;
  tipWidth: number;
  alpha: number;
};

const HAND_SPECS: Record<HandName, HandSpec> = {
  hour: {
    length: 390,
    backLength: 185,
    width: 34,
    tipWidth: 26,
    alpha: 0.9,
  },
  minute: {
    length: 560,
    backLength: 210,
    width: 32,
    tipWidth: 22,
    alpha: 0.95,
  },
  second: {
    length: 520,
    backLength: 320,
    width: 11,
    tipWidth: 8,
    alpha: 0.96,
  },
};

const HAND_TUNINGS: Record<HandName, (tuning: ClockTuning) => HandTuning> = {
  hour: (tuning) => tuning.hour,
  minute: (tuning) => tuning.minute,
  second: (tuning) => tuning.second,
};

const HAND_ORDER: HandName[] = ["hour", "minute", "second"];
const DEBUG_BBOX_STROKES: Record<HandName, string> = {
  hour: "rgba(92, 184, 255, 0.72)",
  minute: "rgba(76, 255, 56, 0.72)",
  second: "rgba(255, 255, 160, 0.88)",
};
const RENDER_WIDTH = DESIGN.width * DESIGN.assetScale;
const RENDER_HEIGHT = DESIGN.height * DESIGN.assetScale;

export function Clock({ date, backgroundSrc }: ClockProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tuningRef = useRef<ClockTuning>(getClockTuning());
  const resourcesRef = useRef<ClockResources | null>(null);
  const handsRef = useRef<AnimatedHands | null>(null);
  const latestDateRef = useRef(date);
  const rafRef = useRef(0);

  function syncClockToDate(nextDate: Date) {
    const resources = resourcesRef.current;

    if (!resources) {
      return;
    }

    handsRef.current = createInitialHands(getClockAngles(nextDate));
    refreshHandTextures(handsRef.current, resources, tuningRef.current);
    drawClock(canvasRef.current, resources, handsRef.current, tuningRef.current);
  }

  function startHandAnimation(angles: ClockAngles) {
    const resources = resourcesRef.current;
    const hands = handsRef.current;

    if (!resources || !hands || document.hidden) {
      return;
    }

    const startedAt = performance.now();

    for (const handName of HAND_ORDER) {
      const hand = hands[handName];
      const target = unwrapClockwiseAngle(hand.current, angles[handName]);

      hand.from = hand.current;
      hand.to = target;
      hand.startedAt = startedAt;
      hand.texture = createHandTexture(resources, tuningRef.current, handName, [
        hand.from,
        hand.to,
        hand.to + HAND_TUNINGS[handName](tuningRef.current).overshootDeg,
      ]);
    }

    if (rafRef.current !== 0) {
      window.cancelAnimationFrame(rafRef.current);
    }

    const tick = (now: number) => {
      let finished = true;

      for (const handName of HAND_ORDER) {
        const hand = hands[handName];
        const handTuning = HAND_TUNINGS[handName](tuningRef.current);
        const elapsed = now - hand.startedAt;
        const progress = Math.min(1, elapsed / handTuning.durationMs);

        hand.current = getOvershootAngle(hand.from, hand.to, progress, handTuning.overshootDeg);

        if (progress < 1) {
          finished = false;
        }
      }

      drawClock(canvasRef.current, resources, hands, tuningRef.current);

      if (finished) {
        for (const handName of HAND_ORDER) {
          hands[handName].current = hands[handName].to;
        }

        drawClock(canvasRef.current, resources, hands, tuningRef.current);
        rafRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    canvas.width = RENDER_WIDTH;
    canvas.height = RENDER_HEIGHT;
  }, []);

  useEffect(() => {
    latestDateRef.current = date;
  }, [date]);

  useEffect(() => {
    let cancelled = false;
    const tuning = tuningRef.current;

    void buildClockResources(backgroundSrc, tuning)
      .then((resources) => {
        if (cancelled) {
          return;
        }

        resourcesRef.current = resources;
        syncClockToDate(latestDateRef.current);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }

        console.error(error);
      });

    return () => {
      cancelled = true;
    };
  }, [backgroundSrc]);

  useEffect(() => {
    const resources = resourcesRef.current;

    if (!resources) {
      return;
    }

    const angles = getClockAngles(date);

    if (!handsRef.current) {
      handsRef.current = createInitialHands(angles);
      refreshHandTextures(handsRef.current, resources, tuningRef.current);
      drawClock(canvasRef.current, resources, handsRef.current, tuningRef.current);
      return;
    }

    startHandAnimation(angles);
  }, [date]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (!document.hidden) {
        syncClockToDate(new Date());
      } else if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);

      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return <canvas ref={canvasRef} className="clockCanvas" aria-hidden="true" />;
}

function createInitialHands(angles: ClockAngles): AnimatedHands {
  return {
    hour: createInitialHand(angles.hour),
    minute: createInitialHand(angles.minute),
    second: createInitialHand(angles.second),
  };
}

function createInitialHand(angle: number): AnimatedHand {
  return {
    current: angle,
    from: angle,
    to: angle,
    startedAt: 0,
    texture: null,
  };
}

function unwrapClockwiseAngle(from: number, to: number) {
  const normalizedFrom = ((from % 360) + 360) % 360;
  const normalizedTo = ((to % 360) + 360) % 360;
  let delta = normalizedTo - normalizedFrom;

  if (delta < 0) {
    delta += 360;
  }

  return from + delta;
}

function getOvershootAngle(from: number, to: number, progress: number, overshootDeg: number) {
  const delta = to - from;

  if (progress >= 1) {
    return to;
  }

  if (progress < 0.72) {
    const phaseProgress = easeOutCubic(progress / 0.72);

    return from + (delta + overshootDeg) * phaseProgress;
  }

  const settleProgress = easeOutCubic((progress - 0.72) / 0.28);

  return to + overshootDeg * (1 - settleProgress);
}

async function buildClockResources(
  backgroundSrc: string,
  tuning: ClockTuning,
): Promise<ClockResources> {
  const image = await loadImage(backgroundSrc);
  const sourceCanvas = createCanvas(RENDER_WIDTH, RENDER_HEIGHT, tuning.colorSpace, true);
  const sourceContext = get2dContext(sourceCanvas, tuning.colorSpace, true);

  drawRotatedCover(sourceContext, image, RENDER_WIDTH, RENDER_HEIGHT);

  return {
    width: RENDER_WIDTH,
    height: RENDER_HEIGHT,
    scale: DESIGN.assetScale,
    colorSpace: tuning.colorSpace,
    sourceContext,
  };
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();

    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load clock source ${src}`));
    image.src = src;
  });
}

function createCanvas(
  width: number,
  height: number,
  colorSpace: CanvasColorSpaceMode,
  willReadFrequently = false,
) {
  const canvas = document.createElement("canvas");

  canvas.width = width;
  canvas.height = height;
  get2dContext(canvas, colorSpace, willReadFrequently);

  return canvas;
}

function get2dContext(
  canvas: HTMLCanvasElement,
  colorSpace: CanvasColorSpaceMode,
  willReadFrequently = false,
) {
  const context = canvas.getContext("2d", {
    colorSpace,
    willReadFrequently,
  } as CanvasRenderingContext2DSettings);

  if (!context) {
    throw new Error("Canvas 2D context is unavailable");
  }

  return context;
}

function drawRotatedCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.naturalHeight, height / image.naturalWidth);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;

  context.clearRect(0, 0, width, height);
  context.save();
  context.translate(width / 2, height / 2);
  context.rotate(Math.PI / 2);
  context.drawImage(image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  context.restore();
}

function createProcessedTextureFromSource(
  sourceContext: CanvasRenderingContext2D,
  rect: HandTextureRect,
  colorSpace: CanvasColorSpaceMode,
  processor: (value: number) => number,
) {
  const source = sourceContext.getImageData(rect.x, rect.y, rect.width, rect.height);
  const canvas = createCanvas(rect.width, rect.height, colorSpace);
  const context = get2dContext(canvas, colorSpace);
  const output = context.createImageData(rect.width, rect.height);
  const sourceData = source.data;
  const outputData = output.data;

  for (let index = 0; index < sourceData.length; index += 4) {
    outputData[index] = processor(sourceData[index]);
    outputData[index + 1] = processor(sourceData[index + 1]);
    outputData[index + 2] = processor(sourceData[index + 2]);
    outputData[index + 3] = sourceData[index + 3];
  }

  context.putImageData(output, 0, 0);

  return canvas;
}

function createCurveProcessor(points: CurvePoint[]) {
  const lut = createCurveLut(points);

  return (value: number) => lut[value];
}

function createExposureProcessor(exposure: number) {
  return (value: number) => clampByte(value * exposure);
}

function createCurveLut(points: CurvePoint[]) {
  const sorted = points.slice().sort((a, b) => a.input - b.input);
  const lut = new Uint8ClampedArray(256);
  let pointIndex = 0;

  for (let value = 0; value < lut.length; value += 1) {
    while (pointIndex < sorted.length - 2 && value > sorted[pointIndex + 1].input) {
      pointIndex += 1;
    }

    const start = sorted[pointIndex];
    const end = sorted[Math.min(pointIndex + 1, sorted.length - 1)];

    if (value <= start.input) {
      lut[value] = start.output;
    } else if (value >= end.input) {
      lut[value] = end.output;
    } else {
      const progress = (value - start.input) / (end.input - start.input);

      lut[value] = clampByte(start.output + (end.output - start.output) * progress);
    }
  }

  return lut;
}

function clampByte(value: number) {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function refreshHandTextures(hands: AnimatedHands, resources: ClockResources, tuning: ClockTuning) {
  for (const handName of HAND_ORDER) {
    const hand = hands[handName];

    hand.texture = createHandTexture(resources, tuning, handName, [hand.current]);
  }
}

function createHandTexture(
  resources: ClockResources,
  tuning: ClockTuning,
  handName: HandName,
  angles: number[],
): HandTexture {
  const rect = getHandTextureRect(resources, tuning, handName, angles);
  const processor =
    handName === "second"
      ? createCurveProcessor(tuning.secondCurve)
      : createExposureProcessor(
          handName === "minute" ? tuning.minuteExposure : tuning.hourExposure,
        );

  return {
    x: rect.x,
    y: rect.y,
    canvas: createProcessedTextureFromSource(
      resources.sourceContext,
      rect,
      resources.colorSpace,
      processor,
    ),
  };
}

function getHandTextureRect(
  resources: ClockResources,
  tuning: ClockTuning,
  handName: HandName,
  angles: number[],
): HandTextureRect {
  const center = {
    x: tuning.centerX * resources.scale,
    y: tuning.centerY * resources.scale,
  };
  const clockScale = tuning.clockScale * resources.scale;
  const spec = HAND_SPECS[handName];
  const points = angles.flatMap((angle) => getHandPolygon(center, angle, spec, clockScale));
  const padding = Math.ceil((spec.width + 34) * clockScale);
  const minX = Math.floor(Math.min(...points.map((point) => point.x)) - padding);
  const minY = Math.floor(Math.min(...points.map((point) => point.y)) - padding);
  const maxX = Math.ceil(Math.max(...points.map((point) => point.x)) + padding);
  const maxY = Math.ceil(Math.max(...points.map((point) => point.y)) + padding);
  const x = Math.max(0, minX);
  const y = Math.max(0, minY);
  const right = Math.min(resources.width, maxX);
  const bottom = Math.min(resources.height, maxY);

  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}

function drawClock(
  canvas: HTMLCanvasElement | null,
  resources: ClockResources,
  hands: AnimatedHands,
  tuning: ClockTuning,
) {
  if (!canvas) {
    return;
  }

  const context = get2dContext(canvas, resources.colorSpace);
  const center = {
    x: tuning.centerX * resources.scale,
    y: tuning.centerY * resources.scale,
  };
  const clockScale = tuning.clockScale * resources.scale;

  context.clearRect(0, 0, resources.width, resources.height);

  drawHand(context, resources, center, hands.hour, "hour", clockScale);
  drawHand(context, resources, center, hands.minute, "minute", clockScale);
  drawHand(context, resources, center, hands.second, "second", clockScale);
  drawCenterHub(context, center, clockScale, resources.colorSpace);

  if (tuning.debug) {
    drawDebugMarks(context, resources, hands, tuning, center, clockScale);
  }
}

function drawHand(
  context: CanvasRenderingContext2D,
  resources: ClockResources,
  center: { x: number; y: number },
  hand: AnimatedHand,
  handName: HandName,
  clockScale: number,
) {
  const spec = HAND_SPECS[handName];
  const texture = hand.texture;

  context.save();
  createHandPath(context, center, hand.current, spec, clockScale);
  context.clip();
  context.globalAlpha = spec.alpha;

  if (texture) {
    context.drawImage(texture.canvas, texture.x, texture.y);
  } else {
    context.drawImage(resources.sourceContext.canvas, 0, 0);
  }

  context.restore();
}

function createHandPath(
  context: CanvasRenderingContext2D,
  center: { x: number; y: number },
  angle: number,
  spec: HandSpec,
  scale: number,
) {
  const points = getHandPolygon(center, angle, spec, scale);

  context.beginPath();
  context.moveTo(points[0].x, points[0].y);

  for (const point of points.slice(1)) {
    context.lineTo(point.x, point.y);
  }

  context.closePath();
}

function getHandPolygon(
  center: { x: number; y: number },
  angle: number,
  spec: HandSpec,
  scale: number,
): Point[] {
  const radians = (angle * Math.PI) / 180;
  const ux = Math.sin(radians);
  const uy = -Math.cos(radians);
  const px = -uy;
  const py = ux;
  const base = {
    x: center.x - ux * spec.backLength * scale,
    y: center.y - uy * spec.backLength * scale,
  };
  const tip = {
    x: center.x + ux * spec.length * scale,
    y: center.y + uy * spec.length * scale,
  };
  const waist = {
    x: center.x + ux * Math.min(74, spec.length * 0.18) * scale,
    y: center.y + uy * Math.min(74, spec.length * 0.18) * scale,
  };
  const baseHalf = (spec.width * scale) / 2;
  const tipHalf = (spec.tipWidth * scale) / 2;

  return [
    { x: base.x + px * baseHalf, y: base.y + py * baseHalf },
    { x: waist.x + px * baseHalf, y: waist.y + py * baseHalf },
    { x: tip.x + px * tipHalf, y: tip.y + py * tipHalf },
    { x: tip.x - px * tipHalf, y: tip.y - py * tipHalf },
    { x: waist.x - px * baseHalf, y: waist.y - py * baseHalf },
    { x: base.x - px * baseHalf, y: base.y - py * baseHalf },
  ];
}

function drawCenterHub(
  context: CanvasRenderingContext2D,
  center: { x: number; y: number },
  scale: number,
  colorSpace: CanvasColorSpaceMode,
) {
  const outerRadius = 45 * scale;
  const innerRadius = 25 * scale;
  const lineWidth = 11 * scale;
  const green =
    colorSpace === "display-p3" ? "color(display-p3 0.145 1 0.055)" : "rgb(37, 255, 14)";

  context.save();
  context.shadowBlur = 22 * scale;
  context.shadowColor =
    colorSpace === "display-p3"
      ? "color(display-p3 0.145 1 0.055 / 0.42)"
      : "rgba(37, 255, 14, 0.42)";
  context.strokeStyle = green;
  context.lineWidth = lineWidth;
  context.beginPath();
  context.arc(center.x, center.y, outerRadius, 0, Math.PI * 2);
  context.stroke();
  context.restore();

  context.save();
  context.fillStyle =
    colorSpace === "display-p3"
      ? "color(display-p3 0.015 0.076 0.025 / 0.92)"
      : "rgba(4, 19, 6, 0.92)";
  context.beginPath();
  context.arc(center.x, center.y, innerRadius, 0, Math.PI * 2);
  context.fill();
  context.restore();

  context.save();
  context.strokeStyle =
    colorSpace === "display-p3"
      ? "color(display-p3 0.769 1 0.337 / 0.9)"
      : "rgba(196, 255, 86, 0.9)";
  context.lineWidth = 3 * scale;
  context.beginPath();
  context.moveTo(center.x - 9 * scale, center.y - 9 * scale);
  context.lineTo(center.x + 9 * scale, center.y + 9 * scale);
  context.moveTo(center.x + 9 * scale, center.y - 9 * scale);
  context.lineTo(center.x - 9 * scale, center.y + 9 * scale);
  context.stroke();
  context.restore();
}

function drawDebugMarks(
  context: CanvasRenderingContext2D,
  resources: ClockResources,
  hands: AnimatedHands,
  tuning: ClockTuning,
  center: { x: number; y: number },
  scale: number,
) {
  context.save();
  context.strokeStyle = "rgba(255, 217, 88, 0.9)";
  context.lineWidth = 2 * scale;
  context.beginPath();
  context.moveTo(center.x - 28 * scale, center.y);
  context.lineTo(center.x + 28 * scale, center.y);
  context.moveTo(center.x, center.y - 28 * scale);
  context.lineTo(center.x, center.y + 28 * scale);
  context.stroke();
  context.restore();

  context.save();
  context.lineWidth = Math.max(1, scale);

  for (const handName of HAND_ORDER) {
    const rect = getHandTextureRect(resources, tuning, handName, [hands[handName].current]);

    context.strokeStyle = DEBUG_BBOX_STROKES[handName];
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);
  }

  context.restore();
}
