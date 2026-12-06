import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FRAME_WINDOW, frameLevel, readPerf, type PerfSnapshot } from '../game/perf'
import { useSettingsStore } from '../state/settingsStore'

/** How often the numbers refresh: fast enough to follow, slow enough to read. */
const REFRESH_MS = 250
const BAR_WIDTH = 2
/** One bar per measured frame, so the graph is exactly as wide as the window. */
const GRAPH = { width: FRAME_WINDOW * BAR_WIDTH, height: 30, barWidth: BAR_WIDTH, maxMs: 50, budgetMs: 1000 / 60 }

/** 950 -> "950", 160 400 -> "160k", 1 520 000 -> "1.5M" (999 600 becomes "1.0M", never "1000k"). */
const compact = (n: number) => {
  const k = Math.round(n / 1e3)
  return k >= 1000 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${k}k` : String(n)
}
/** 59.7 -> "60", 2.46 -> "2.5", 0.4 -> "0.4": slow software rendering still reads as a number. */
const fpsText = (fps: number) => (fps >= 10 ? String(Math.round(fps)) : fps.toFixed(1))

/** Frame times as bars (taller = slower), coloured by level, with a line at the 60 FPS budget. */
function drawGraph(canvas: HTMLCanvasElement, frames: Float32Array) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const css = getComputedStyle(canvas)
  const color = { good: css.getPropertyValue('--cyan'), ok: css.getPropertyValue('--amber'), bad: css.getPropertyValue('--pink') }
  const { width, height, barWidth, maxMs, budgetMs } = GRAPH
  ctx.clearRect(0, 0, width, height)
  frames.forEach((ms, i) => {
    const h = Math.max(1, Math.min(1, ms / maxMs) * height)
    ctx.fillStyle = color[frameLevel(ms)]
    ctx.fillRect(i * barWidth, height - h, barWidth - 1, h)
  })
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.fillRect(0, Math.round(height * (1 - budgetMs / maxMs)), width, 1)
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="debug-row">
      <kbd>{label}</kbd>
      <span className="debug-value">{children}</span>
    </div>
  )
}

function Panel() {
  const [p, setP] = useState<PerfSnapshot>(readPerf)
  const graph = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const id = window.setInterval(() => setP(readPerf()), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (graph.current) drawGraph(graph.current, p.frames)
  }, [p])

  /** Shows a dash until the first frame is measured. */
  const measured = (text: string) => (p.frames.length ? text : '–')

  return (
    <div className="debug-panel" data-testid="debug-panel">
      <Row label="FPS">
        <b className={`lv-${frameLevel(p.ms)}`} data-testid="debug-fps">
          {measured(fpsText(p.fps))}
        </b>{' '}
        {measured(`${p.ms.toFixed(1)} ms`)} · low {measured(fpsText(p.low))}
      </Row>
      <canvas ref={graph} className="debug-graph" width={GRAPH.width} height={GRAPH.height} />
      <Row label="CPU">{measured(`${p.cpu.toFixed(1)} ms`)}</Row>
      <Row label="DRAW">
        {p.calls} calls · {compact(p.triangles)} tris
      </Row>
      <Row label="RES">
        {p.internalHeight}p → {p.width}×{p.height}
      </Row>
      <Row label="GPU">
        <span className={`debug-gpu ${p.software ? 'is-software' : ''}`}>{p.gpu || '–'}</span>
      </Row>
    </div>
  )
}

/** Performance numbers, top left, while debug mode is on (title screen switch). */
export function DebugOverlay() {
  return useSettingsStore((s) => s.debug) ? <Panel /> : null
}
