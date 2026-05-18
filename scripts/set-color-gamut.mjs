import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const targetArg = process.argv[2]?.toLowerCase();
const target = normalizeTarget(targetArg);

function normalizeTarget(value) {
  if (value === "srgb" || value === "s-rgb") {
    return "srgb";
  }

  if (value === "p3" || value === "display-p3" || value === "displayp3") {
    return "display-p3";
  }

  return null;
}

async function setColorGamut(mode) {
  await updateCssVars("src/styles/variables.css", palette[mode]);
  await updateHudText(mode);
  await updateBackgroundLayer(mode);
  await updateSafeFrame(mode);
  await updateClockColorSpace(mode);
  await updateBlurImport(mode);
}

async function readProjectFile(relativePath) {
  return readFile(path.join(rootDir, relativePath), "utf8");
}

async function writeProjectFile(relativePath, content) {
  return writeFile(path.join(rootDir, relativePath), content);
}

async function updateCssVars(relativePath, values) {
  let content = await readProjectFile(relativePath);

  for (const [name, value] of Object.entries(values)) {
    const pattern = new RegExp(`(^\\s*${escapeRegExp(name)}:\\s*)([^;]+);`, "m");
    if (!pattern.test(content)) {
      throw new Error(`Could not find CSS variable ${name} in ${relativePath}`);
    }

    content = content.replace(pattern, `$1${value};`);
  }

  await writeProjectFile(relativePath, content);
}

async function updateHudText(mode) {
  const relativePath = "src/components/HudText/HudText.css";
  let content = await readProjectFile(relativePath);
  const hud = hudText[mode];

  content = content.replace(
    /^(\s*color:\s*)(#[0-9a-fA-F]{6}|color\(display-p3 [^)]+\));/m,
    `$1${hud.color};`,
  );

  content = replaceRequired(
    content,
    /text-shadow:\n\s*0 0 14px .*?,\n\s*0 0 30px .*?;/,
    hud.textShadow,
    relativePath,
    "HUD text-shadow block",
  );

  await writeProjectFile(relativePath, content);
}

async function updateBackgroundLayer(mode) {
  const relativePath = "src/components/BackgroundLayer/BackgroundLayer.css";
  let content = await readProjectFile(relativePath);

  content = replaceRequired(
    content,
    /(\.backgroundLayer__placeholder\s*{\s*background:\n)([\s\S]*?)(\n\s*filter:)/,
    `$1${placeholderBackground[mode]}$3`,
    relativePath,
    "background placeholder block",
  );

  await writeProjectFile(relativePath, content);
}

async function updateBlurImport(mode) {
  const relativePath = "src/app/App.tsx";
  let content = await readProjectFile(relativePath);
  const blurAsset = mode === "display-p3" ? "blur.png" : "blur-sRGB.png";
  const blurImportPattern =
    /^(\s*\/\/\s*)?import blurOverlay from ["']\.\.\/assets\/blur(?:-sRGB)?\.png["'];?/m;

  if (!blurImportPattern.test(content)) {
    return;
  }

  content = content.replace(
    blurImportPattern,
    (_, commentPrefix = "") => `${commentPrefix}import blurOverlay from "../assets/${blurAsset}";`,
  );

  await writeProjectFile(relativePath, content);
}

async function updateSafeFrame(mode) {
  const relativePath = "src/components/SafeFrame/SafeFrame.css";
  let content = await readProjectFile(relativePath);
  const values = safeFrame[mode];

  for (const [from, to] of values) {
    content = content.replaceAll(from, to);
  }

  await writeProjectFile(relativePath, content);
}

async function updateClockColorSpace(mode) {
  const relativePath = "src/lib/clockTuning.ts";
  let content = await readProjectFile(relativePath);

  content = replaceRequired(
    content,
    /export const DEFAULT_CLOCK_COLOR_SPACE: CanvasColorSpaceMode = ["'](?:srgb|display-p3)["']/,
    `export const DEFAULT_CLOCK_COLOR_SPACE: CanvasColorSpaceMode = "${mode}"`,
    relativePath,
    "clock canvas color space",
  );

  await writeProjectFile(relativePath, content);
}

function replaceRequired(content, pattern, replacement, file, label) {
  if (!pattern.test(content)) {
    throw new Error(`Could not find ${label} in ${file}`);
  }

  return content.replace(pattern, replacement);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const palette = {
  srgb: {
    "--color-void": "#020805",
    "--color-panel": "#06150e",
    "--color-panel-soft": "rgba(7, 34, 22, 0.72)",
    "--color-grid": "rgba(79, 206, 135, 0.12)",
    "--color-line": "rgba(116, 236, 157, 0.32)",
    "--color-line-strong": "rgba(154, 255, 182, 0.62)",
    "--color-text": "#d8ffe1",
    "--color-text-muted": "rgba(202, 255, 215, 0.62)",
    "--color-accent": "#91ffad",
    "--color-cyan": "#79e7d7",
    "--color-warn": "#f0d67a",
    "--shadow-hud": "0 0 24px rgba(117, 255, 164, 0.22)",
  },
  "display-p3": {
    "--color-void": "color(display-p3 0.008 0.031 0.02)",
    "--color-panel": "color(display-p3 0.024 0.082 0.055)",
    "--color-panel-soft": "color(display-p3 0.027 0.133 0.086 / 0.72)",
    "--color-grid": "color(display-p3 0.31 0.808 0.529 / 0.12)",
    "--color-line": "color(display-p3 0.455 0.925 0.616 / 0.32)",
    "--color-line-strong": "color(display-p3 0.604 1 0.714 / 0.62)",
    "--color-text": "color(display-p3 0.847 1 0.882)",
    "--color-text-muted": "color(display-p3 0.792 1 0.843 / 0.62)",
    "--color-accent": "color(display-p3 0.569 1 0.678)",
    "--color-cyan": "color(display-p3 0.475 0.906 0.843)",
    "--color-warn": "color(display-p3 0.941 0.839 0.478)",
    "--shadow-hud": "0 0 24px color(display-p3 0.459 1 0.643 / 0.22)",
  },
};

const hudText = {
  srgb: {
    color: "#fafaf9",
    textShadow: [
      "text-shadow:",
      "    0 0 14px rgba(211, 255, 197, 0.12),",
      "    0 0 30px rgba(122, 255, 100, 0.08);",
    ].join("\n"),
  },
  "display-p3": {
    color: "color(display-p3 0.98 0.98 0.976)",
    textShadow: [
      "text-shadow:",
      "    0 0 14px color(display-p3 0.827 1 0.773 / 0.12),",
      "    0 0 30px color(display-p3 0.478 1 0.392 / 0.08);",
    ].join("\n"),
  },
};

const placeholderBackground = {
  srgb: [
    "    radial-gradient(circle at 50% 48%, rgba(24, 95, 56, 0.48), transparent 34%),",
    "    radial-gradient(circle at 50% 50%, rgba(121, 231, 215, 0.09), transparent 25%),",
    "    linear-gradient(",
    "      115deg,",
    "      transparent 0 42%,",
    "      rgba(145, 255, 173, 0.075) 42% 42.15%,",
    "      transparent 42.15% 100%",
    "    ),",
    "    linear-gradient(",
    "      245deg,",
    "      transparent 0 45%,",
    "      rgba(240, 214, 122, 0.055) 45% 45.12%,",
    "      transparent 45.12% 100%",
    "    ),",
    "    #020805;",
  ].join("\n"),
  "display-p3": [
    "    radial-gradient(circle at 50% 48%, color(display-p3 0.094 0.373 0.22 / 0.48), transparent 34%),",
    "    radial-gradient(circle at 50% 50%, color(display-p3 0.475 0.906 0.843 / 0.09), transparent 25%),",
    "    linear-gradient(",
    "      115deg,",
    "      transparent 0 42%,",
    "      color(display-p3 0.569 1 0.678 / 0.075) 42% 42.15%,",
    "      transparent 42.15% 100%",
    "    ),",
    "    linear-gradient(",
    "      245deg,",
    "      transparent 0 45%,",
    "      color(display-p3 0.941 0.839 0.478 / 0.055) 45% 45.12%,",
    "      transparent 45.12% 100%",
    "    ),",
    "    color(display-p3 0.008 0.031 0.02);",
  ].join("\n"),
};

const safeFrame = {
  srgb: [
    ["color(display-p3 0.475 0.906 0.843 / 0.66)", "rgba(121, 231, 215, 0.66)"],
    ["color(display-p3 0.475 0.906 0.843 / 0.22)", "rgba(121, 231, 215, 0.22)"],
    ["color(display-p3 0.941 0.839 0.478 / 0.78)", "rgba(240, 214, 122, 0.78)"],
    ["color(display-p3 0.941 0.839 0.478 / 0.18)", "rgba(240, 214, 122, 0.18)"],
    ["color(display-p3 0.941 0.839 0.478 / 0.9)", "rgba(240, 214, 122, 0.9)"],
    ["color(display-p3 0.941 0.839 0.478 / 0.42)", "rgba(240, 214, 122, 0.42)"],
  ],
  "display-p3": [
    ["rgba(121, 231, 215, 0.66)", "color(display-p3 0.475 0.906 0.843 / 0.66)"],
    ["rgba(121, 231, 215, 0.22)", "color(display-p3 0.475 0.906 0.843 / 0.22)"],
    ["rgba(240, 214, 122, 0.78)", "color(display-p3 0.941 0.839 0.478 / 0.78)"],
    ["rgba(240, 214, 122, 0.18)", "color(display-p3 0.941 0.839 0.478 / 0.18)"],
    ["rgba(240, 214, 122, 0.9)", "color(display-p3 0.941 0.839 0.478 / 0.9)"],
    ["rgba(240, 214, 122, 0.42)", "color(display-p3 0.941 0.839 0.478 / 0.42)"],
  ],
};

if (!target) {
  console.error("Usage: pnpm gamut <srgb|display-p3>");
  process.exitCode = 1;
} else {
  await setColorGamut(target);
  console.log(`Set Esperanta color gamut to ${target}.`);
}
