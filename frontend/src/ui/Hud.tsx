import { useEffect, useState } from 'react'
import { useGameStore } from '../state/gameStore'
import { useT } from '../i18n'

function useGameClock(startMinutes = 23 * 60 + 41, realSecondsPerMinute = 2) {
  const [minutes, setMinutes] = useState(startMinutes)
  useEffect(() => {
    const id = window.setInterval(() => setMinutes((m) => (m + 1) % (24 * 60)), realSecondsPerMinute * 1000)
    return () => window.clearInterval(id)
  }, [realSecondsPerMinute])
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function Hud() {
  const t = useT()
  const phase = useGameStore((s) => s.phase)
  const locked = useGameStore((s) => s.pointerLocked)
  const clock = useGameClock()
  const [showLocation, setShowLocation] = useState(true)

  useEffect(() => {
    const id = window.setTimeout(() => setShowLocation(false), 5000)
    return () => window.clearTimeout(id)
  }, [])

  return (
    <div className="hud">
      <div className="hud-clock">{clock}</div>
      {showLocation && (
        <div className="hud-location">
          <div className="hud-location-name">The Neural Vice</div>
          <div className="hud-location-district">Ocean Strip, Port Neon</div>
        </div>
      )}
      {phase === 'playing' && !locked && <div className="mouse-hint">{t.hud.mouseHint}</div>}
    </div>
  )
}
