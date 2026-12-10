import { create } from 'zustand'
import { HttpDialogueSource } from './httpDialogueSource'
import { getLanguage, getT } from '../i18n'
import { npcById } from '../game/npc/registry'
import { DialogueError, type ChatMessage, type DialogueSource, type NpcSummary, type VoiceReply } from './types'

type Status = 'closed' | 'connecting' | 'open' | 'error'

/** The player's own line stays on screen at least this long before the NPC answers. */
const MIN_PLAYER_LINE_MS = 900
const PLAYER_LINE_MS_PER_CHAR = 25
const MAX_PLAYER_LINE_MS = 2200
export const MAX_MESSAGE_LENGTH = 500

interface DialogueState {
  status: Status
  npcId: string | null
  /** Shown until the backend answers (from the NPC registry). */
  fallbackName: string
  npc: NpcSummary | null
  conversationId: string | null
  messages: ChatMessage[]
  /** The NPC is "thinking" about a reply. */
  awaitingReply: boolean
  /** Why the last request failed, in words for the player. */
  error: string | null
  /** A line that could not be delivered, handed back to the text field. */
  undelivered: string | null
  /** True while the typewriter is still revealing the NPC's latest line. */
  typing: boolean
  open: (npcId: string, displayName: string) => Promise<void>
  /** With `voice`, the reply is also spoken as it streams in (voice chat). */
  send: (text: string, voice?: VoiceReply) => Promise<void>
  close: () => void
  setTyping: (typing: boolean) => void
  takeUndelivered: () => string | null
}

/** Player-facing wording for each failure; details go to the console for developers. */
function describeError(err: unknown, npcName: string): string {
  const code = err instanceof DialogueError ? err.code : 'unknown'
  if (import.meta.env.DEV) console.warn(`[dialogue] ${code}:`, err instanceof Error ? err.message : err)
  const errors = getT().dialogue.errors
  const key = code === 'ai_timeout' ? 'timeout' : code in errors ? (code as keyof typeof errors) : 'unknown'
  return errors[key](npcName)
}

const shortName = (npcId: string | null, name: string) => (npcId && npcById(npcId)?.shortName) || (name.split(' ').at(-1) ?? name)

let source: DialogueSource = new HttpDialogueSource()

/** Swap where conversations go (e.g. a mock in tests) without touching the UI. */
export function setDialogueSource(next: DialogueSource) {
  source = next
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
let localId = -1

export const useDialogueStore = create<DialogueState>((set, get) => ({
  status: 'closed',
  npcId: null,
  fallbackName: '',
  npc: null,
  conversationId: null,
  messages: [],
  awaitingReply: false,
  error: null,
  undelivered: null,
  typing: false,

  async open(npcId, displayName) {
    set({ status: 'connecting', npcId, fallbackName: displayName, npc: null, conversationId: null, messages: [], awaitingReply: false, error: null, undelivered: null, typing: false })
    try {
      const conversation = await source.start(npcId, getLanguage())
      if (get().npcId !== npcId || get().status !== 'connecting') return // closed meanwhile
      set({ status: 'open', npc: conversation.npc, conversationId: conversation.id, messages: conversation.messages })
    } catch (err) {
      if (get().npcId !== npcId) return
      set({ status: 'error', error: describeError(err, shortName(npcId, displayName)) })
    }
  },

  async send(raw, voice) {
    const text = raw.trim().slice(0, MAX_MESSAGE_LENGTH)
    const { status, conversationId, awaitingReply } = get()
    if (!text || status !== 'open' || !conversationId || awaitingReply) return
    // Show the player's line right away; the server's copy replaces it.
    const pending: ChatMessage = { id: localId--, speaker: 'player', text, created_at: new Date().toISOString() }
    set((s) => ({ messages: [...s.messages, pending], awaitingReply: true, error: null, undelivered: null }))
    const beat = sleep(Math.min(MAX_PLAYER_LINE_MS, MIN_PLAYER_LINE_MS + text.length * PLAYER_LINE_MS_PER_CHAR))
    try {
      const exchange = await source.send(conversationId, text, voice)
      await beat
      if (get().conversationId !== conversationId) return // left meanwhile
      set((s) => ({
        messages: [...s.messages.filter((m) => m.id !== pending.id), exchange.player, exchange.reply],
        awaitingReply: false,
      }))
    } catch (err) {
      if (get().conversationId !== conversationId) return
      // Nothing was stored server-side: drop the line and give it back to the player to resend.
      set((s) => ({
        messages: s.messages.filter((m) => m.id !== pending.id),
        awaitingReply: false,
        error: describeError(err, shortName(s.npcId, s.npc?.name ?? s.fallbackName)),
        undelivered: text,
      }))
    }
  },

  close() {
    set({ status: 'closed', npcId: null, npc: null, conversationId: null, messages: [], awaitingReply: false, error: null, undelivered: null, typing: false })
  },

  setTyping(typing) {
    set({ typing })
  },

  takeUndelivered() {
    const text = get().undelivered
    if (text !== null) set({ undelivered: null })
    return text
  },
}))

export function lastMessage(state: Pick<DialogueState, 'messages'>): ChatMessage | null {
  return state.messages[state.messages.length - 1] ?? null
}
