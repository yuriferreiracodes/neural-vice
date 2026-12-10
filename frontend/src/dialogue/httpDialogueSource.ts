import type { Language } from '../i18n'
import { DialogueError, type ChatMessage, type Conversation, type DialogueSource, type Exchange, type VoiceReply } from './types'

/** A little over the backend's own OpenAI timeout, so the server reports first. */
const REQUEST_TIMEOUT_MS = 45_000

function failedToReach(err: unknown): DialogueError {
  const timedOut = err instanceof DOMException && err.name === 'TimeoutError'
  return new DialogueError(timedOut ? 'timeout' : 'network', timedOut ? 'The request timed out' : 'The server could not be reached')
}

/** The API answers errors as { detail: { code, message } } (or FastAPI's own { detail: ... }). */
async function failedResponse(res: Response): Promise<DialogueError> {
  const body = await res.json().catch(() => null)
  const detail = body?.detail
  const code = typeof detail?.code === 'string' ? detail.code : `http_${res.status}`
  const message = typeof detail?.message === 'string' ? detail.message : `Request failed (${res.status})`
  return new DialogueError(code, message)
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    throw failedToReach(err)
  }
  if (!res.ok) throw await failedResponse(res)
  return (await res.json()) as T
}

/** One event of the live reply stream (backend/app/live_reply.py). */
export type LiveEvent =
  | { type: 'exchange'; player: ChatMessage; reply: ChatMessage }
  | { type: 'audio'; data: string }
  | { type: 'voice_error' | 'error'; code: string; message: string }

/** Splits a stream of text into lines and parses each one as JSON (NDJSON). */
export async function* ndjsonEvents<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    const lines = buffer.split('\n')
    buffer = done ? '' : (lines.pop() ?? '')
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as T
    if (done) return
  }
}

export function base64ToBytes(data: string): Uint8Array {
  const raw = atob(data)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/** Talks to the backend (proxied by Vite / nginx under /api). */
export class HttpDialogueSource implements DialogueSource {
  constructor(private readonly baseUrl = '/api') {}

  start(npcId: string, language: Language) {
    return request<Conversation>(`${this.baseUrl}/npcs/${encodeURIComponent(npcId)}/conversations`, {
      method: 'POST',
      body: JSON.stringify({ language }),
    })
  }

  /** Streams the turn: resolves when the reply text is stored; voice audio keeps flowing to `voice` after that. */
  async send(conversationId: string, text: string, voice?: VoiceReply): Promise<Exchange> {
    // The timeout covers the reply text only: a long line may keep speaking after it.
    const abort = new AbortController()
    const timer = window.setTimeout(() => abort.abort(new DOMException('The request timed out', 'TimeoutError')), REQUEST_TIMEOUT_MS)
    let res: Response
    try {
      res = await fetch(`${this.baseUrl}/conversations/${encodeURIComponent(conversationId)}/messages/live`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, voice: Boolean(voice) }),
        signal: abort.signal,
      })
    } catch (err) {
      window.clearTimeout(timer)
      throw failedToReach(err)
    }
    if (!res.ok || !res.body) {
      window.clearTimeout(timer)
      throw await failedResponse(res)
    }

    const events = ndjsonEvents<LiveEvent>(res.body)
    return new Promise<Exchange>((resolve, reject) => {
      let answered = false
      const consume = async () => {
        try {
          for await (const event of events) {
            if (event.type === 'audio') voice?.onAudio(base64ToBytes(event.data))
            else if (event.type === 'voice_error') voice?.onError(event.code)
            else if (event.type === 'error') throw new DialogueError(event.code, event.message)
            else if (event.type === 'exchange' && !answered) {
              answered = true
              window.clearTimeout(timer)
              resolve({ player: event.player, reply: event.reply })
            }
          }
          if (!answered) throw new DialogueError('network', 'The reply stream ended early')
        } catch (err) {
          if (answered) {
            // Text already delivered: only the rest of the voice is lost.
            voice?.onError(err instanceof DialogueError ? err.code : 'network')
            return
          }
          reject(err instanceof DialogueError ? err : failedToReach(err))
        } finally {
          window.clearTimeout(timer)
        }
      }
      void consume()
    })
  }
}
