import type { CanvasColorSpaceMode } from "./clockTuning";

export type CanvasRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CanvasTexture = {
  x: number;
  y: number;
  canvas: HTMLCanvasElement;
};

export function createCanvas(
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

export function get2dContext(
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

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();

    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load image ${src}`));
    image.src = src;
  });
}
