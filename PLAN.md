# Esperanta — Codex / AI Coding Agent 执行计划

## 0. 任务定位

你正在开发一个 Wallpaper Engine Web 壁纸项目，项目名为 **Esperanta**。

这是一个以 4K 16:10 为主目标的动态 HUD 时钟壁纸。视觉参考是一张绿色科幻仪表盘式时钟图：深绿色背景、中心机械时钟、跳动指针、HUD 文本、扫描线、圆弧轨迹、噪声、发光和小型状态标签。

请把本文件当作实现规范。优先按阶段完成，避免一次性大重构。

## 0.1 初始化快照

记录时间：2026-05-09。

当前仓库状态：

1. 项目是 Vite / React / TypeScript 模板，入口仍是默认示例页面。
2. `package.json` 已包含 React 19、Vite 8、TypeScript 6、React Compiler 相关依赖。
3. `vite.config.ts` 已通过 `@rolldown/plugin-babel` 和 `reactCompilerPreset()` 接入 React Compiler。
4. 尚未添加 `@chenglou/pretext`。
5. 尚未建立 `src/app`、`src/components`、`src/hooks`、`src/lib`、`src/styles` 等目标目录结构。
6. 当前静态资源只有模板资产：`src/assets/hero.png`、`react.svg`、`vite.svg`、`public/icons.svg`、`public/favicon.svg`。
7. 尚未添加 Wallpaper Engine 所需的 `public/wallpaper/project.json` 和 `preview.jpg`。
8. 当前目录不是 git 仓库，提交顺序仅作为后续版本控制建议。

下一步执行目标：

1. 从 Phase 1 开始，先建立基础结构、设计常量、全局样式与最小 App。
2. 添加 `@chenglou/pretext` 前先确认是否允许联网安装依赖。
3. 每完成一个阶段运行 `pnpm build`，发现问题立即修正。

## 0.2 会话推进纪律

每次 Codex / AI Coding Agent 会话最多只完成一个 Phase。可以阅读后续 Phase 以理解边界，但不得把后续实现提前塞进当前会话。

每次会话必须细、慎、可验收：

1. 先确认当前 Phase 的范围、依赖和现有代码状态。
2. 只修改完成当前 Phase 必需的文件。
3. 每完成当前 Phase 后运行对应命令，至少运行 `pnpm build`。
4. 若发现后续 Phase 才应处理的问题，只记录为注意事项，不抢先实现。
5. 会话结束前必须在对应 Phase 小节下写入：
   - 本次会话总结。
   - 后续会话要注意的事项。

---

## 1. 核心目标

实现一个可在 Wallpaper Engine 中运行的 Web 壁纸：

1. 使用 **React 19 + React Compiler + Vite 8 + TypeScript + pnpm**。
2. 背景为原生 **16:10 视频 / 图片**，目标 4K：`3840 × 2400`。
3. 指针为 PNG 资源。
4. 指针动画为 **每秒跳动一次**，跳动时带 **overshoot 回弹**。
5. 背景之外的动态效果主要由 **React + Canvas** 实现。
6. 文字部分可善用 **@chenglou/pretext**，尤其是 Canvas HUD 小字、象限标签、微型状态文本。
7. 优先支持 **16:10**，其次兼容 **16:9**。
8. 不依赖外部网络资源。
9. 构建产物可以作为 Wallpaper Engine Web 壁纸离线运行。
10. 长时间运行稳定，避免明显 CPU / GPU / 内存浪费。
11. 目标 Chromium 版本 **124.0.0.0**（Wallpaper Engine 嵌入式浏览器）。必须使用该版本已支持的特性，不得使用需要更高版本的功能。

---

## 2. 非目标

第一版不要做这些事：

1. 不要实现主题市场、在线下载素材或远程配置。
2. 不要把背景视频逐帧绘制到 Canvas。
3. 不要把所有文字都强制迁移到 Canvas。
4. 不要引入重型动画库。
5. 不要为了视觉效果使用全屏高成本 blur。
6. 不要一次性加入过多 Wallpaper Engine 用户配置项。
7. 不要牺牲 16:10 主构图去过度适配其他比例。

---

## 3. 技术原则

### 3.1 层级分工

页面应拆成以下视觉层：

```txt
Layer 0: BackgroundLayer
- 原生 video / picture / img
- 只负责背景，不进入 Canvas

Layer 1: CanvasEffects
- 扫描线
- 圆弧轨迹
- 粒子 / 噪声
- glow
- 小型 HUD 文本
- DEPTH 条形图
- 象限微文本

Layer 2: Static / DOM HUD
- 大号月份
- 大号日期
- 右侧 HH:mm
- 角落小字

Layer 3: ClockHands
- PNG 时针 / 分针 / 秒针
- 中心环
- overshoot 跳动动画
```

### 3.2 4K 与逻辑坐标

使用双坐标策略：

```txt
目标素材尺寸：3840 × 2400
运行逻辑尺寸：1920 × 1200
assetScale：2
主比例：16:10
```

代码中使用 `1920 × 1200` 作为逻辑设计坐标，素材按 2x 或更高质量导出。

建议常量：

```ts
export const DESIGN = {
  width: 1920,
  height: 1200,
  targetWidth: 3840,
  targetHeight: 2400,
  assetScale: 2,
  aspect: 16 / 10,
} as const;
```

### 3.3 16:9 兼容

16:10 是完整画面。16:9 是裁切兼容。

```txt
16:10 logical frame: 1920 × 1200
16:9 safe area:     1920 × 1080
上下各 60 logical px 可被裁切
```

必须保留在 16:9 safe area 内：

1. 中心时钟。
2. 三根指针和中心环。
3. 左侧日期主体。
4. 右侧数字时间。
5. 核心象限文字。
6. 主要 Canvas 特效中心区域。

允许在 16:9 下轻微裁切或弱化：

1. 顶部小字。
2. 底部角落版权字。
3. 外圈弧线。
4. 边缘噪声。
5. 装饰性方块。

---

## 4. 推荐目录结构

请尽量整理成以下结构：

```txt
src/
  app/
    App.tsx
    App.css

  assets/
    bg/
      esperanta-3840x2400.webm
      esperanta-3840x2400.mp4
      esperanta-3840x2400.jpg
    hands/
      hand-hour.png
      hand-minute.png
      hand-second.png
      center-ring.png
    hud/
      overlay-16x10.png
      noise.png

  components/
    BackgroundLayer/
      BackgroundLayer.tsx
      BackgroundLayer.css
    CanvasEffects/
      CanvasEffects.tsx
      CanvasEffects.css
      effects.ts
      drawHud.ts
    Clock/
      Clock.tsx
      Clock.css
      ClockHand.tsx
    HudText/
      HudText.tsx
      HudText.css
    SafeFrame/
      SafeFrame.tsx
      SafeFrame.css

  hooks/
    useClockTick.ts
    useReducedAnimation.ts
    useViewport.ts
    useWallpaperProperties.ts

  lib/
    clockMath.ts
    easing.ts
    layout.ts
    performance.ts
    text/
      fonts.ts
      pretextLayout.ts
      textCache.ts
      drawTextBlock.ts

  styles/
    globals.css
    variables.css

  main.tsx
```

发布相关文件：

```txt
public/
  wallpaper/
    project.json
    preview.jpg
```

---

## 5. 依赖要求

先检查现有 `package.json`。

如果缺少 `@chenglou/pretext`，添加：

```bash
pnpm add @chenglou/pretext
```

不要新增不必要的动画库、图形库或 UI 框架。

推荐保持核心依赖轻量：

```txt
react
react-dom
@chenglou/pretext
```

开发依赖保留项目已有的 TypeScript、Vite、ESLint、React Compiler 相关依赖即可。

---

## 6. React Compiler 要求

请检查 `vite.config.ts`，确保 React Compiler 已通过 Babel plugin 接入。

组件编写原则：

1. 保持组件纯净。
2. 时间源集中在 hook 中。
3. Canvas 动画不要每帧触发 React setState。
4. 避免过度使用 `useMemo` / `useCallback`，除非确实能减少昂贵计算。
5. DOM HUD 与 Canvas 特效保持职责清晰。
6. 不要把所有逻辑塞进 `App.tsx`。

---

## 7. 背景层实现规范

### 7.1 背景资源

背景为原生 16:10 视频 / 图片：

```txt
esperanta-3840x2400.webm
esperanta-3840x2400.mp4
esperanta-3840x2400.jpg
```

加载优先级：

```txt
webm → mp4 → jpg
```

### 7.2 背景行为

要求：

1. `autoplay`。
2. `muted`。
3. `loop`。
4. `playsInline`。
5. `object-fit: cover`。
6. `object-position: center center`。
7. 不拉伸。
8. 不经过 Canvas 重绘。
9. 视频失败时显示 jpg fallback。

示意 CSS：

```css
.backgroundLayer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #020800;
}

.backgroundLayer video,
.backgroundLayer img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center center;
  filter: brightness(var(--bg-brightness, 1)) contrast(var(--bg-contrast, 1))
    saturate(var(--bg-saturation, 1));
}
```

验收：

1. 3840 × 2400 清晰。
2. 1920 × 1200 不变形。
3. 3840 × 2160 通过 cover 裁切，不拉伸。
4. 视频失败时 jpg fallback 生效。
5. Wallpaper Engine 中可自动播放。

---

## 8. 布局系统

实现 `useViewport` 和 `SafeFrame`。

### 8.1 stage scale

以 `1920 × 1200` 为逻辑画布。

```ts
export function getCoverScale(viewportWidth: number, viewportHeight: number) {
  return Math.max(viewportWidth / DESIGN.width, viewportHeight / DESIGN.height);
}
```

`SafeFrame` 示例：

```css
.safeFrame {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 1920px;
  height: 1200px;
  transform: translate(-50%, -50%) scale(var(--stage-scale));
  transform-origin: center;
}
```

### 8.2 调试开关

可添加开发用 safe area overlay，但默认关闭。

调试内容：

1. 16:10 外框。
2. 16:9 safe area。
3. 时钟中心点。
4. 指针旋转轴。

验收：

1. 窗口缩放时中心不漂移。
2. 16:10 完整。
3. 16:9 核心元素不被裁切。
4. 坐标逻辑清晰，后续好调位置。

---

## 9. 时钟数学

实现 `src/lib/clockMath.ts`。

### 9.1 角度计算

```ts
export function getClockAngles(date: Date) {
  const seconds = date.getSeconds();
  const minutes = date.getMinutes();
  const hours = date.getHours() % 12;

  return {
    second: seconds * 6,
    minute: minutes * 6 + seconds * 0.1,
    hour: hours * 30 + minutes * 0.5 + seconds * (0.5 / 60),
  };
}
```

说明：

1. 秒针每秒跳 6°。
2. 分针每秒可轻微变化，保证角度真实。
3. 时针每秒可轻微变化，保证角度真实。
4. 动画表现是跳动，不是平滑扫秒。

### 9.2 时间格式

实现：

```ts
formatDigitalTime(date, mode);
formatMonth(date);
formatDay(date);
```

默认：

```txt
24h
HH:mm
英文月份大写，例如 MAY
```

验收时间点：

```txt
00:00:00
00:00:59 → 00:01:00
11:59:59 → 12:00:00
23:59:59 → 00:00:00
```

---

## 10. 指针 overshoot 动画

### 10.1 基本要求

三根指针均为 PNG：

```txt
hand-hour.png
hand-minute.png
hand-second.png
center-ring.png
```

动画要求：

1. 每秒跳动一次。
2. 跳到目标角度时略微超过。
3. 然后回弹到准确目标角度。
4. 跨 360° 时不能反向抽搐。
5. 长时间运行角度不能漂移。
6. 不要使用普通 `transition: transform 1s linear`。

### 10.2 推荐参数

```txt
秒针 duration: 420ms
分针 duration: 520ms
时针 duration: 620ms

秒针 overshoot: 1.8deg - 2.5deg
分针 overshoot: 0.35deg - 0.8deg
时针 overshoot: 0.08deg - 0.2deg
```

默认可取：

```txt
second: duration 420ms, overshoot 2.2deg
minute: duration 520ms, overshoot 0.45deg
hour:   duration 620ms, overshoot 0.12deg
```

### 10.3 easing

实现 `src/lib/easing.ts`：

```ts
export function backOut(t: number, overshoot = 1.7) {
  const clamped = Math.min(1, Math.max(0, t));
  const x = clamped - 1;
  return 1 + x * x * ((overshoot + 1) * x + overshoot);
}
```

### 10.4 角度插值

对于时钟，优先顺时针。

```ts
export function clockwiseDelta(from: number, to: number) {
  let delta = (to - from) % 360;
  if (delta < 0) delta += 360;
  return delta;
}

export function interpolateClockwiseAngle(from: number, to: number, progress: number) {
  const delta = clockwiseDelta(from, to);
  return from + delta * progress;
}
```

注意：

1. 秒针从 354° 到 0° 应走 +6°。
2. 不应走 -354°。
3. 如果遇到初始化场景，不要从 0° 大幅旋转到当前时间；首次渲染直接落在当前角度。

### 10.5 ClockHand 组件

`ClockHand` 只负责显示与动画，不自己读取 `Date`。

建议 props：

```ts
type ClockHandProps = {
  src: string;
  targetAngle: number;
  className?: string;
  durationMs: number;
  overshootDeg: number;
  width: number;
  height: number;
  transformOrigin: string;
  zIndex: number;
};
```

验收：

1. 秒针每秒跳动。
2. overshoot 肉眼可见但不夸张。
3. 跨分钟不卡顿。
4. 跨小时不卡顿。
5. 跨 12 点不反转。
6. 4K 下指针边缘清晰。
7. 窗口缩放后旋转轴仍对齐中心。

---

## 11. DOM HUD 文本

大号文字优先用 DOM 实现，便于清晰渲染和调试。

建议 DOM 文本：

```txt
左侧：
- MAY
- 日期数字，例如 8
- ARKNIGHTS

右侧：
- HH:mm
- Kal'tsit: Esperanta
- R002
- 7th ANNIVERSARY
```

要求：

1. 字体使用本地或系统 fallback，不依赖远程字体。
2. 大号时间和日期在 4K 下必须清晰。
3. 文字位置使用逻辑坐标。
4. 16:9 下主要大字不可被裁切。
5. 可通过 CSS variable 控制亮度和 glow。

---

## 12. @chenglou/pretext 文字系统

### 12.1 使用范围

适合用 Pretext + Canvas 的文字：

```txt
QUADRANT[I]
QUADRANT[II]
QUADRANT[III]
QUADRANT[V]
Kal'tsit
Arknights
DEPTH +2
CRITICAL PHASE TRANSITION
小型坐标数字
Canvas HUD 微标签
装饰性系统文本
```

不强制迁移到 Canvas 的文字：

```txt
MAY
日期数字
右侧 HH:mm
左下 / 右下角落大号标识
```

### 12.2 封装要求

不要让业务组件到处直接调用 Pretext。

新增模块：

```txt
src/lib/text/fonts.ts
src/lib/text/pretextLayout.ts
src/lib/text/textCache.ts
src/lib/text/drawTextBlock.ts
```

### 12.3 缓存规则

必须缓存文字 layout。

Cache key 至少包括：

```txt
text
font
width
lineHeight
letterSpacing / tracking 如果有
align
```

禁止：

1. 每帧 `prepare`。
2. 每帧 `layout`。
3. 每帧创建大量 text object。
4. Canvas 主循环里重新计算不变文本布局。

允许重新 layout 的情况：

1. 窗口 resize。
2. 文本内容变化。
3. 字体大小变化。
4. Wallpaper Engine 属性改变。
5. 语言切换。

### 12.4 绘制接口建议

```ts
export type HudTextLayoutInput = {
  text: string;
  font: string;
  width: number;
  lineHeight?: number;
  align?: "left" | "center" | "right";
};

export function getTextLayout(input: HudTextLayoutInput): HudTextLayoutResult;

export function drawHudText(
  ctx: CanvasRenderingContext2D,
  layout: HudTextLayoutResult,
  options: {
    x: number;
    y: number;
    color: string;
    alpha?: number;
    glow?: number;
    align?: "left" | "center" | "right";
  },
): void;
```

验收：

1. Canvas 中能绘制小型 HUD 标签。
2. 小字不会因为窗口 resize 乱位。
3. 每帧不重复 layout。
4. 4K 下小字清晰可读。
5. 构建通过。

---

## 13. CanvasEffects 实现规范

### 13.1 Canvas 职责

Canvas 负责背景之外的动态 HUD 特效：

1. 扫描线。
2. 圆弧轨迹。
3. 中心 glow。
4. 小方块闪烁。
5. DEPTH 条形图。
6. 粒子漂移。
7. 噪声颗粒。
8. 小型 HUD 文本。
9. 象限文字。

### 13.2 不做的事

Canvas 不负责：

1. 绘制背景视频。
2. 绘制大号日期和大号时间。
3. 每帧 text layout。
4. 全屏高斯模糊。
5. 高频 React state 更新。

### 13.3 RAF 管理

要求：

1. 使用 `requestAnimationFrame`。
2. 组件卸载时取消 RAF。
3. `document.hidden` 时暂停或降到低频。
4. resize 时更新 canvas 尺寸。
5. 不允许多个 RAF loop 重复叠加。

### 13.4 DPR 与性能

4K 下限制 DPR。

默认：

```ts
const MAX_DPR = 1.25;
const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
```

预留质量档位：

```ts
export type CanvasQuality = "low" | "medium" | "high" | "ultra";

export const CANVAS_QUALITY = {
  low: { dpr: 1, particleScale: 0.6, glowScale: 0.25 },
  medium: { dpr: 1.25, particleScale: 0.8, glowScale: 0.33 },
  high: { dpr: 1.5, particleScale: 1, glowScale: 0.5 },
  ultra: { dpr: 2, particleScale: 1.25, glowScale: 0.5 },
} as const;
```

第一版默认 `medium`。

### 13.5 glow 策略

不要对全屏做高成本 blur。

推荐：

1. 小范围 glow 用 `shadowBlur`。
2. 大范围柔光用低分辨率 offscreen canvas。
3. offscreen canvas 尺寸为主 canvas 的 `0.25x` 到 `0.5x`。
4. 绘制后放大叠回主 canvas。

避免：

1. 全屏 `filter: blur(20px)` 动态层。
2. 每帧 `ctx.filter = 'blur(...)'` 大面积使用。
3. 多层全屏透明 blur 叠加。

验收：

1. 3840 × 2400 下动画稳定。
2. CPU / GPU 占用可接受。
3. 页面隐藏后不继续满速绘制。
4. 内存不会持续上涨。
5. Canvas 不遮挡时钟可读性。

---

## 14. Wallpaper Engine 属性预留

第一版可以不完整接入属性面板，但必须保留 hook。

实现：

```ts
export type WallpaperSettings = {
  clockMode: "24h" | "12h";
  effectIntensity: number;
  backgroundBrightness: number;
  scanlineIntensity: number;
  showDate: boolean;
  showDigitalTime: boolean;
  canvasQuality: "low" | "medium" | "high" | "ultra";
};

export function useWallpaperProperties(): WallpaperSettings {
  return {
    clockMode: "24h",
    effectIntensity: 1,
    backgroundBrightness: 1,
    scanlineIntensity: 1,
    showDate: true,
    showDigitalTime: true,
    canvasQuality: "medium",
  };
}
```

后续可接入：

```ts
declare global {
  interface Window {
    wallpaperPropertyListener?: {
      applyUserProperties?: (properties: unknown) => void;
    };
  }
}
```

第一版不要为了属性系统阻塞核心壁纸实现。

---

## 15. 实施阶段

请按以下阶段实现。每个阶段完成后运行构建，不要等到最后才检查。

---

### Phase 1 — 项目检查与基础结构

任务：

1. 检查 `package.json`。
2. 检查 Vite / React Compiler 配置。
3. 添加或确认 `@chenglou/pretext`。
4. 建立目录结构。
5. 添加 `DESIGN` 常量。
6. 添加全局 CSS reset。
7. 添加基础 CSS variables。
8. 新建本文件或同步为 `PLAN.md` / `AGENTS.md`。

命令：

```bash
pnpm install
pnpm build
```

验收：

1. build 通过。
2. 页面可显示最小 App。
3. 没有远程资源依赖。
4. 目录结构清晰。

本次会话总结（2026-05-09）：

1. 已检查 `package.json`，项目保持 React 19、Vite 8、TypeScript、pnpm 与 React Compiler 基线。
2. 已检查 `vite.config.ts`，React Compiler 仍通过 `@rolldown/plugin-babel` 与 `reactCompilerPreset()` 接入。
3. 已通过 `pnpm add @chenglou/pretext` 添加 `@chenglou/pretext`，并更新 `pnpm-lock.yaml`。
4. 已建立 `src/app`、`src/components`、`src/hooks`、`src/lib`、`src/lib/text`、`src/styles`、`src/assets/bg`、`src/assets/hands`、`src/assets/hud` 与 `public/wallpaper` 基础目录。
5. 已添加 `src/lib/layout.ts`，包含 `DESIGN` 与 `SAFE_AREA_16_9` 常量。
6. 已将模板入口改为 `src/app/App.tsx` 与 `src/app/App.css`，页面显示 Esperanta 最小 HUD 校准舞台。
7. 已添加 `src/styles/variables.css` 与 `src/styles/globals.css`，移除模板示例样式入口。
8. 已运行 `pnpm build`，构建通过。
9. 浏览器检查暂停前发现 Vite dev 预构建会让 React Compiler runtime 与 React DOM 命中不同 React 模块入口，已在 `vite.config.ts` 添加 `resolve.dedupe: ['react', 'react-dom']` 稳定 React 单例解析。该项按用户要求暂未继续做浏览器复验。

后续会话注意事项：

1. 下一次会话只推进 Phase 2，不要提前实现 Phase 3 之后的时钟数学、指针动画、DOM HUD 或 Canvas 特效。
2. Phase 2 应把当前最小校准舞台继续拆成 `BackgroundLayer`、`useViewport` 与 `SafeFrame`，并保持 `App.tsx` 只做组合。
3. 背景层必须使用原生 video / img，不要把背景绘制进 Canvas。
4. 当前 `public/wallpaper` 只有占位目录，`project.json` 与 `preview.jpg` 留给 Phase 8。
5. Phase 2 开始时建议先重启 dev server 并清理必要的 Vite 预构建缓存，确认 React 去重配置已经生效。

---

### Phase 2 — 背景层与 16:10 布局

任务：

1. 实现 `BackgroundLayer`。
2. 支持 webm / mp4 / jpg fallback。
3. 实现 `useViewport`。
4. 实现 `SafeFrame`。
5. 实现 16:10 cover 缩放。
6. 添加 16:9 safe area 调试能力。

命令：

```bash
pnpm build
```

验收：

1. 16:10 不变形。
2. 16:9 核心区域可见。
3. 背景视频自动播放、循环、静音。
4. 视频失败时图片可显示。

本次会话总结（2026-05-09）：

1. 已实现 `src/components/BackgroundLayer/BackgroundLayer.tsx` 与样式文件，支持 `webm → mp4 → jpg → CSS placeholder` 的原生媒体 fallback；当前初版未接入实际背景图，因此默认显示本地深绿色 HUD 占位光场。
2. 已实现 `src/hooks/useViewport.ts`，使用 `useSyncExternalStore` 订阅 viewport，resize 通过 `requestAnimationFrame` 合并，避免高频 React state 更新。
3. 已扩展 `src/lib/layout.ts`，加入 `getCoverScale` 与 `getVisibleLogicalRect`，继续以 `1920 × 1200` 作为逻辑坐标。
4. 已实现 `src/components/SafeFrame/SafeFrame.tsx` 与样式文件，使用 center + cover scale 布局，并提供默认关闭的 16:9 safe area 调试层；开发时可通过 `?safe-frame` 打开。
5. 已改造 `src/app/App.tsx`，让 App 只组合 BackgroundLayer、SafeFrame 和 Phase 2 校准内容，未提前实现 Phase 3 之后的时钟数学、指针动画、DOM 时间大字或 Canvas 特效。
6. 已运行 `pnpm lint` 与 `pnpm build`，均通过。
7. 已用浏览器检查 `1920 × 1200` 与 `1920 × 1080`：16:10 scale 为 `1.000`，16:9 scale 为 `1.000` 且上下按 60 logical px 裁切，控制台无 warning/error。

后续会话注意事项：

1. Phase 3 再实现 `clockMath.ts`、`useClockTick.ts` 与时间格式化，不要把 tick 源散落进组件。
2. 真实背景素材接入时，只需要给 `BackgroundLayer` 传入 `webm`、`mp4`、`jpg` 路径；继续保持背景为原生 video / img，不进入 Canvas。
3. `?safe-frame` 只作为开发调试入口，发布前默认关闭即可。

---

### Phase 3 — 时钟数学与 tick 源

任务：

1. 实现 `clockMath.ts`。
2. 实现 `useClockTick.ts`。
3. 每秒边界触发一次 tick。
4. 实现日期、月份和时间格式化。
5. 首次渲染直接使用当前时间，不播放大幅初始化旋转。

命令：

```bash
pnpm build
```

验收：

1. 当前时间正确。
2. 日期正确。
3. 跨分钟正确。
4. 跨小时正确。
5. 跨午夜日期更新。

---

### Phase 4 — PNG 指针与 overshoot 动画

任务：

1. 实现 `Clock`。
2. 实现 `ClockHand`。
3. 放置三根 PNG 指针。
4. 实现每秒跳动一次。
5. 实现 overshoot 回弹。
6. 处理 360° 跨越。
7. 对齐中心旋转轴。

命令：

```bash
pnpm build
```

验收：

1. 秒针每秒跳一次。
2. 分针和时针也按真实时间微跳。
3. overshoot 有机械仪表感。
4. 23:59:59 → 00:00:00 不反向抽搐。
5. 4K 下 PNG 清晰。

---

### Phase 5 — DOM HUD 大字

任务：

1. 实现 `HudText`。
2. 左侧显示月份和日期。
3. 右侧显示 `HH:mm`。
4. 添加顶部和底部小字。
5. 使用 CSS glow 和透明度贴近参考图。
6. 确保大字在 16:9 safe area 内。

命令：

```bash
pnpm build
```

验收：

1. 大字清晰。
2. 位置接近参考图。
3. 16:10 完整。
4. 16:9 主要文字可见。

---

### Phase 6 — Pretext 小型 HUD 文本系统

任务：

1. 实现 `fonts.ts`。
2. 实现 `pretextLayout.ts`。
3. 实现 `textCache.ts`。
4. 实现 `drawTextBlock.ts`。
5. 用 Pretext 绘制 Canvas 小字。
6. 缓存所有稳定文本 layout。

命令：

```bash
pnpm build
```

验收：

1. `QUADRANT` 等小字可绘制。
2. 小字位置稳定。
3. 每帧不重复 layout。
4. resize 后重新 layout 正确。

---

### Phase 7 — Canvas HUD 特效

任务：

1. 实现 `CanvasEffects`。
2. 实现 RAF loop。
3. 实现 DPR cap。
4. 实现扫描线。
5. 实现中心圆弧和脉冲。
6. 实现小方块闪烁。
7. 实现 DEPTH 条形图。
8. 实现轻量噪声。
9. 实现低分辨率 glow buffer。
10. 页面隐藏时暂停或降级。

命令：

```bash
pnpm build
```

验收：

1. 4K 下性能可接受。
2. 动态效果不盖住时钟。
3. 没有多个 RAF loop。
4. 页面隐藏时不会满速运行。
5. 长时间运行无内存上涨趋势。

---

### Phase 8 — Wallpaper Engine 集成

任务：

1. 添加 `public/wallpaper/project.json`。
2. 添加 `preview.jpg` 占位或真实预览图。
3. 确认构建产物路径相对可用。
4. 确认无外部网络请求。
5. 添加 `useWallpaperProperties` 预留。
6. 补充 README。

命令：

```bash
pnpm build
pnpm preview
```

验收：

1. dist 可离线运行。
2. Wallpaper Engine 可导入。
3. 视频正常播放。
4. 预览图存在。
5. README 包含开发、构建、导入说明。

---

### Phase 9 — QA 与最终修复

执行测试：

```txt
分辨率：
- 3840 × 2400
- 2560 × 1600
- 1920 × 1200
- 3840 × 2160
- 2560 × 1440
- 1920 × 1080

时间：
- 00:00:00
- 00:00:59 → 00:01:00
- 11:59:59 → 12:00:00
- 23:59:59 → 00:00:00

行为：
- 窗口缩放
- 页面隐藏后恢复
- 运行 10 分钟
- 视频加载失败 fallback
```

最终命令：

```bash
pnpm lint
pnpm build
```

如果 lint 有项目既有问题，请只修复与本任务相关且低风险的问题，不要大规模改写无关代码。

---

## 16. 推荐提交顺序

```txt
Commit 1: Add PLAN / AGENTS instructions and 4K design constants
Commit 2: Add @chenglou/pretext and text layout wrapper
Commit 3: Implement 4K 16:10 BackgroundLayer
Commit 4: Implement SafeFrame and viewport scaling
Commit 5: Implement clock math and tick source
Commit 6: Implement PNG clock hands with overshoot animation
Commit 7: Implement DOM date and time HUD
Commit 8: Implement Pretext-powered Canvas HUD text
Commit 9: Implement Canvas effects with DPR cap and glow buffer
Commit 10: Add Wallpaper Engine files and README
Commit 11: Final QA fixes for 4K / 16:10 / 16:9 / performance
```

---

## 17. Review Agent 检查清单

请最终 review agent 只做审查和小修复，不要重构整个项目。

重点检查：

1. 是否以 `3840 × 2400` 为 4K 16:10 目标。
2. 是否使用 `1920 × 1200` 逻辑坐标。
3. 背景是否是原生 video / image。
4. 背景是否没有被 Canvas 重绘。
5. 秒针是否每秒跳动一次。
6. 指针是否带 overshoot 回弹。
7. 指针跨 360° 是否不反向抽搐。
8. `@chenglou/pretext` 是否只用于合适的小型 HUD 文本布局。
9. Pretext 是否有缓存。
10. Canvas 是否限制 DPR。
11. Canvas 是否避免全屏高成本 blur。
12. 页面隐藏时 RAF 是否暂停或降级。
13. 16:9 下核心内容是否在 safe area 内。
14. 是否无外部网络资源。
15. `pnpm build` 是否通过。
16. README 是否能指导 Wallpaper Engine 导入。

---

## 18. 最终完成定义

项目完成时必须满足：

1. `pnpm build` 成功。
2. App 默认展示 Esperanta 壁纸。
3. 背景为 4K 16:10 原生视频 / 图片。
4. PNG 指针与真实时间同步。
5. 指针每秒跳动一次并带 overshoot。
6. DOM 大字日期和时间清晰。
7. Canvas HUD 特效正常运行。
8. Pretext 小型 HUD 文本渲染稳定。
9. 16:10 最佳，16:9 可用。
10. Wallpaper Engine 可离线加载。
11. 无外链资源。
12. 长时间运行无明显性能或内存问题。

---

## 19. 一句话架构决策

```txt
背景：4K 16:10 原生 video / image
大字：React DOM
小型 HUD 文本：Canvas + @chenglou/pretext
动态特效：Canvas + DPR cap + 低分辨率 glow buffer
指针：PNG + JS overshoot animation
布局：1920 × 1200 logical coordinate，3840 × 2400 asset target
发布：Wallpaper Engine Web 离线壁纸
```
