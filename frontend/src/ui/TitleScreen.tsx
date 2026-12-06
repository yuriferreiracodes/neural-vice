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
      <VoiceChatToggle />
    </div>
  )
}

/**
 * Language of the menus and of the NPCs, remembered by the browser. It applies at once
 * (no restart): a conversation takes the language it starts with.
 */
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
          className={`language-option ${language === code ? 'is-on' : ''}`}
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

/** On/off switch for voice chat; the choice is remembered by the browser. */
function VoiceChatToggle() {
  const t = useT()
  const supported = speechRecognitionSupported()
  const on = useSettingsStore((s) => s.voiceChat) && supported
  const setVoiceChat = useSettingsStore((s) => s.setVoiceChat)
  return (
    <div className="voice-toggle-row" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={!supported}
        className={`voice-toggle ${on ? 'is-on' : ''}`}
        data-testid="voice-toggle"
        onClick={() => setVoiceChat(!on)}
      >
        <span className="voice-toggle-icon" aria-hidden="true">
          <MicIcon />
        </span>
        <span className="voice-toggle-label">{t.title.voiceChat}</span>
        <span className="voice-toggle-track" aria-hidden="true">
          <span className="voice-toggle-thumb" />
        </span>
        <span className="voice-toggle-state">{on ? t.title.on : t.title.off}</span>
      </button>
      {!supported && <div className="voice-toggle-note">{t.title.voiceUnsupported}</div>}
    </div>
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
