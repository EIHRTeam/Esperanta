# Esperanta Agent Instructions

本文件是给 Codex / AI Coding Agent 的项目级执行规则。完整实现规范以 `PLAN.md` 为准；本文件负责把最重要的约束、阶段顺序和验收习惯压缩成可快速读取的工作指南。

## 项目定位

Esperanta 是一个 Wallpaper Engine Web 壁纸项目，目标是实现 4K 16:10 的动态 HUD 时钟壁纸。

核心视觉方向：

1. 深绿色科幻仪表盘式 HUD。
2. 中心机械时钟。
3. PNG 时针、分针、秒针。
4. 指针每秒跳动一次，并带 overshoot 回弹。
5. DOM 大字日期 / 时间。
6. Canvas 扫描线、圆弧、粒子、噪声、glow、小型 HUD 文本。
7. 优先 16:10，兼容 16:9 裁切。

## 当前基线

记录时间：2025-05-10。

当前项目状态：

1. Vite / React / TypeScript 项目，React Compiler 通过 `@rolldown/plugin-babel` 接入。
2. `@chenglou/pretext` 已安装，待 Phase 6 接入。
3. Phase 1-5 已完成：基础结构、BackgroundLayer、SafeFrame、时钟数学、tick 源、PNG 指针 overshoot 动画、DOM HUD 大字。
4. 已迁移 ESLint → oxlint + oxfmt，配置 `.prettierignore`。
5. 秒针使用分通道纹理重映射：仅 G 通道过 secondCurve LUT，R/B 直通。
6. 分针/时针使用全通道线性曝光增益。
7. `blur-sRGB.png` overlay 已临时禁用。

## Chromium 目标版本

**目标版本：Chromium 124.0.0.0**

Wallpaper Engine Web 壁纸运行在嵌入式 Chromium 中，所有代码必须在该版本上正常工作。开发时应充分利用 Chromium 124 已支持的特性进行优化，但不得使用需要更高版本的功能。

### 可用特性（Chrome ≤ 124）

| 特性                                 | 最低版本 | 项目用途             |
| ------------------------------------ | -------- | -------------------- |
| `color(display-p3 ...)`              | 111      | 时钟指针 P3 广色域绿 |
| Canvas 2D `colorSpace: "display-p3"` | 94       | Canvas 色彩空间      |
| CSS `light-dark()`                   | 123      | 暂未使用，可用       |
| CSS `@property`                      | 85       | 暂未使用，可用于动画 |
| `@starting-style`                    | 117      | 暂未使用，过渡动画   |
| View Transitions API                 | 111      | 暂未使用             |
| Popover API                          | 114      | 暂未使用             |
| CSS nesting（严格 `&` 语法）         | 120      | 暂未使用，精简 CSS   |
| `Array.fromAsync`                    | 121      | 暂未使用             |
| `Promise.withResolvers`              | 119      | 暂未使用             |

### 不可用特性（Chrome > 124）

| 特性                          | 需要版本 | 说明                       |
| ----------------------------- | -------- | -------------------------- |
| CSS anchor positioning        | 125      | 锚点定位不可用             |
| CSS `field-sizing: content`   | 127      | 自适应表单不可用           |
| CSS `interpolate-size`        | 127      | 动画尺寸插值不可用         |
| CSS nesting（松弛语法）       | 128      | 仅能用 `&` 前缀嵌套        |
| `URL.parse()`                 | 126      | 仍需用 `try { new URL() }` |
| `@view-transition` navigation | 126      | MPA 视图过渡不可用         |

## 技术栈

使用并保持：

1. React 19。
2. React Compiler。
3. Vite 8。
4. TypeScript。
5. pnpm。
6. Canvas 2D。
7. `@chenglou/pretext` 仅用于 Canvas 小型 HUD 文本布局。

不要引入：

1. 重型动画库。
2. UI 框架。
3. 远程字体或运行时外链资源。
4. 背景视频逐帧 Canvas 重绘方案。
5. 全屏高成本动态 blur。

## 设计坐标

所有布局优先使用逻辑坐标：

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

关键规则：

1. 目标素材尺寸为 `3840 × 2400`。
2. 运行逻辑尺寸为 `1920 × 1200`。
3. 16:10 是完整画面。
4. 16:9 是裁切兼容，safe area 为 `1920 × 1080`。
5. 16:9 下核心时钟、指针、左侧日期、右侧数字时间和主要 HUD 必须保留。

## 推荐目录结构

按阶段逐步整理为：

```txt
src/
  app/
    App.tsx
    App.css
  assets/
    bg/
    hands/
    hud/
  components/
    BackgroundLayer/
    CanvasEffects/
    Clock/
    HudText/
    SafeFrame/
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
  styles/
    globals.css
    variables.css
  main.tsx
```

Wallpaper Engine 发布文件：

```txt
public/
  wallpaper/
    project.json
    preview.jpg
```

## 层级职责

视觉层级必须清晰：

```txt
Layer 0: BackgroundLayer
- 原生 video / picture / img
- 不进入 Canvas

Layer 1: CanvasEffects
- 扫描线
- 圆弧轨迹
- 粒子 / 噪声
- glow
- 小型 HUD 文本
- DEPTH 条形图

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

不要把所有逻辑塞进 `App.tsx`。时间源放在 hook 中，Canvas 动画不要每帧触发 React state。

## 背景层规则

背景资源优先级：

```txt
esperanta-3840x2400.webm → esperanta-3840x2400.mp4 → esperanta-3840x2400.jpg
```

背景行为：

1. `autoplay`。
2. `muted`。
3. `loop`。
4. `playsInline`。
5. `object-fit: cover`。
6. `object-position: center center`。
7. 不拉伸。
8. 视频失败时显示 jpg fallback。
9. 不把背景绘制进 Canvas。

## 时钟规则

实现 `src/lib/clockMath.ts`：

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

必须处理：

1. 秒针每秒跳 6 度。
2. 分针和时针按真实时间轻微变化。
3. 首次渲染直接落在当前角度，不从 0 度大幅旋转。
4. `354° → 0°` 必须顺时针走 `+6°`，不能反向走 `-354°`。
5. `23:59:59 → 00:00:00` 不抽搐。

推荐 overshoot 参数：

```txt
second: duration 420ms, overshoot 2.2deg
minute: duration 520ms, overshoot 0.45deg
hour:   duration 620ms, overshoot 0.12deg
```

## Canvas 规则

Canvas 只负责背景之外的动态 HUD 特效：

1. 扫描线。
2. 圆弧轨迹。
3. 中心 glow。
4. 小方块闪烁。
5. DEPTH 条形图。
6. 粒子漂移。
7. 噪声颗粒。
8. 小型 HUD 文本。
9. 象限文字。

Canvas 禁止：

1. 绘制背景视频。
2. 绘制大号日期和大号时间。
3. 每帧 text layout。
4. 全屏高斯模糊。
5. 高频 React state 更新。

性能要求：

1. 使用 `requestAnimationFrame`。
2. 组件卸载时取消 RAF。
3. `document.hidden` 时暂停或降级。
4. resize 时更新 canvas 尺寸。
5. 不允许多个 RAF loop 叠加。
6. 4K 下限制 DPR，默认 medium 档可用 `1.25`。
7. 大范围 glow 使用低分辨率 offscreen canvas 后放大叠回。

## Pretext 规则

`@chenglou/pretext` 只用于小型 Canvas HUD 文本，例如：

```txt
QUADRANT[I]
QUADRANT[II]
QUADRANT[III]
QUADRANT[V]
Kal'tsit
Arknights
DEPTH +2
CRITICAL PHASE TRANSITION
Canvas HUD 微标签
```

不要把这些大字强制迁移到 Canvas：

```txt
MAY
日期数字
右侧 HH:mm
左下 / 右下角落大号标识
```

Pretext 必须封装在 `src/lib/text/` 中，不要让业务组件到处直接调用。

缓存规则：

1. 缓存稳定文本 layout。
2. cache key 至少包含 text、font、width、lineHeight、tracking / letterSpacing、align。
3. 禁止每帧 `prepare`。
4. 禁止每帧 `layout`。
5. 只在 resize、文本变化、字体变化、属性变化或语言切换时重新 layout。

## Wallpaper Engine 规则

第一版可只预留属性 hook，但必须有稳定默认值：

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
```

最终必须满足：

1. 构建产物可离线运行。
2. 无外部网络请求。
3. Wallpaper Engine 可导入。
4. 视频自动播放、循环、静音。
5. 预览图存在。

## 实施顺序

按 `PLAN.md` 的阶段推进。不要跳到后期大特效后再补基础结构。

推荐顺序：

1. Phase 1：项目检查、依赖、目录结构、设计常量、全局样式、最小 App。
2. Phase 2：背景层、`useViewport`、`SafeFrame`、16:10 cover 与 16:9 safe area。
3. Phase 3：时钟数学、tick 源、日期与时间格式化。
4. Phase 4：PNG 指针、中心环、overshoot 动画、360 度跨越处理。
5. Phase 5：DOM HUD 大字。
6. Phase 6：Pretext 小型 HUD 文本系统。
7. Phase 7：Canvas HUD 特效、DPR cap、低分辨率 glow buffer、页面隐藏处理。
8. Phase 8：Wallpaper Engine 文件、README。
9. Phase 9：分辨率、时间边界、隐藏恢复、长时间运行 QA。

每完成一个阶段运行：

```bash
pnpm build
```

最终运行：

```bash
pnpm lint
pnpm build
```

如果 lint 暴露模板既有问题，只修复与当前任务相关且低风险的问题。

## 代码风格

1. 保持组件纯净。
2. 优先使用本项目已有模式。
3. 避免不必要抽象。
4. 用 TypeScript 明确跨模块契约。
5. DOM HUD 与 Canvas 特效职责分离。
6. CSS 使用稳定尺寸与响应式约束，避免元素重排和文本溢出。
7. 字体使用本地或系统 fallback，不依赖远程字体。
8. 不使用外链运行时资源。
9. 不为了视觉效果牺牲长时间运行稳定性。

## 验收重点

必须持续检查：

1. `pnpm build` 通过。
2. 4K 16:10 目标明确。
3. `1920 × 1200` 逻辑坐标统一。
4. 背景原生 video / image，不经 Canvas。
5. 指针 PNG 清晰。
6. 秒针每秒跳动一次。
7. overshoot 有机械感但不过度。
8. 跨 360 度不反转。
9. DOM 大字清晰。
10. Canvas 特效不遮挡时钟可读性。
11. Pretext 文本有缓存。
12. Canvas DPR 有上限。
13. 页面隐藏时 RAF 不满速运行。
14. 16:9 下核心内容留在 safe area。
15. Wallpaper Engine 可离线加载。
