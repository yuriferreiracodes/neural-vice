import type { ReactNode } from 'react'
import { useProgress } from '@react-three/drei'
import { startOrResume } from '../game/session'
import { LANGUAGES, LANGUAGE_NAMES, useLanguage, useT } from '../i18n'
import { useSettingsStore } from '../state/settingsStore'
import { speechRecognitionSupported } from '../voice/speechRecognition'

export function TitleScreen() {
  const t = useT()
  const { progress, active } = useProgress()
  const ready = !active && progress >= 100
  return (
    <div className="overlay title-screen" onClick={() => ready && void startOrResume()}>
      <div className="logo">
        <span className="logo-neural">NEURAL</span>
        <span className="logo-vice">Vice</span>
      </div>
      <div className="tagline">Port Neon &middot; 1986</div>
      {ready ? (
        <div className="press-start blink" data-testid="press-start">
          {t.title.enter}
        </div>
      ) : (
        <div className="loading">
          <div className="loading-bar">
            <div style={{ width: `${Math.round(progress)}%` }} />
          </div>
          {t.title.loading(Math.round(progress))}
        </div>
      )}
      <ControlsList />
      <LanguagePicker />
      <div className="title-toggles" onClick={(e) => e.stopPropagation()}>
        <VoiceChatToggle />
        <DebugToggle />
      </div>
    </div>
  )
}

/** Language of the menus and the NPCs; applies at once, a conversation keeps the one it started with. */
export function LanguagePicker() {
  const t = useT()
  const language = useLanguage()
  const setLanguage = useSettingsStore((s) => s.setLanguage)
  return (
    <div className="language-picker" role="radiogroup" aria-label={t.title.language} onClick={(e) => e.stopPropagation()}>
      {LANGUAGES.map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={language === code}
          className="language-option"
          data-testid={`language-${code}`}
          lang={code}
          onClick={() => setLanguage(code)}
        >
          {LANGUAGE_NAMES[code]}
        </button>
      ))}
    </div>
  )
}

/** A labelled on/off switch. */
function Switch({ icon, label, on, onChange, disabled, testId }: {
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

/** Voice chat on/off; the choice is remembered by the browser. */
function VoiceChatToggle() {
  const t = useT()
  const supported = speechRecognitionSupported()
  const on = useSettingsStore((s) => s.voiceChat) && supported
  const setVoiceChat = useSettingsStore((s) => s.setVoiceChat)
  return (
    <div className="toggle-row">
      <Switch icon={<MicIcon />} label={t.title.voiceChat} on={on} onChange={setVoiceChat} disabled={!supported} testId="voice-toggle" />
      {!supported && <div className="toggle-note">{t.title.voiceUnsupported}</div>}
    </div>
  )
}

/** Performance overlay (FPS, draw calls...) on/off; also remembered. */
function DebugToggle() {
  const t = useT()
  const on = useSettingsStore((s) => s.debug)
  const setDebug = useSettingsStore((s) => s.setDebug)
  return <Switch icon={<PulseIcon />} label={t.title.debug} on={on} onChange={setDebug} testId="debug-toggle" />
}

function PulseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12h4l2.5-7 5 14 2.5-7h5" />
    </svg>
  )
}

export function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  )
}

export function ControlsList() {
  const t = useT()
  return (
    <ul className="controls-list">
      <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {t.controls.move}</li>
      <li><kbd>Shift</kbd> {t.controls.run}</li>
      <li><kbd>Mouse</kbd> {t.controls.camera}</li>
      <li><kbd>E</kbd> {t.controls.talk}</li>
      <li><kbd>Esc</kbd> {t.controls.pause}</li>
    </ul>
  )
}
