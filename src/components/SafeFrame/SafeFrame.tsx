import type { CSSProperties, ReactNode } from "react";
import { SAFE_AREA_16_9 } from "../../lib/layout";
import type { ViewportMetrics } from "../../hooks/useViewport";
import "./SafeFrame.css";

type SafeFrameProps = {
  viewport: ViewportMetrics;
  children: ReactNode;
  debug?: boolean;
};

export function SafeFrame({ viewport, children, debug = false }: SafeFrameProps) {
  const style = {
    "--stage-scale": viewport.stageScale,
    "--safe-crop-y": `${SAFE_AREA_16_9.cropY}px`,
    "--safe-height": `${SAFE_AREA_16_9.height}px`,
  } as CSSProperties;

  return (
    <div className="safeFrame" style={style}>
      <div className="safeFrame__content">{children}</div>

      {debug ? (
        <div className="safeFrame__debug" aria-hidden="true">
          <div className="safeFrame__fullBounds" />
          <div className="safeFrame__safeBounds" />
          <div className="safeFrame__centerMark" />
        </div>
      ) : null}
    </div>
  );
}
