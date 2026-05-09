import { useState, type CSSProperties } from "react";
import "./BackgroundLayer.css";

export type BackgroundSources = {
  webm?: string;
  mp4?: string;
  image?: string;
  jpg?: string;
};

type BackgroundLayerProps = {
  sources?: BackgroundSources;
  orientation?: "natural" | "landscape";
  brightness?: number;
  contrast?: number;
  saturation?: number;
};

const EMPTY_SOURCES: BackgroundSources = {};

export function BackgroundLayer({
  sources = EMPTY_SOURCES,
  orientation = "natural",
  brightness = 0.72,
  contrast = 1.08,
  saturation = 1.05,
}: BackgroundLayerProps) {
  const videoKey = `${sources.webm ?? ""}|${sources.mp4 ?? ""}`;
  const imageSource = sources.image ?? sources.jpg ?? "";
  const imageKey = imageSource;
  const hasVideo = videoKey !== "|";
  const hasImage = imageKey.length > 0;
  const [failedVideoKey, setFailedVideoKey] = useState("");
  const [failedImageKey, setFailedImageKey] = useState("");
  const videoFailed = failedVideoKey === videoKey;
  const imageFailed = failedImageKey === imageKey;

  const showVideo = hasVideo && !videoFailed;
  const showImage = (!showVideo || videoFailed) && hasImage && !imageFailed;
  const showPlaceholder = !showVideo && !showImage;
  const style = {
    "--bg-brightness": brightness,
    "--bg-contrast": contrast,
    "--bg-saturation": saturation,
  } as CSSProperties;
  const mediaClassName =
    orientation === "landscape"
      ? "backgroundLayer__media backgroundLayer__media--landscape"
      : "backgroundLayer__media";

  return (
    <div className="backgroundLayer" style={style} aria-hidden="true">
      {showVideo ? (
        <video
          className={mediaClassName}
          autoPlay
          muted
          loop
          playsInline
          poster={imageSource}
          onError={() => setFailedVideoKey(videoKey)}
        >
          {sources.webm ? <source src={sources.webm} type="video/webm" /> : null}
          {sources.mp4 ? <source src={sources.mp4} type="video/mp4" /> : null}
        </video>
      ) : null}

      {showImage ? (
        <img
          className={mediaClassName}
          src={imageSource}
          alt=""
          decoding="async"
          onError={() => setFailedImageKey(imageKey)}
        />
      ) : null}

      {showPlaceholder ? <div className="backgroundLayer__placeholder" /> : null}
    </div>
  );
}
