export const DESIGN = {
  width: 1920,
  height: 1200,
  targetWidth: 3840,
  targetHeight: 2400,
  assetScale: 2,
  aspect: 16 / 10,
} as const;

export const SAFE_AREA_16_9 = {
  width: DESIGN.width,
  height: 1080,
  cropY: (DESIGN.height - 1080) / 2,
} as const;

export type ViewportRect = {
  width: number;
  height: number;
};

export type VisibleLogicalRect = ViewportRect & {
  x: number;
  y: number;
  scale: number;
};

export function getCoverScale(viewportWidth: number, viewportHeight: number) {
  const safeWidth = Math.max(1, viewportWidth);
  const safeHeight = Math.max(1, viewportHeight);

  return Math.max(safeWidth / DESIGN.width, safeHeight / DESIGN.height);
}

export function getVisibleLogicalRect(
  viewportWidth: number,
  viewportHeight: number,
): VisibleLogicalRect {
  const scale = getCoverScale(viewportWidth, viewportHeight);
  const width = viewportWidth / scale;
  const height = viewportHeight / scale;

  return {
    x: (DESIGN.width - width) / 2,
    y: (DESIGN.height - height) / 2,
    width,
    height,
    scale,
  };
}
