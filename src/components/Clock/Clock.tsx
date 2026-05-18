import { useEffect, useRef } from "react";
import { getClockAngles, getContinuousClockAngles } from "../../lib/clockMath";
import { getClockTuning, type ClockTuning } from "../../lib/clockTuning";
import { createCanvas, get2dContext, loadImage } from "../../lib/canvas2d";
import { DESIGN } from "../../lib/layout";
import {
  createInitialHands,
  drawCenterHub,
  drawClockHandDebugMarks,
  drawClockHands,
  refreshSmoothHandTextures,
  refreshHandTextures,
  startSecondHandAnimation,
  updateSecondHand,
  updateSmoothHands,
  type AnimatedHands,
  type ClockHandResources,
} from "./ClockHands";
import "./Clock.css";

type ClockProps = {
  date: Date;
  backgroundSrc: string;
};

type ClockResources = ClockHandResources;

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

    if (!handsRef.current) {
      handsRef.current = createInitialHands(getContinuousClockAngles(date));
      refreshHandTextures(handsRef.current, resources, tuningRef.current);
      drawClock(canvasRef.current, resources, handsRef.current, tuningRef.current);
      ensureAnimationLoop();
      return;
    }

    if (document.hidden) {
      return;
    }

    const angles = getClockAngles(date);

    refreshSmoothHandTextures(handsRef.current, resources, tuningRef.current, date);
    startSecondHandAnimation(
      handsRef.current,
      resources,
      tuningRef.current,
      angles,
      performance.now(),
    );
    ensureAnimationLoop();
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

  drawClockHands(context, resources, hands, center, clockScale);
  drawCenterHub(context, center, clockScale, resources.colorSpace);

  if (tuning.debug) {
    drawClockHandDebugMarks(context, resources, hands, tuning, center, clockScale);
  }
}
