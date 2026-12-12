import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { useSettingsStore } from '../state/settingsStore'
import { Switch } from './Switch'

/**
 * "Settings" button and the menu it opens (graphics debug, coordinates).
 * Clicks stay inside, so they never start or resume the game behind it.
 */
export function SettingsButton() {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="toggle"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="settings-button"
        onClick={() => setOpen(true)}
      >
        <span className="toggle-icon" aria-hidden="true">
          <GearIcon />
        </span>
        <span>{t.settings.title}</span>
      </button>
      {open && <SettingsMenu onClose={() => setOpen(false)} />}
    </div>
  )
}

function SettingsMenu({ onClose }: { onClose: () => void }) {
  const t = useT()
  const debug = useSettingsStore((s) => s.debug)
  const setDebug = useSettingsStore((s) => s.setDebug)
  const coords = useSettingsStore((s) => s.coords)
  const setCoords = useSettingsStore((s) => s.setCoords)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div
        className="settings-menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        data-testid="settings-menu"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="settings-title">{t.settings.title}</h2>
        <Switch icon={<PulseIcon />} label={t.settings.graphicsDebug} on={debug} onChange={setDebug} testId="debug-toggle" />
        <Switch icon={<CrosshairIcon />} label={t.settings.coordinates} on={coords} onChange={setCoords} testId="coords-toggle" />
        <button type="button" className="settings-close" data-testid="settings-close" onClick={onClose}>
          {t.settings.close}
        </button>
      </div>
    </div>
  )
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </svg>
  )
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12h4l2.5-7 5 14 2.5-7h5" />
    </svg>
  )
}

function CrosshairIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" />
    </svg>
  )
}
