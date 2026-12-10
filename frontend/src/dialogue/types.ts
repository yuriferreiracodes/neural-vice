import type { Language } from '../i18n'

/** Shared with the backend (backend/app/schemas.py). */
export type Speaker = 'player' | 'npc'

export interface ChatMessage {
  id: number
  speaker: Speaker
  text: string
  created_at: string
}

export interface NpcSummary {
  id: string
  name: string
  role: string
}

export interface Conversation {
  id: string
  npc: NpcSummary
  /** Messages already in the conversation (e.g. the NPC's greeting). */
  messages: ChatMessage[]
}

export interface Exchange {
  player: ChatMessage
  reply: ChatMessage
}

/**
 * A failed request. `code` comes from the backend (e.g. ai_not_configured,
 * ai_rate_limited, ai_timeout) or is network / timeout when it was never reached.
 */
export class DialogueError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'DialogueError'
  }
}

/** Voice chat: the NPC's reply is also streamed as audio, starting before the text is complete. */
export interface VoiceReply {
  /** Each piece of the NPC's voice, in order: 16-bit little-endian mono PCM (see voice/npcVoice.ts). */
  onAudio: (pcm: Uint8Array) => void
  /** The voice failed; the reply still arrives as text. */
  onError: (code: string) => void
}

/**
 * Where the NPC's side of a conversation comes from. The HTTP source asks the
 * backend, which decides who answers (an AI model or scripted lines), so the UI
 * never needs to change.
 */
export interface DialogueSource {
  /** The language is fixed for the whole conversation: the NPC speaks it from the first line. */
  start(npcId: string, language: Language): Promise<Conversation>
  /** Resolves once the reply text is complete; with `voice`, its audio may keep coming after that. */
  send(conversationId: string, text: string, voice?: VoiceReply): Promise<Exchange>
}
