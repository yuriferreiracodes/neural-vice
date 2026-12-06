import type { Language } from '../i18n'
import { DialogueError, type Conversation, type DialogueSource, type Exchange } from './types'

/** A little over the backend's own OpenAI timeout, so the server reports first. */
const REQUEST_TIMEOUT_MS = 45_000

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === 'TimeoutError'
    throw new DialogueError(timedOut ? 'timeout' : 'network', timedOut ? 'The request timed out' : 'The server could not be reached')
  }
  if (!res.ok) {
    // The API answers errors as { detail: { code, message } } (or FastAPI's own { detail: ... }).
    const body = await res.json().catch(() => null)
    const detail = body?.detail
    const code = typeof detail?.code === 'string' ? detail.code : `http_${res.status}`
    const message = typeof detail?.message === 'string' ? detail.message : `Request failed (${res.status})`
    throw new DialogueError(code, message)
  }
  return (await res.json()) as T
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

  send(conversationId: string, text: string) {
    return request<Exchange>(`${this.baseUrl}/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    })
  }
}
