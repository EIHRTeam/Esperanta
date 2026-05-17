import { BackgroundLayer } from "../components/BackgroundLayer/BackgroundLayer";
import { Clock } from "../components/Clock/Clock";
import { HudText } from "../components/HudText/HudText";
import { SafeFrame } from "../components/SafeFrame/SafeFrame";
import landscapeBackground from "../assets/c93637aa88a7688fe6ca2d291891b40c.png";
// import blurOverlay from "../assets/blur-sRGB.png";
import { useClockTick } from "../hooks/useClockTick";
import { useViewport } from "../hooks/useViewport";
import "./App.css";

function shouldShowSafeFrameDebug() {
  if (!import.meta.env.DEV || typeof window === "undefined") {
    return false;
  }

  return new URLSearchParams(window.location.search).has("safe-frame");
}

function App() {
  const viewport = useViewport();
  const date = useClockTick();

  return (
    <main className="appShell">
      <BackgroundLayer sources={{ image: landscapeBackground }} orientation="landscape" />

      {/* <img className="blurOverlay" src={blurOverlay} alt="" aria-hidden="true" /> */}

      <SafeFrame viewport={viewport} debug={shouldShowSafeFrameDebug()}>
        <Clock date={date} backgroundSrc={landscapeBackground} />
        <HudText date={date} />
      </SafeFrame>
    </main>
  );
}

export default App;
