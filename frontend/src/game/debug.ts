/**
 * Development-only hooks on window.__nv, used by the e2e smoke test and handy
 * in the browser console. Not included in production builds.
 */
import { cameraRuntime, playerCommands, playerRuntime } from './runtime'
import { useGameStore } from '../state/gameStore'
import { useDialogueStore } from '../dialogue/dialogueStore'

export interface NeuralViceDebug {
  player(): { x: number; y: number; z: number; facing: number; speed: number; locomotion: string; grounded: boolean }
  camera(): { x: number; y: number; z: number; yaw: number; pitch: number; distance: number }
  state(): {
    phase: string
    nearbyNpcId: string | null
    dialogue: string
    npcId: string | null
    awaitingReply: boolean
    error: string | null
    messages: { speaker: string; text: string }[]
  }
  teleport(x: number, z: number, yaw?: number): void
  setCamera(yaw: number, pitch?: number): void
}

declare global {
  interface Window {
    __nv?: NeuralViceDebug
  }
}

export function installDebugHooks(getCameraPosition: () => { x: number; y: number; z: number }) {
  if (!import.meta.env.DEV) return
  window.__nv = {
    player: () => ({
      x: playerRuntime.position.x,
      y: playerRuntime.position.y,
      z: playerRuntime.position.z,
      facing: playerRuntime.facing,
      speed: playerRuntime.speed,
      locomotion: playerRuntime.locomotion,
      grounded: playerRuntime.grounded,
    }),
    camera: () => ({ ...getCameraPosition(), yaw: cameraRuntime.yaw, pitch: cameraRuntime.pitch, distance: cameraRuntime.distance }),
    state: () => {
      const g = useGameStore.getState()
      const d = useDialogueStore.getState()
      return {
        phase: g.phase,
        nearbyNpcId: g.nearbyNpcId,
        dialogue: d.status,
        npcId: d.npcId,
        awaitingReply: d.awaitingReply,
        error: d.error,
        messages: d.messages.map((m) => ({ speaker: m.speaker, text: m.text })),
      }
    },
    teleport: (x, z, yaw) => {
      playerCommands.teleport = { x, z, yaw }
    },
    setCamera: (yaw, pitch) => {
      cameraRuntime.yaw = yaw
      if (pitch !== undefined) cameraRuntime.pitch = pitch
      cameraRuntime.lastManualInput = performance.now()
    },
  }
}
