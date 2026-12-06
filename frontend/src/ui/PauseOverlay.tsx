import { startOrResume } from '../game/session'
import { ControlsList, LanguagePicker } from './TitleScreen'
import { useT } from '../i18n'

export function PauseOverlay() {
  const t = useT()
  return (
    <div className="overlay pause" onClick={() => void startOrResume()}>
      <h2>{t.pause.title}</h2>
      <div className="press-start blink">{t.pause.resume}</div>
      <ControlsList />
      <LanguagePicker />
    </div>
  )
}
