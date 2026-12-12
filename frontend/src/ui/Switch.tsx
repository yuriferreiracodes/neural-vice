import type { ReactNode } from 'react'
import { useT } from '../i18n'

/** A labelled on/off switch. */
export function Switch({ icon, label, on, onChange, disabled, testId }: {
  icon: ReactNode
  label: string
  on: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
  testId: string
}) {
  const t = useT()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      className={`toggle ${on ? 'is-on' : ''}`}
      data-testid={testId}
      onClick={() => onChange(!on)}
    >
      <span className="toggle-icon" aria-hidden="true">
        {icon}
      </span>
      <span>{label}</span>
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
      <span className="toggle-state">{on ? t.title.on : t.title.off}</span>
    </button>
  )
}
