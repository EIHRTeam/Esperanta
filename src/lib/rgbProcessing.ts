import type { CanvasColorSpaceMode, CurvePoint } from "./clockTuning";
import { createCanvas, get2dContext, type CanvasRect } from "./canvas2d";

export type ChannelProcessors = {
  r?: (value: number) => number;
  g?: (value: number) => number;
  b?: (value: number) => number;
};

export function createProcessedTextureFromSource(
  sourceContext: CanvasRenderingContext2D,
  rect: CanvasRect,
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

export function createCurveProcessor(points: CurvePoint[]) {
  const lut = createCurveLut(points);

  return (value: number) => lut[value];
}

export function createExposureProcessor(exposure: number) {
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
