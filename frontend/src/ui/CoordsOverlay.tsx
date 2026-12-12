import { useEffect, useState } from 'react'
import { playerRuntime } from '../game/runtime'
import { useSettingsStore } from '../state/settingsStore'

/** Ten times a second: follows the player without a React render per frame. */
const REFRESH_MS = 100
/** Facing 0 looks at +Z (south, towards the entrance) and grows towards +X (east); see world/layout.ts. */
const COMPASS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW']

const read = () => {
  const deg = (((playerRuntime.facing * 180) / Math.PI) % 360 + 360) % 360
  return { x: playerRuntime.position.x, z: playerRuntime.position.z, deg, compass: COMPASS[Math.round(deg / 45) % 8] }
}

function Panel() {
  const [p, setP] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => setP(read()), REFRESH_MS)
    return () => window.clearInterval(id)
  }, [])
  return (
    <div className="debug-panel coords-panel" data-testid="coords-panel">
      <div className="debug-row">
        <kbd>X</kbd>
        <span className="debug-value" data-testid="coords-x">{p.x.toFixed(2)}</span>
      </div>
      <div className="debug-row">
        <kbd>Z</kbd>
        <span className="debug-value" data-testid="coords-z">{p.z.toFixed(2)}</span>
      </div>
      <div className="debug-row">
        <kbd>DIR</kbd>
        <span className="debug-value">
          {Math.round(p.deg) % 360}° {p.compass}
        </span>
      </div>
    </div>
  )
}

/** Player position in metres (the floor plan's units), top centre, while the setting is on. */
export function CoordsOverlay() {
  return useSettingsStore((s) => s.coords) ? <Panel /> : null
}
