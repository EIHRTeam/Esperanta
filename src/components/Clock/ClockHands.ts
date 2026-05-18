import { getContinuousClockAngles, type ClockAngles } from "../../lib/clockMath";
import type { CanvasColorSpaceMode, ClockTuning } from "../../lib/clockTuning";
import { easeOutCubic } from "../../lib/easing";
import type { CanvasRect, CanvasTexture } from "../../lib/canvas2d";
import {
  createCurveProcessor,
  createExposureProcessor,
  createProcessedTextureFromSource,
  type ChannelProcessors,
} from "../../lib/rgbProcessing";

export type HandName = keyof ClockAngles;

export type ClockHandResources = {
  width: number;
  height: number;
  scale: number;
  colorSpace: CanvasColorSpaceMode;
  sourceContext: CanvasRenderingContext2D;
};

export type AnimatedHand = {
  current: number;
  from: number;
  to: number;
  startedAt: number;
  texture: CanvasTexture | null;
};

export type AnimatedHands = Record<HandName, AnimatedHand>;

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

export const SMOOTH_TEXTURE_HORIZON_MS = 2500;

export function createInitialHands(angles: ClockAngles): AnimatedHands {
  return {
    hour: createInitialHand(angles.hour),
    minute: createInitialHand(angles.minute),
    second: createInitialHand(angles.second),
  };
}

export function refreshHandTextures(
  hands: AnimatedHands,
  resources: ClockHandResources,
  tuning: ClockTuning,
) {
  for (const handName of HAND_ORDER) {
    const hand = hands[handName];

    hand.texture = createHandTexture(resources, tuning, handName, [hand.current]);
  }
}

export function createHandTexture(
  resources: ClockHandResources,
  tuning: ClockTuning,
  handName: HandName,
  angles: number[],
): CanvasTexture {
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

export function refreshSmoothHandTextures(
  hands: AnimatedHands,
  resources: ClockHandResources,
  tuning: ClockTuning,
  date: Date,
) {
  const currentAngles = getContinuousClockAngles(date);
  const futureAngles = getContinuousClockAngles(
    new Date(date.getTime() + SMOOTH_TEXTURE_HORIZON_MS),
  );

  for (const handName of SMOOTH_HAND_ORDER) {
    const hand = hands[handName];
    const current = hand.current;
    const currentTarget = unwrapClockwiseAngle(current, currentAngles[handName]);
    const futureTarget = unwrapClockwiseAngle(currentTarget, futureAngles[handName]);

    hand.texture = createHandTexture(resources, tuning, handName, [
      current,
      currentTarget,
      futureTarget,
    ]);
  }
}

export function startSecondHandAnimation(
  hands: AnimatedHands,
  resources: ClockHandResources,
  tuning: ClockTuning,
  angles: ClockAngles,
  startedAt: number,
) {
  const hand = hands.second;
  const target = unwrapClockwiseAngle(hand.current, angles.second);

  hand.from = hand.current;
  hand.to = target;
  hand.startedAt = startedAt;
  hand.texture = createHandTexture(resources, tuning, "second", [
    hand.from,
    hand.to,
    hand.to + tuning.second.overshootDeg,
  ]);
}

export function unwrapClockwiseAngle(from: number, to: number) {
  const normalizedFrom = ((from % 360) + 360) % 360;
  const normalizedTo = ((to % 360) + 360) % 360;
  let delta = normalizedTo - normalizedFrom;

  if (delta < 0) {
    delta += 360;
  }

  return from + delta;
}

export function updateSmoothHands(hands: AnimatedHands, date: Date) {
  const angles = getContinuousClockAngles(date);

  for (const handName of SMOOTH_HAND_ORDER) {
    const hand = hands[handName];

    hand.current = unwrapClockwiseAngle(hand.current, angles[handName]);
  }
}

export function updateSecondHand(hand: AnimatedHand, now: number, tuning: ClockTuning["second"]) {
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

export function drawClockHands(
  context: CanvasRenderingContext2D,
  resources: ClockHandResources,
  hands: AnimatedHands,
  center: Point,
  clockScale: number,
) {
  drawHand(context, resources, center, hands.hour, "hour", clockScale);
  drawHand(context, resources, center, hands.minute, "minute", clockScale);
  drawHand(context, resources, center, hands.second, "second", clockScale);
}

export function drawCenterHub(
  context: CanvasRenderingContext2D,
  center: Point,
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

export function drawClockHandDebugMarks(
  context: CanvasRenderingContext2D,
  resources: ClockHandResources,
  hands: AnimatedHands,
  tuning: ClockTuning,
  center: Point,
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

function createInitialHand(angle: number): AnimatedHand {
  return {
    current: angle,
    from: angle,
    to: angle,
    startedAt: 0,
    texture: null,
  };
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

function getHandTextureRect(
  resources: ClockHandResources,
  tuning: ClockTuning,
  handName: HandName,
  angles: number[],
): CanvasRect {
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

function drawHand(
  context: CanvasRenderingContext2D,
  resources: ClockHandResources,
  center: Point,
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
  center: Point,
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

function addSecondRingPath(context: CanvasRenderingContext2D, center: Point, scale: number) {
  const outerRadius = SECOND_RING_OUTER_RADIUS * scale;
  const innerRadius = SECOND_RING_INNER_RADIUS * scale;

  context.moveTo(center.x + outerRadius, center.y);
  context.arc(center.x, center.y, outerRadius, 0, Math.PI * 2);
  context.closePath();
  context.moveTo(center.x + innerRadius, center.y);
  context.arc(center.x, center.y, innerRadius, Math.PI * 2, 0, true);
  context.closePath();
}

function getCircleBoundsPoints(center: Point, radius: number): Point[] {
  return [
    { x: center.x - radius, y: center.y - radius },
    { x: center.x + radius, y: center.y - radius },
    { x: center.x + radius, y: center.y + radius },
    { x: center.x - radius, y: center.y + radius },
  ];
}

function getHandPoints(
  center: Point,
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
  center: Point,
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
  center: Point,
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
  center: Point,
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
  center: Point,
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
  center: Point,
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
