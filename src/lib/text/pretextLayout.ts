import {
  layoutWithLines,
  prepareWithSegments,
  type PreparedTextWithSegments,
} from "@chenglou/pretext";

export type PretextAlign = "left" | "center" | "right";

export type PretextLayoutOptions = {
  text: string;
  font: string;
  width: number;
  lineHeight: number;
  letterSpacing?: number;
  align?: PretextAlign;
};

export type PretextLayoutLine = {
  text: string;
  width: number;
  x: number;
  y: number;
};

export type PretextLayout = {
  width: number;
  height: number;
  lineHeight: number;
  lineCount: number;
  lines: PretextLayoutLine[];
};

const preparedCache = new Map<string, PreparedTextWithSegments>();
const layoutCache = new Map<string, PretextLayout>();

export async function waitForCanvasTextFont(font: string) {
  if (typeof document === "undefined" || !("fonts" in document)) {
    return;
  }

  await document.fonts.load(font);
}

export function getPretextLayout(options: PretextLayoutOptions): PretextLayout {
  const width = Math.max(1, options.width);
  const lineHeight = Math.max(1, options.lineHeight);
  const letterSpacing = options.letterSpacing ?? 0;
  const align = options.align ?? "left";
  const key = createLayoutKey({
    ...options,
    width,
    lineHeight,
    letterSpacing,
    align,
  });
  const cached = layoutCache.get(key);

  if (cached) {
    return cached;
  }

  const prepared = getPreparedText(options.text, options.font, letterSpacing);
  const result = layoutWithLines(prepared, width, lineHeight);
  const lines = result.lines.map((line, index) => ({
    text: line.text,
    width: line.width,
    x: getAlignedLineX(line.width, width, align),
    y: index * lineHeight,
  }));
  const layout: PretextLayout = {
    width,
    height: result.height,
    lineHeight,
    lineCount: result.lineCount,
    lines,
  };

  layoutCache.set(key, layout);

  return layout;
}

function getPreparedText(text: string, font: string, letterSpacing: number) {
  const key = createPreparedKey(text, font, letterSpacing);
  const cached = preparedCache.get(key);

  if (cached) {
    return cached;
  }

  const prepared = prepareWithSegments(text, font, { letterSpacing });

  preparedCache.set(key, prepared);

  return prepared;
}

function getAlignedLineX(lineWidth: number, width: number, align: PretextAlign) {
  if (align === "right") {
    return width - lineWidth;
  }

  if (align === "center") {
    return (width - lineWidth) / 2;
  }

  return 0;
}

function createPreparedKey(text: string, font: string, letterSpacing: number) {
  return JSON.stringify([text, font, letterSpacing]);
}

function createLayoutKey(options: Required<PretextLayoutOptions>) {
  return JSON.stringify([
    options.text,
    options.font,
    options.width,
    options.lineHeight,
    options.letterSpacing,
    options.align,
  ]);
}
