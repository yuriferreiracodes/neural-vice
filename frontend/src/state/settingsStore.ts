import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Language } from '../i18n'

/** Player preferences, kept in the browser between sessions. */
interface SettingsState {
  /** Talk to NPCs with the microphone and hear them answer. */
  voiceChat: boolean
  setVoiceChat: (on: boolean) => void
  /** The language the player picked; null follows the game's default (GAME_LANGUAGE). */
  language: Language | null
  setLanguage: (language: Language) => void
  /** Show the graphics debug overlay (FPS, draw calls...). */
  debug: boolean
  setDebug: (on: boolean) => void
  /** Show the player's coordinates, top centre (for placing things in the scene). */
  coords: boolean
  setCoords: (on: boolean) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      voiceChat: false,
      setVoiceChat: (voiceChat) => set({ voiceChat }),
      language: null,
      setLanguage: (language) => set({ language }),
      debug: false,
      setDebug: (debug) => set({ debug }),
      coords: false,
      setCoords: (coords) => set({ coords }),
    }),
    { name: 'neural-vice-settings' },
  ),
)
