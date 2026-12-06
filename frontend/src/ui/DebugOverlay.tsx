import { useEffect, useRef, useState, type ReactNode } from 'react'
import { level, readPerf, type PerfSnapshot } from '../game/perf'
import { useSettingsStore } from '../state/settingsStore'

/** How often the numbers refresh: fast enough to follow, slow enough to read. */
const REFRESH_MS = 250
const GRAPH = { width: 240, height: 30, barWidth: 2, maxMs: 50, budgetMs: 1000 / 60 }

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
const orDash = (n: number, text: string) => (n ? text : '–')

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
    ctx.fillStyle = color[level(ms)]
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

  return (
    <div className="debug-panel" data-testid="debug-panel">
      <Row label="FPS">
        <b className={`lv-${level(p.ms)}`} data-testid="debug-fps">
          {orDash(p.fps, String(p.fps))}
        </b>{' '}
        {orDash(p.ms, `${p.ms.toFixed(1)} ms`)} · low {orDash(p.low, String(p.low))}
      </Row>
      <canvas ref={graph} className="debug-graph" width={GRAPH.width} height={GRAPH.height} />
      <Row label="CPU">{orDash(p.cpu, `${p.cpu.toFixed(1)} ms`)}</Row>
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
