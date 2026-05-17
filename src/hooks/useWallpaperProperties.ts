export type WallpaperSettings = {
  clockMode: "24h" | "12h";
  effectIntensity: number;
  backgroundBrightness: number;
  scanlineIntensity: number;
  showDate: boolean;
  showDigitalTime: boolean;
  canvasQuality: "low" | "medium" | "high" | "ultra";
};

const DEFAULT_SETTINGS: WallpaperSettings = {
  clockMode: "24h",
  effectIntensity: 1,
  backgroundBrightness: 1,
  scanlineIntensity: 0.5,
  showDate: true,
  showDigitalTime: true,
  canvasQuality: "medium",
};

let currentSettings: WallpaperSettings = { ...DEFAULT_SETTINGS };
const listeners = new Set<() => void>();

function parseWallpaperProperties(properties: Record<string, unknown>): Partial<WallpaperSettings> {
  const parsed: Partial<WallpaperSettings> = {};

  if (typeof properties.clockMode === "object" && properties.clockMode != null) {
    const val = (properties.clockMode as { value?: string }).value;
    if (val === "24h" || val === "12h") parsed.clockMode = val;
  }

  if (typeof properties.effectIntensity === "object" && properties.effectIntensity != null) {
    const val = (properties.effectIntensity as { value?: number }).value;
    if (typeof val === "number") parsed.effectIntensity = Math.max(0, Math.min(1, val));
  }

  if (
    typeof properties.backgroundBrightness === "object" &&
    properties.backgroundBrightness != null
  ) {
    const val = (properties.backgroundBrightness as { value?: number }).value;
    if (typeof val === "number") parsed.backgroundBrightness = Math.max(0, Math.min(1, val));
  }

  if (typeof properties.scanlineIntensity === "object" && properties.scanlineIntensity != null) {
    const val = (properties.scanlineIntensity as { value?: number }).value;
    if (typeof val === "number") parsed.scanlineIntensity = Math.max(0, Math.min(1, val));
  }

  if (typeof properties.showDate === "object" && properties.showDate != null) {
    const val = (properties.showDate as { value?: boolean }).value;
    if (typeof val === "boolean") parsed.showDate = val;
  }

  if (typeof properties.showDigitalTime === "object" && properties.showDigitalTime != null) {
    const val = (properties.showDigitalTime as { value?: boolean }).value;
    if (typeof val === "boolean") parsed.showDigitalTime = val;
  }

  if (typeof properties.canvasQuality === "object" && properties.canvasQuality != null) {
    const val = (properties.canvasQuality as { value?: string }).value;
    if (val === "low" || val === "medium" || val === "high" || val === "ultra") {
      parsed.canvasQuality = val;
    }
  }

  return parsed;
}

export function applyWallpaperSettings(partial: Partial<WallpaperSettings>) {
  const prev = currentSettings;
  currentSettings = { ...prev, ...partial };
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

if (typeof window !== "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (window as any).wallpaperPropertyListener = {
    applyUserProperties(properties: Record<string, unknown>) {
      const partial = parseWallpaperProperties(properties);
      applyWallpaperSettings(partial);
    },
  };
}
