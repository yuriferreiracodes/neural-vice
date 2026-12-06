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
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      voiceChat: false,
      setVoiceChat: (voiceChat) => set({ voiceChat }),
      language: null,
      setLanguage: (language) => set({ language }),
    }),
    { name: 'neural-vice-settings' },
  ),
)
