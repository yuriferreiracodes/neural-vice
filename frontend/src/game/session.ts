/**
 * High-level game flow: start, pause/resume, open/close dialogue.
 * Keeps phase transitions and pointer-lock handling in one place.
 */
import { useGameStore } from '../state/gameStore'
import { useDialogueStore } from '../dialogue/dialogueStore'
import { pointerLock } from './input/pointerLock'
import { npcById } from './npc/registry'
import { playerRuntime } from './runtime'
import { Vector3 } from 'three'

export async function startOrResume() {
  useGameStore.getState().setPhase('playing')
  // If the browser refuses pointer lock (e.g. headless), drag-to-look still works.
  await pointerLock.request()
}

export function onPointerLockChange(locked: boolean) {
  const game = useGameStore.getState()
  game.setPointerLocked(locked)
  if (!locked && game.phase === 'playing') game.setPhase('paused')
}

let lastDialogueEnd = 0

export function talkTo(npcId: string) {
  const npc = npcById(npcId)
  if (!npc) return
  const game = useGameStore.getState()
  // Ignore the same key press that just closed a conversation.
  if (game.phase !== 'playing' || performance.now() - lastDialogueEnd < 250) return
  game.setPhase('dialogue')
  playerRuntime.lookAtTarget = new Vector3(npc.position[0], 0, npc.position[2])
  pointerLock.release()
  void useDialogueStore.getState().open(npc.id, npc.name)
}

/** Call from a key/click handler so pointer lock can be re-acquired. */
export function endDialogue() {
  useDialogueStore.getState().close()
}

// However a conversation ends (Esc, last line, error), return to free roam.
useDialogueStore.subscribe((state, prev) => {
  if (prev.status === 'closed' || state.status !== 'closed') return
  lastDialogueEnd = performance.now()
  playerRuntime.lookAtTarget = null
  if (useGameStore.getState().phase === 'dialogue') void startOrResume()
})
