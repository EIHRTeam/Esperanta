import { useEffect, useRef } from "react";
import type { WallpaperSettings } from "../../hooks/useWallpaperProperties";
import { get2dContext } from "../../lib/canvas2d";
import { getClockTuning } from "../../lib/clockTuning";
import { DESIGN } from "../../lib/layout";
import {
  getPretextLayout,
  waitForCanvasTextFont,
  type PretextAlign,
  type PretextLayout,
} from "../../lib/text/pretextLayout";
import "./CanvasEffects.css";

type CanvasEffectsProps = Pick<
  WallpaperSettings,
  "canvasQuality" | "effectIntensity" | "scanlineIntensity"
>;

type QuadrantLabel = {
  text: string;
  dx: number;
  dy: number;
  align: PretextAlign;
};

const QUADRANT_LABELS: QuadrantLabel[] = [
  { text: "QUADRANT[II]", dx: -86, dy: -102, align: "right" },
  { text: "QUADRANT[IV]", dx: -86, dy: 112, align: "right" },
  { text: "QUADRANT[III]", dx: 86, dy: 112, align: "left" },
  { text: "QUADRANT[V]", dx: 86, dy: -102, align: "left" },
];

const QUADRANT_LABEL_FONT = '900 25px "HarmonyOS Sans", system-ui, sans-serif';
const QUADRANT_LABEL_LINE_HEIGHT = 30;
const QUADRANT_LABEL_WIDTH = 220;
const QUALITY_DPR_CAP: Record<WallpaperSettings["canvasQuality"], number> = {
  low: 0.8,
  medium: 1.25,
  high: 1.5,
  ultra: 2,
};

export function CanvasEffects({
  canvasQuality,
  effectIntensity,
  scanlineIntensity,
}: CanvasEffectsProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderEffects() {
      await waitForCanvasTextFont(QUADRANT_LABEL_FONT);

      if (cancelled) {
        return;
      }

      drawCanvasEffects(canvasRef.current, {
        canvasQuality,
        effectIntensity,
        scanlineIntensity,
      });
    }

    void renderEffects();

    function handleVisibilityChange() {
      if (!document.hidden) {
        void renderEffects();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [canvasQuality, effectIntensity, scanlineIntensity]);

  return <canvas ref={canvasRef} className="canvasEffects" aria-hidden="true" />;
}

function drawCanvasEffects(canvas: HTMLCanvasElement | null, settings: CanvasEffectsProps) {
  if (!canvas) {
    return;
  }

  const tuning = getClockTuning();
  const dpr = getCanvasDpr(settings.canvasQuality);
  const width = Math.round(DESIGN.width * dpr);
  const height = Math.round(DESIGN.height * dpr);

  if (canvas.width !== width) {
    canvas.width = width;
  }

  if (canvas.height !== height) {
    canvas.height = height;
  }

  const context = get2dContext(canvas, tuning.colorSpace);

  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, DESIGN.width, DESIGN.height);

  drawScanlines(context, settings.scanlineIntensity * settings.effectIntensity);
  drawQuadrantLabels(context, {
    centerX: tuning.centerX,
    centerY: tuning.centerY,
    clockScale: tuning.clockScale,
    intensity: settings.effectIntensity,
  });
}

function drawScanlines(context: CanvasRenderingContext2D, intensity: number) {
  if (intensity <= 0) {
    return;
  }

  context.save();
  context.globalAlpha = Math.min(0.18, intensity * 0.12);
  context.strokeStyle = "rgba(154, 255, 182, 0.42)";
  context.lineWidth = 1;

  for (let y = 0.5; y < DESIGN.height; y += 6) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(DESIGN.width, y);
    context.stroke();
  }

  context.restore();
}

function drawQuadrantLabels(
  context: CanvasRenderingContext2D,
  placement: {
    centerX: number;
    centerY: number;
    clockScale: number;
    intensity: number;
  },
) {
  if (placement.intensity <= 0) {
    return;
  }

  context.save();
  context.font = QUADRANT_LABEL_FONT;
  context.textBaseline = "middle";
  context.fillStyle = "rgba(216, 255, 225, 0.38)";
  context.shadowColor = "rgba(145, 255, 173, 0.24)";
  context.shadowBlur = 10;
  context.globalAlpha = Math.min(1, placement.intensity);

  for (const label of QUADRANT_LABELS) {
    const layout = getPretextLayout({
      text: label.text,
      font: QUADRANT_LABEL_FONT,
      width: QUADRANT_LABEL_WIDTH,
      lineHeight: QUADRANT_LABEL_LINE_HEIGHT,
      align: label.align,
    });
    const anchorX = placement.centerX + label.dx * placement.clockScale;
    const anchorY = placement.centerY + label.dy * placement.clockScale;
    const x = label.align === "right" ? anchorX - QUADRANT_LABEL_WIDTH : anchorX;

    drawPretextLayout(context, layout, x, anchorY - QUADRANT_LABEL_LINE_HEIGHT / 2);
  }

  context.restore();
}

function drawPretextLayout(
  context: CanvasRenderingContext2D,
  layout: PretextLayout,
  x: number,
  y: number,
) {
  for (const line of layout.lines) {
    context.fillText(line.text, x + line.x, y + line.y + layout.lineHeight / 2);
  }
}

function getCanvasDpr(quality: WallpaperSettings["canvasQuality"]) {
  const devicePixelRatio = window.devicePixelRatio || 1;

  return Math.min(devicePixelRatio, QUALITY_DPR_CAP[quality]);
}
