import { startOrResume } from '../game/session'
import { ControlsList } from './TitleScreen'
import { t } from '../i18n'

export function PauseOverlay() {
  return (
    <div className="overlay pause" onClick={() => void startOrResume()}>
      <h2>{t.pause.title}</h2>
      <div className="press-start blink">{t.pause.resume}</div>
      <ControlsList />
    </div>
  )
}
