import { KeyboardControls } from '@react-three/drei'
import { Game } from './game/Game'
import { keyMap } from './game/input/controls'
import { useGameStore } from './state/gameStore'
import { useDialogueStore } from './dialogue/dialogueStore'
import { TitleScreen } from './ui/TitleScreen'
import { PauseOverlay } from './ui/PauseOverlay'
import { Hud } from './ui/Hud'
import { DialogueBox } from './ui/DialogueBox'
import { DebugOverlay } from './ui/DebugOverlay'
import { CoordsOverlay } from './ui/CoordsOverlay'
import { LOOK } from './game/config'

export default function App() {
  const phase = useGameStore((s) => s.phase)
  const dialogueOpen = useDialogueStore((s) => s.status !== 'closed')
  return (
    <KeyboardControls map={keyMap}>
      <div className="app">
        <Game />
        {phase !== 'title' && <Hud />}
        {phase === 'title' && <TitleScreen />}
        {phase === 'paused' && <PauseOverlay />}
        {phase === 'dialogue' && dialogueOpen && <DialogueBox />}
        <DebugOverlay />
        <CoordsOverlay />
        <div className="scanlines" style={{ opacity: LOOK.scanlines }} />
      </div>
    </KeyboardControls>
  )
}
