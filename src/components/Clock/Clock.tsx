import { useEffect, useRef } from "react";
import { getClockAngles, getContinuousClockAngles, type ClockAngles } from "../../lib/clockMath";
import { easeOutCubic } from "../../lib/easing";
import { DESIGN } from "../../lib/layout";
import {
  getClockTuning,
  type CanvasColorSpaceMode,
  type ClockTuning,
  type CurvePoint,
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
  quadrantLabels: HandTexture[];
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
    backLength: 0,
    width: 34,
    tipWidth: 26,
    alpha: 0.9,
  },
  minute: {
    length: 560,
    backLength: 136,
    width: 32,
    tipWidth: 22,
    alpha: 0.95,
  },
  second: {
    length: 520,
    backLength: 208,
    width: 11,
    tipWidth: 8,
    alpha: 0.96,
  },
};

const HAND_ORDER: HandName[] = ["hour", "minute", "second"];
const SMOOTH_HAND_ORDER: HandName[] = ["hour", "minute"];
const SMOOTH_TEXTURE_HORIZON_MS = 2500;
const QUADRANT_LABEL_FONT_SIZE = 25;
const QUADRANT_LABEL_EXPOSURE_RATIO = 0.68;
const QUADRANT_LABEL_ALPHA = 0.4;
const QUADRANT_LABEL_PADDING = 16;
const QUADRANT_LABELS = [
  { text: "QUADRANT[II]", dx: -86, dy: -102, align: "right" },
  { text: "QUADRANT[IV]", dx: -86, dy: 112, align: "right" },
  { text: "QUADRANT[III]", dx: 86, dy: 112, align: "left" },
  { text: "QUADRANT[V]", dx: 86, dy: -102, align: "left" },
] as const satisfies readonly {
  text: string;
  dx: number;
  dy: number;
  align: CanvasTextAlign;
}[];
const DEBUG_BBOX_STROKES: Record<HandName, string> = {
  hour: "rgba(92, 184, 255, 0.72)",
  minute: "rgba(76, 255, 56, 0.72)",
  second: "rgba(255, 255, 160, 0.88)",
};
const HUB_OUTER_RADIUS = 45;
const HUB_INNER_RADIUS = 30;
const SECOND_RING_WIDTH = HAND_SPECS.second.width;
const SECOND_RING_OUTER_RADIUS = HUB_OUTER_RADIUS + SECOND_RING_WIDTH / 2;
const SECOND_RING_INNER_RADIUS = Math.max(0, HUB_OUTER_RADIUS - SECOND_RING_WIDTH / 2);
const SECOND_HAND_JOIN_RADIUS = SECOND_RING_INNER_RADIUS;
const HAND_HUB_EDGE_RADIUS = SECOND_RING_OUTER_RADIUS;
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

    handsRef.current = createInitialHands(getContinuousClockAngles(nextDate));
    refreshHandTextures(handsRef.current, resources, tuningRef.current);
    drawClock(canvasRef.current, resources, handsRef.current, tuningRef.current);
    ensureAnimationLoop();
  }

  function startSecondHandAnimation(angles: ClockAngles) {
    const resources = resourcesRef.current;
    const hands = handsRef.current;

    if (!resources || !hands || document.hidden) {
      return;
    }

    const startedAt = performance.now();
    const hand = hands.second;
    const target = unwrapClockwiseAngle(hand.current, angles.second);
    const handTuning = tuningRef.current.second;

    hand.from = hand.current;
    hand.to = target;
    hand.startedAt = startedAt;
    hand.texture = createHandTexture(resources, tuningRef.current, "second", [
      hand.from,
      hand.to,
      hand.to + handTuning.overshootDeg,
    ]);

    ensureAnimationLoop();
  }

  function ensureAnimationLoop() {
    if (rafRef.current !== 0) {
      return;
    }

    if (document.hidden) {
      return;
    }

    const tick = (now: number) => {
      const resources = resourcesRef.current;
      const hands = handsRef.current;

      if (!resources || !hands || document.hidden) {
        rafRef.current = 0;
        return;
      }

      updateSmoothHands(hands, new Date());
      updateSecondHand(hands.second, now, tuningRef.current.second);
      drawClock(canvasRef.current, resources, hands, tuningRef.current);

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }

  function refreshSmoothHandTextures(date: Date) {
    const resources = resourcesRef.current;
    const hands = handsRef.current;

    if (!resources || !hands) {
      return;
    }

    const currentAngles = getContinuousClockAngles(date);
    const futureAngles = getContinuousClockAngles(
      new Date(date.getTime() + SMOOTH_TEXTURE_HORIZON_MS),
    );

    for (const handName of SMOOTH_HAND_ORDER) {
      const hand = hands[handName];
      const current = hand.current;
      const currentTarget = unwrapClockwiseAngle(current, currentAngles[handName]);
      const futureTarget = unwrapClockwiseAngle(currentTarget, futureAngles[handName]);

      hand.texture = createHandTexture(resources, tuningRef.current, handName, [
        current,
        currentTarget,
        futureTarget,
      ]);
    }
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
      handsRef.current = createInitialHands(getContinuousClockAngles(date));
      refreshHandTextures(handsRef.current, resources, tuningRef.current);
      drawClock(canvasRef.current, resources, handsRef.current, tuningRef.current);
      ensureAnimationLoop();
      return;
    }

    refreshSmoothHandTextures(date);
    startSecondHandAnimation(angles);
  }, [date]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (!document.hidden) {
        syncClockToDate(new Date());
        ensureAnimationLoop();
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

function updateSmoothHands(hands: AnimatedHands, date: Date) {
  const angles = getContinuousClockAngles(date);

  for (const handName of SMOOTH_HAND_ORDER) {
    const hand = hands[handName];

    hand.current = unwrapClockwiseAngle(hand.current, angles[handName]);
  }
}

function updateSecondHand(hand: AnimatedHand, now: number, tuning: ClockTuning["second"]) {
  if (hand.startedAt === 0) {
    return;
  }

  const elapsed = now - hand.startedAt;
  const progress = Math.min(1, elapsed / tuning.durationMs);

  hand.current = getOvershootAngle(hand.from, hand.to, progress, tuning.overshootDeg);

  if (progress >= 1) {
    hand.current = hand.to;
    hand.startedAt = 0;
  }
}

async function buildClockResources(
  backgroundSrc: string,
  tuning: ClockTuning,
): Promise<ClockResources> {
  const image = await loadImage(backgroundSrc);
  const sourceCanvas = createCanvas(RENDER_WIDTH, RENDER_HEIGHT, tuning.colorSpace, true);
  const sourceContext = get2dContext(sourceCanvas, tuning.colorSpace, true);

  drawRotatedCover(sourceContext, image, RENDER_WIDTH, RENDER_HEIGHT);
  await waitForQuadrantLabelFont(DESIGN.assetScale);

  return {
    width: RENDER_WIDTH,
    height: RENDER_HEIGHT,
    scale: DESIGN.assetScale,
    colorSpace: tuning.colorSpace,
    sourceContext,
    quadrantLabels: createQuadrantLabelTextures(sourceContext, tuning, DESIGN.assetScale),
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

type ChannelProcessors = {
  r?: (value: number) => number;
  g?: (value: number) => number;
  b?: (value: number) => number;
};

function createProcessedTextureFromSource(
  sourceContext: CanvasRenderingContext2D,
  rect: HandTextureRect,
  colorSpace: CanvasColorSpaceMode,
  channels: ChannelProcessors,
) {
  const source = sourceContext.getImageData(rect.x, rect.y, rect.width, rect.height);
  const canvas = createCanvas(rect.width, rect.height, colorSpace);
  const context = get2dContext(canvas, colorSpace);
  const output = context.createImageData(rect.width, rect.height);
  const sourceData = source.data;
  const outputData = output.data;

  for (let index = 0; index < sourceData.length; index += 4) {
    outputData[index] = channels.r ? channels.r(sourceData[index]) : sourceData[index];
    outputData[index + 1] = channels.g ? channels.g(sourceData[index + 1]) : sourceData[index + 1];
    outputData[index + 2] = channels.b ? channels.b(sourceData[index + 2]) : sourceData[index + 2];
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

async function waitForQuadrantLabelFont(scale: number) {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return;
  }

  await document.fonts.load(getQuadrantLabelFont(scale));
}

function getQuadrantLabelFont(scale: number) {
  return `900 ${QUADRANT_LABEL_FONT_SIZE * scale}px "HarmonyOS Sans", system-ui, sans-serif`;
}

function createQuadrantLabelTextures(
  sourceContext: CanvasRenderingContext2D,
  tuning: ClockTuning,
  scale: number,
): HandTexture[] {
  const measureCanvas = createCanvas(1, 1, tuning.colorSpace);
  const measureContext = get2dContext(measureCanvas, tuning.colorSpace);
  const font = getQuadrantLabelFont(scale);
  const center = {
    x: tuning.centerX * scale,
    y: tuning.centerY * scale,
  };
  const placementScale = scale * tuning.clockScale;
  const exposure = createExposureProcessor(tuning.hourExposure * QUADRANT_LABEL_EXPOSURE_RATIO);

  measureContext.font = font;
  measureContext.textBaseline = "middle";

  return QUADRANT_LABELS.map((label) => {
    const x = center.x + label.dx * placementScale;
    const y = center.y + label.dy * placementScale;
    const rect = getQuadrantLabelRect(measureContext, label.text, label.align, x, y, scale);
    const texture = createProcessedTextureFromSource(sourceContext, rect, tuning.colorSpace, {
      r: exposure,
      g: exposure,
      b: exposure,
    });
    const textureContext = get2dContext(texture, tuning.colorSpace);
    const mask = createQuadrantLabelMask(rect.width, rect.height, tuning.colorSpace, {
      text: label.text,
      align: label.align,
      font,
      x: x - rect.x,
      y: y - rect.y,
    });

    textureContext.save();
    textureContext.globalCompositeOperation = "destination-in";
    textureContext.globalAlpha = QUADRANT_LABEL_ALPHA;
    textureContext.drawImage(mask, 0, 0);
    textureContext.restore();

    return {
      x: rect.x,
      y: rect.y,
      canvas: texture,
    };
  });
}

function getQuadrantLabelRect(
  context: CanvasRenderingContext2D,
  text: string,
  align: CanvasTextAlign,
  x: number,
  y: number,
  scale: number,
): HandTextureRect {
  context.textAlign = align;

  const metrics = context.measureText(text);
  const padding = QUADRANT_LABEL_PADDING * scale;
  const fontSize = QUADRANT_LABEL_FONT_SIZE * scale;
  const left = align === "right" ? x - metrics.width : x;
  const right = align === "right" ? x : x + metrics.width;
  const top = y - (metrics.actualBoundingBoxAscent || fontSize * 0.78);
  const bottom = y + (metrics.actualBoundingBoxDescent || fontSize * 0.24);
  const rectX = Math.max(0, Math.floor(left - padding));
  const rectY = Math.max(0, Math.floor(top - padding));
  const rectRight = Math.min(RENDER_WIDTH, Math.ceil(right + padding));
  const rectBottom = Math.min(RENDER_HEIGHT, Math.ceil(bottom + padding));

  return {
    x: rectX,
    y: rectY,
    width: Math.max(1, rectRight - rectX),
    height: Math.max(1, rectBottom - rectY),
  };
}

function createQuadrantLabelMask(
  width: number,
  height: number,
  colorSpace: CanvasColorSpaceMode,
  label: {
    text: string;
    align: CanvasTextAlign;
    font: string;
    x: number;
    y: number;
  },
) {
  const mask = createCanvas(width, height, colorSpace);
  const context = get2dContext(mask, colorSpace);

  context.font = label.font;
  context.textAlign = label.align;
  context.textBaseline = "middle";
  context.fillStyle = "#ffffff";
  context.fillText(label.text, label.x, label.y);

  return mask;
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

  let channels: ChannelProcessors;

  if (handName === "second") {
    channels = { g: createCurveProcessor(tuning.secondCurve) };
  } else {
    const exposure = createExposureProcessor(
      handName === "minute" ? tuning.minuteExposure : tuning.hourExposure,
    );
    channels = { r: exposure, g: exposure, b: exposure };
  }

  return {
    x: rect.x,
    y: rect.y,
    canvas: createProcessedTextureFromSource(
      resources.sourceContext,
      rect,
      resources.colorSpace,
      channels,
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
  const points = angles.flatMap((angle) =>
    getHandPoints(center, angle, spec, clockScale, handName),
  );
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

  drawQuadrantLabels(context, resources);
  drawHand(context, resources, center, hands.hour, "hour", clockScale);
  drawHand(context, resources, center, hands.minute, "minute", clockScale);
  drawHand(context, resources, center, hands.second, "second", clockScale);
  drawCenterHub(context, center, clockScale, resources.colorSpace);

  if (tuning.debug) {
    drawDebugMarks(context, resources, hands, tuning, center, clockScale);
  }
}

function drawQuadrantLabels(context: CanvasRenderingContext2D, resources: ClockResources) {
  for (const label of resources.quadrantLabels) {
    context.drawImage(label.canvas, label.x, label.y);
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
  createHandPath(context, center, hand.current, spec, clockScale, handName);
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
  handName: HandName,
) {
  const polygons = getHandPolygons(center, angle, spec, scale, handName);

  context.beginPath();

  for (const points of polygons) {
    addPolygonPath(context, points);
  }

  if (handName === "second") {
    addSecondRingPath(context, center, scale);
  }
}

function addPolygonPath(context: CanvasRenderingContext2D, points: Point[]) {
  if (points.length === 0) {
    return;
  }

  context.moveTo(points[0].x, points[0].y);

  for (const point of points.slice(1)) {
    context.lineTo(point.x, point.y);
  }

  context.closePath();
}

function addSecondRingPath(
  context: CanvasRenderingContext2D,
  center: { x: number; y: number },
  scale: number,
) {
  const outerRadius = SECOND_RING_OUTER_RADIUS * scale;
  const innerRadius = SECOND_RING_INNER_RADIUS * scale;

  context.moveTo(center.x + outerRadius, center.y);
  context.arc(center.x, center.y, outerRadius, 0, Math.PI * 2);
  context.closePath();
  context.moveTo(center.x + innerRadius, center.y);
  context.arc(center.x, center.y, innerRadius, Math.PI * 2, 0, true);
  context.closePath();
}

function getCircleBoundsPoints(center: { x: number; y: number }, radius: number): Point[] {
  return [
    { x: center.x - radius, y: center.y - radius },
    { x: center.x + radius, y: center.y - radius },
    { x: center.x + radius, y: center.y + radius },
    { x: center.x - radius, y: center.y + radius },
  ];
}

function getHandPoints(
  center: { x: number; y: number },
  angle: number,
  spec: HandSpec,
  scale: number,
  handName: HandName,
): Point[] {
  const points = getHandPolygons(center, angle, spec, scale, handName).flatMap((points) => points);

  if (handName !== "second") {
    return points;
  }

  return [...points, ...getCircleBoundsPoints(center, SECOND_RING_OUTER_RADIUS * scale)];
}

function getHandPolygons(
  center: { x: number; y: number },
  angle: number,
  spec: HandSpec,
  scale: number,
  handName: HandName,
): Point[][] {
  if (handName === "second") {
    return getSecondHandPolygons(center, angle, spec, scale);
  }

  const front = getForwardHandPolygon(center, angle, spec, scale);

  if (spec.backLength <= HAND_HUB_EDGE_RADIUS) {
    return [front];
  }

  return [
    front,
    getHandSegmentPolygon(
      center,
      angle,
      scale,
      -HAND_HUB_EDGE_RADIUS,
      -spec.backLength,
      spec.width,
      spec.width,
    ),
  ];
}

function getSecondHandPolygons(
  center: { x: number; y: number },
  angle: number,
  spec: HandSpec,
  scale: number,
): Point[][] {
  const front = getForwardHandPolygon(center, angle, spec, scale, SECOND_HAND_JOIN_RADIUS);

  if (spec.backLength <= SECOND_HAND_JOIN_RADIUS) {
    return [front];
  }

  return [
    front,
    getHandSegmentPolygon(
      center,
      angle,
      scale,
      -SECOND_HAND_JOIN_RADIUS,
      -spec.backLength,
      spec.width,
      spec.width,
    ),
  ];
}

function getForwardHandPolygon(
  center: { x: number; y: number },
  angle: number,
  spec: HandSpec,
  scale: number,
  startDistance = HAND_HUB_EDGE_RADIUS,
): Point[] {
  const waistDistance = Math.max(startDistance, Math.min(74, spec.length * 0.18));

  if (waistDistance >= spec.length - 1) {
    return getHandSegmentPolygon(
      center,
      angle,
      scale,
      startDistance,
      spec.length,
      spec.width,
      spec.tipWidth,
    );
  }

  const basis = getAngleBasis(angle);
  const start = getPointAtDistance(center, basis, startDistance, scale);
  const waist = getPointAtDistance(center, basis, waistDistance, scale);
  const tip = getPointAtDistance(center, basis, spec.length, scale);
  const baseHalf = (spec.width * scale) / 2;
  const tipHalf = (spec.tipWidth * scale) / 2;

  return [
    offsetPoint(start, basis, baseHalf),
    offsetPoint(waist, basis, baseHalf),
    offsetPoint(tip, basis, tipHalf),
    offsetPoint(tip, basis, -tipHalf),
    offsetPoint(waist, basis, -baseHalf),
    offsetPoint(start, basis, -baseHalf),
  ];
}

function getHandSegmentPolygon(
  center: { x: number; y: number },
  angle: number,
  scale: number,
  startDistance: number,
  endDistance: number,
  startWidth: number,
  endWidth: number,
): Point[] {
  const basis = getAngleBasis(angle);
  const start = getPointAtDistance(center, basis, startDistance, scale);
  const end = getPointAtDistance(center, basis, endDistance, scale);
  const startHalf = (startWidth * scale) / 2;
  const endHalf = (endWidth * scale) / 2;

  return [
    offsetPoint(start, basis, startHalf),
    offsetPoint(end, basis, endHalf),
    offsetPoint(end, basis, -endHalf),
    offsetPoint(start, basis, -startHalf),
  ];
}

function getAngleBasis(angle: number) {
  const radians = (angle * Math.PI) / 180;
  const ux = Math.sin(radians);
  const uy = -Math.cos(radians);

  return {
    ux,
    uy,
    px: -uy,
    py: ux,
  };
}

function getPointAtDistance(
  center: { x: number; y: number },
  basis: ReturnType<typeof getAngleBasis>,
  distance: number,
  scale: number,
): Point {
  return {
    x: center.x + basis.ux * distance * scale,
    y: center.y + basis.uy * distance * scale,
  };
}

function offsetPoint(point: Point, basis: ReturnType<typeof getAngleBasis>, offset: number): Point {
  return {
    x: point.x + basis.px * offset,
    y: point.y + basis.py * offset,
  };
}

function drawCenterHub(
  context: CanvasRenderingContext2D,
  center: { x: number; y: number },
  scale: number,
  colorSpace: CanvasColorSpaceMode,
) {
  const innerRadius = HUB_INNER_RADIUS * scale;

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
