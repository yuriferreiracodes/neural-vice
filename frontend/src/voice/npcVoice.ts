/**
 * The NPC's side of voice chat: plays the MP3 the backend synthesises for a
 * line (GET /api/messages/:id/speech). One line plays at a time.
 */

let current: HTMLAudioElement | null = null

export function stopNpcVoice() {
  if (!current) return
  current.pause()
  current.removeAttribute('src')
  current = null
}

/** Starts the line's audio; rejects if it cannot be fetched or played. */
export async function playNpcLine(messageId: number, baseUrl = '/api'): Promise<void> {
  stopNpcVoice()
  const audio = new Audio(`${baseUrl}/messages/${messageId}/speech`)
  current = audio
  await new Promise<void>((resolve, reject) => {
    audio.addEventListener('canplay', () => resolve(), { once: true })
    audio.addEventListener('error', () => reject(new Error('voice unavailable')), { once: true })
  })
  if (current !== audio) return // another line started meanwhile
  await audio.play()
}
