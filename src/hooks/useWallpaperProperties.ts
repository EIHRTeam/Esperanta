import { useSyncExternalStore } from "react";

export type WallpaperSettings = {
  clockMode: "24h" | "12h";
  effectIntensity: number;
  backgroundBrightness: number;
  scanlineIntensity: number;
  showDate: boolean;
  showDigitalTime: boolean;
  canvasQuality: "low" | "medium" | "high" | "ultra";
};

type WallpaperProperty = {
  value?: unknown;
};

declare global {
  interface Window {
    wallpaperPropertyListener?: {
      applyUserProperties(properties: Record<string, WallpaperProperty>): void;
    };
  }
}

export const DEFAULT_WALLPAPER_SETTINGS: WallpaperSettings = {
  clockMode: "24h",
  effectIntensity: 1,
  backgroundBrightness: 1,
  scanlineIntensity: 0.5,
  showDate: true,
  showDigitalTime: true,
  canvasQuality: "medium",
};

let currentSettings: WallpaperSettings = { ...DEFAULT_WALLPAPER_SETTINGS };
const listeners = new Set<() => void>();

function parseWallpaperProperties(
  properties: Record<string, WallpaperProperty>,
): Partial<WallpaperSettings> {
  const parsed: Partial<WallpaperSettings> = {};

  const clockMode = readPropertyValue(properties, "clockMode");
  if (clockMode === "24h" || clockMode === "12h") parsed.clockMode = clockMode;

  const effectIntensity = readPropertyValue(properties, "effectIntensity");
  if (typeof effectIntensity === "number") parsed.effectIntensity = clamp(effectIntensity, 0, 1);

  const backgroundBrightness = readPropertyValue(properties, "backgroundBrightness");
  if (typeof backgroundBrightness === "number") {
    parsed.backgroundBrightness = clamp(backgroundBrightness, 0.25, 1.25);
  }

  const scanlineIntensity = readPropertyValue(properties, "scanlineIntensity");
  if (typeof scanlineIntensity === "number") {
    parsed.scanlineIntensity = clamp(scanlineIntensity, 0, 1);
  }

  const showDate = readPropertyValue(properties, "showDate");
  if (typeof showDate === "boolean") parsed.showDate = showDate;

  const showDigitalTime = readPropertyValue(properties, "showDigitalTime");
  if (typeof showDigitalTime === "boolean") parsed.showDigitalTime = showDigitalTime;

  const canvasQuality = readPropertyValue(properties, "canvasQuality");
  if (
    canvasQuality === "low" ||
    canvasQuality === "medium" ||
    canvasQuality === "high" ||
    canvasQuality === "ultra"
  ) {
    parsed.canvasQuality = canvasQuality;
  }

  return parsed;
}

export function applyWallpaperSettings(partial: Partial<WallpaperSettings>) {
  const prev = currentSettings;
  currentSettings = { ...prev, ...partial };

  if (isSameSettings(prev, currentSettings)) {
    return;
  }

  listeners.forEach((fn) => fn());
}

export function getWallpaperSettings(): Readonly<WallpaperSettings> {
  return currentSettings;
}

export function subscribeWallpaperSettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWallpaperProperties() {
  return useSyncExternalStore(
    subscribeWallpaperSettings,
    getWallpaperSettings,
    getWallpaperSettings,
  );
}

if (typeof window !== "undefined") {
  window.wallpaperPropertyListener = {
    applyUserProperties(properties: Record<string, WallpaperProperty>) {
      const partial = parseWallpaperProperties(properties);
      applyWallpaperSettings(partial);
    },
  };
}

function readPropertyValue(properties: Record<string, WallpaperProperty>, name: string) {
  return properties[name]?.value;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isSameSettings(previous: WallpaperSettings, next: WallpaperSettings) {
  return (
    previous.clockMode === next.clockMode &&
    previous.effectIntensity === next.effectIntensity &&
    previous.backgroundBrightness === next.backgroundBrightness &&
    previous.scanlineIntensity === next.scanlineIntensity &&
    previous.showDate === next.showDate &&
    previous.showDigitalTime === next.showDigitalTime &&
    previous.canvasQuality === next.canvasQuality
  );
}
