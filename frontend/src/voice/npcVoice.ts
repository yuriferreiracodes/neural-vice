/**
 * The NPC's side of voice chat: plays the NPC's voice as it streams in, so a line
 * starts a fraction of a second after the first audio arrives. The backend sends
 * raw PCM (16-bit little-endian mono, NPC_SAMPLE_RATE Hz): replies inside the
 * reply stream (POST .../messages/live), other lines from GET /api/messages/:id/speech.
 * One line plays at a time.
 */

export const NPC_SAMPLE_RATE = 24_000
/** Scheduling margin for the first piece (and after a gap), so it never starts cut. */
const LEAD_S = 0.05

let context: AudioContext | null = null
let current: NpcLine | null = null

function audioContext(): AudioContext {
  context ??= new AudioContext()
  // Created or resumed after the player pressed a key or clicked: allowed to play.
  if (context.state === 'suspended') void context.resume()
  return context
}

/** Turns 16-bit little-endian PCM into samples; an odd trailing byte waits for the next piece. */
export function pcmToSamples(
  bytes: Uint8Array,
  carry: Uint8Array | null,
): { samples: Float32Array<ArrayBuffer>; carry: Uint8Array | null } {
  let data = bytes
  if (carry) {
    data = new Uint8Array(carry.length + bytes.length)
    data.set(carry)
    data.set(bytes, carry.length)
  }
  const count = data.length >> 1
  const view = new DataView(data.buffer, data.byteOffset, count * 2)
  const samples = new Float32Array(count)
  for (let i = 0; i < count; i++) samples[i] = view.getInt16(i * 2, true) / 32768
  return { samples, carry: data.length % 2 ? data.slice(-1) : null }
}

class NpcLine {
  private readonly sources = new Set<AudioBufferSourceNode>()
  private carry: Uint8Array | null = null
  private next = 0
  stopped = false

  constructor(private readonly ctx: AudioContext) {}

  /** Queues a piece right after the previous one (gapless while the stream keeps up). */
  push(bytes: Uint8Array) {
    if (this.stopped) return
    const { samples, carry } = pcmToSamples(bytes, this.carry)
    this.carry = carry
    if (!samples.length) return
    const buffer = this.ctx.createBuffer(1, samples.length, NPC_SAMPLE_RATE)
    buffer.copyToChannel(samples, 0)
    const source = this.ctx.createBufferSource()
    source.buffer = buffer
    source.connect(this.ctx.destination)
    this.next = Math.max(this.next, this.ctx.currentTime + LEAD_S)
    source.start(this.next)
    this.next += buffer.duration
    this.sources.add(source)
    source.onended = () => this.sources.delete(source)
  }

  stop() {
    this.stopped = true
    for (const source of this.sources) source.stop()
    this.sources.clear()
  }
}

export function stopNpcVoice() {
  current?.stop()
  current = null
}

/**
 * A new line, ready for its audio (stops the one playing). Returns where to send
 * each piece of PCM; pieces for a line that was stopped meanwhile are dropped.
 */
export function startNpcLine(): (pcm: Uint8Array) => void {
  stopNpcVoice()
  const line = new NpcLine(audioContext())
  current = line
  return (pcm) => line.push(pcm)
}

/** Streams and plays a stored NPC line; rejects if its voice cannot be fetched. */
export async function playNpcLine(messageId: number, baseUrl = '/api'): Promise<void> {
  const push = startNpcLine()
  const line = current
  const res = await fetch(`${baseUrl}/messages/${messageId}/speech`)
  if (!res.ok || !res.body) throw new Error(`voice unavailable (${res.status})`)
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    if (current !== line) return void reader.cancel() // another line started meanwhile
    push(value)
  }
}
