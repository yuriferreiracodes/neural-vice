/**
 * Interface text in the player's language. The player picks it in the game
 * (title / pause screen, remembered by the browser); until then the default is
 * GAME_LANGUAGE (en | pt-BR), which docker-compose passes to Vite as
 * VITE_GAME_LANGUAGE. The NPCs follow it: the chosen language is sent to the
 * backend when a conversation starts.
 *
 * In components use `useT()` (re-renders on a language change); elsewhere
 * `getT()` / `getLanguage()`.
 *
 * Adding a language: add it to LANGUAGES (with its own name), write its
 * dictionary (TypeScript makes sure no string is missing), and add the backend
 * side in backend/app/i18n.py.
 */
import { useSettingsStore } from './state/settingsStore'

export const LANGUAGES = ['en', 'pt-BR'] as const
export type Language = (typeof LANGUAGES)[number]

/** Each language written in itself, for the language picker. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', 'pt-BR': 'Português' }

function pickLanguage(raw: string | undefined): Language {
  const value = (raw ?? '').trim().toLowerCase()
  if (value === 'pt-br' || value === 'pt' || value === 'pt_br') return 'pt-BR'
  return 'en'
}

/** The language used until the player picks one. */
export const DEFAULT_LANGUAGE: Language = pickLanguage(import.meta.env.VITE_GAME_LANGUAGE)

const en = {
  title: {
    loading: (pct: number) => `Loading ${pct}%`,
    enter: 'Click to enter',
    language: 'Language',
    voiceChat: 'Voice chat',
    on: 'On',
    off: 'Off',
    voiceUnsupported: 'Needs Chrome or Edge',
  },
  controls: {
    move: 'move',
    run: 'run',
    camera: 'camera',
    talk: 'talk',
    pause: 'pause',
  },
  pause: {
    title: 'Paused',
    resume: 'Click to resume',
  },
  hud: {
    mouseHint: 'Click to capture the mouse (or drag to look)',
  },
  cue: {
    talk: 'Talk',
  },
  dialogue: {
    connecting: 'Connecting',
    hint: (npc: string) => `Say something to ${npc}. Type and press Enter.`,
    placeholder: (npc: string) => `Talk to ${npc}...`,
    thinking: (npc: string) => `${npc} is thinking`,
    send: 'Send',
    leave: 'Leave',
    speak: 'Hold to talk',
    listening: 'Listening... release to send',
    voiceHint: (npc: string) => `Hold E and talk to ${npc}. Release to send.`,
    voicePlaceholder: 'Hold E to talk, or click here to type',
    voiceErrors: {
      blocked: 'Microphone blocked. Allow it in the browser and try again.',
      'no-speech': "I didn't hear anything. Try again.",
      'no-microphone': 'No microphone found.',
      unavailable: 'Voice recognition is not available right now. You can type.',
      npcVoice: 'Voice unavailable for this line (text only).',
    },
    errors: {
      ai_not_configured: (npc: string) => `${npc} is not answering. (No AI key: set OPENAI_API_KEY in .env and restart the backend.)`,
      ai_auth: (npc: string) => `${npc} is not answering. (OpenAI rejected the API key.)`,
      ai_config: (npc: string) => `${npc} is not answering. (OpenAI refused the request: check OPENAI_MODEL.)`,
      ai_rate_limited: (npc: string) => `${npc} needs a moment. Wait a little and try again.`,
      timeout: (npc: string) => `${npc} took too long to answer. Try again.`,
      network: () => `Can't reach the server. Is the backend running?`,
      unknown: (npc: string) => `${npc} didn't answer. Try again.`,
    },
  },
}

type Strings = typeof en

const ptBR: Strings = {
  title: {
    loading: (pct) => `Carregando ${pct}%`,
    enter: 'Clique para entrar',
    language: 'Idioma',
    voiceChat: 'Chat por voz',
    on: 'Ligado',
    off: 'Desligado',
    voiceUnsupported: 'Precisa do Chrome ou Edge',
  },
  controls: {
    move: 'andar',
    run: 'correr',
    camera: 'câmera',
    talk: 'conversar',
    pause: 'pausar',
  },
  pause: {
    title: 'Pausado',
    resume: 'Clique para continuar',
  },
  hud: {
    mouseHint: 'Clique para capturar o mouse (ou arraste para olhar)',
  },
  cue: {
    talk: 'Falar',
  },
  dialogue: {
    connecting: 'Conectando',
    hint: (npc) => `Diga algo para ${npc}. Digite e aperte Enter.`,
    placeholder: (npc) => `Fale com ${npc}...`,
    thinking: (npc) => `${npc} está pensando`,
    send: 'Enviar',
    leave: 'Sair',
    speak: 'Segure para falar',
    listening: 'Ouvindo... solte para enviar',
    voiceHint: (npc) => `Segure E e fale com ${npc}. Solte para enviar.`,
    voicePlaceholder: 'Segure E para falar, ou clique aqui para digitar',
    voiceErrors: {
      blocked: 'Microfone bloqueado. Permita no navegador e tente de novo.',
      'no-speech': 'Não ouvi nada. Tente de novo.',
      'no-microphone': 'Nenhum microfone encontrado.',
      unavailable: 'O reconhecimento de voz não está disponível agora. Você pode digitar.',
      npcVoice: 'Voz indisponível nesta fala (só texto).',
    },
    errors: {
      ai_not_configured: (npc) => `${npc} não está respondendo. (Falta a chave da IA: defina OPENAI_API_KEY no .env e reinicie o backend.)`,
      ai_auth: (npc) => `${npc} não está respondendo. (A OpenAI recusou a chave da API.)`,
      ai_config: (npc) => `${npc} não está respondendo. (A OpenAI recusou o pedido: confira OPENAI_MODEL.)`,
      ai_rate_limited: (npc) => `${npc} precisa de um momento. Espere um pouco e tente de novo.`,
      timeout: (npc) => `${npc} demorou demais para responder. Tente de novo.`,
      network: () => `Não foi possível falar com o servidor. O backend está rodando?`,
      unknown: (npc) => `${npc} não respondeu. Tente de novo.`,
    },
  },
}

const DICTIONARIES: Record<Language, Strings> = { en, 'pt-BR': ptBR }

/** The language in use now (outside React; components should use useLanguage). */
export const getLanguage = (): Language => useSettingsStore.getState().language ?? DEFAULT_LANGUAGE

/** The interface strings in use now (outside React; components should use useT). */
export const getT = (): Strings => DICTIONARIES[getLanguage()]

export function useLanguage(): Language {
  return useSettingsStore((s) => s.language) ?? DEFAULT_LANGUAGE
}

/** The interface strings; the component re-renders when the player changes language. */
export function useT(): Strings {
  return DICTIONARIES[useLanguage()]
}

// Keep <html lang> in step (accessibility, browser translation prompts, e2e checks).
const applyDocumentLanguage = () => {
  document.documentElement.lang = getLanguage()
}
applyDocumentLanguage()
useSettingsStore.subscribe(applyDocumentLanguage)
