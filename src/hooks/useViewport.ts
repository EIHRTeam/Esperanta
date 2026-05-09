import { useSyncExternalStore } from "react";
import { DESIGN, getCoverScale, getVisibleLogicalRect } from "../lib/layout";

export type ViewportMetrics = {
  width: number;
  height: number;
  aspect: number;
  devicePixelRatio: number;
  stageScale: number;
  visibleLogicalWidth: number;
  visibleLogicalHeight: number;
  cropX: number;
  cropY: number;
};

const FALLBACK_VIEWPORT: ViewportMetrics = createViewportMetrics(DESIGN.width, DESIGN.height, 1);

let currentSnapshot = FALLBACK_VIEWPORT;
let resizeFrame = 0;
const listeners = new Set<() => void>();

function createViewportMetrics(
  width: number,
  height: number,
  devicePixelRatio: number,
): ViewportMetrics {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const visibleRect = getVisibleLogicalRect(safeWidth, safeHeight);

  return {
    width: safeWidth,
    height: safeHeight,
    aspect: safeWidth / safeHeight,
    devicePixelRatio,
    stageScale: getCoverScale(safeWidth, safeHeight),
    visibleLogicalWidth: visibleRect.width,
    visibleLogicalHeight: visibleRect.height,
    cropX: Math.max(0, visibleRect.x),
    cropY: Math.max(0, visibleRect.y),
  };
}

function isSameViewportSnapshot(previous: ViewportMetrics, next: ViewportMetrics) {
  return (
    previous.width === next.width &&
    previous.height === next.height &&
    previous.devicePixelRatio === next.devicePixelRatio
  );
}

function readViewportSnapshot() {
  if (typeof window === "undefined") {
    return FALLBACK_VIEWPORT;
  }

  const nextSnapshot = createViewportMetrics(
    window.innerWidth,
    window.innerHeight,
    window.devicePixelRatio || 1,
  );

  if (!isSameViewportSnapshot(currentSnapshot, nextSnapshot)) {
    currentSnapshot = nextSnapshot;
  }

  return currentSnapshot;
}

function emitViewportChange() {
  resizeFrame = 0;
  readViewportSnapshot();
  listeners.forEach((listener) => listener());
}

function scheduleViewportChange() {
  if (resizeFrame !== 0) {
    return;
  }

  resizeFrame = window.requestAnimationFrame(emitViewportChange);
}

function subscribeToViewport(listener: () => void) {
  listeners.add(listener);

  if (listeners.size === 1) {
    window.addEventListener("resize", scheduleViewportChange, {
      passive: true,
    });
    window.addEventListener("orientationchange", scheduleViewportChange);
  }

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      window.removeEventListener("resize", scheduleViewportChange);
      window.removeEventListener("orientationchange", scheduleViewportChange);

      if (resizeFrame !== 0) {
        window.cancelAnimationFrame(resizeFrame);
        resizeFrame = 0;
      }
    }
  };
}

export function useViewport() {
  return useSyncExternalStore(subscribeToViewport, readViewportSnapshot, () => FALLBACK_VIEWPORT);
}
