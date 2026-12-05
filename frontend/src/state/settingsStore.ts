import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Player preferences, kept in the browser between sessions. */
interface SettingsState {
  /** Talk to NPCs with the microphone and hear them answer. */
  voiceChat: boolean
  setVoiceChat: (on: boolean) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      voiceChat: false,
      setVoiceChat: (voiceChat) => set({ voiceChat }),
    }),
    { name: 'neural-vice-settings' },
  ),
)
