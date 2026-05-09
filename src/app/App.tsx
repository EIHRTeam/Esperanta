import { BackgroundLayer } from '../components/BackgroundLayer/BackgroundLayer'
import { SafeFrame } from '../components/SafeFrame/SafeFrame'
import landscapeBackground from '../assets/c93637aa88a7688fe6ca2d291891b40c.png'
import { useViewport } from '../hooks/useViewport'
import { DESIGN, SAFE_AREA_16_9 } from '../lib/layout'
import './App.css'

function shouldShowSafeFrameDebug() {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return false
  }

  return new URLSearchParams(window.location.search).has('safe-frame')
}

function App() {
  const viewport = useViewport()

  return (
    <main className="appShell">
      <BackgroundLayer
        sources={{ image: landscapeBackground }}
        orientation="landscape"
      />

      <SafeFrame viewport={viewport} debug={shouldShowSafeFrameDebug()}>
        <section className="calibrationStage" aria-label="Esperanta phase two layout foundation">
          <div className="gridPlane" aria-hidden="true" />
          <div className="safeBand" aria-hidden="true" />
          <div className="scanFrame" aria-hidden="true" />

          <div className="brandBlock">
            <p className="systemLine">ARKNIGHTS // KAL'TSIT // R002</p>
            <h1>Esperanta</h1>
            <p className="statusLine">BACKGROUND LAYER READY</p>
          </div>

          <dl className="specList" aria-label="Design calibration">
            <div>
              <dt>TARGET</dt>
              <dd>
                {DESIGN.targetWidth}x{DESIGN.targetHeight}
              </dd>
            </div>
            <div>
              <dt>LOGIC</dt>
              <dd>
                {DESIGN.width}x{DESIGN.height}
              </dd>
            </div>
            <div>
              <dt>SAFE</dt>
              <dd>
                {SAFE_AREA_16_9.width}x{SAFE_AREA_16_9.height}
              </dd>
            </div>
            <div>
              <dt>VIEW</dt>
              <dd>
                {viewport.width}x{viewport.height}
              </dd>
            </div>
            <div>
              <dt>SCALE</dt>
              <dd>{viewport.stageScale.toFixed(3)}</dd>
            </div>
          </dl>
        </section>
      </SafeFrame>
    </main>
  )
}

export default App
