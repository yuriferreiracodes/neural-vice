/**
 * Neural Vice smoke test: drives the real game in headless Chromium and checks
 * movement, animation states, collisions, camera collision and the NPC chat.
 *
 *   docker compose --profile test run --rm e2e
 *
 * Screenshots land in e2e/screenshots/. Relies on the dev-only window.__nv hooks.
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const URL = process.env.GAME_URL ?? 'http://localhost:5173'
// Software WebGL renders on the CPU: keep the internal resolution low so timings stay stable.
const GAME = `${URL}/?res=480`
const OUT = path.resolve('screenshots')
fs.mkdirSync(OUT, { recursive: true })

const results = []
let failed = 0
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fmt = (p) => `x=${p.x.toFixed(2)} z=${p.z.toFixed(2)}`

const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

// 1) Real pointer lock: the view must not jump when the lock engages.
{
  const lockPage = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await lockPage.goto(GAME)
  await lockPage.getByTestId('press-start').waitFor({ timeout: 120_000 })
  await lockPage.mouse.click(640, 360)
  await sleep(1500)
  const r = await lockPage.evaluate(() => ({ locked: !!document.pointerLockElement, yaw: window.__nv.camera().yaw }))
  check('camera does not jump when pointer lock engages', Math.abs(r.yaw - 2 * Math.PI) < 0.01, `locked=${r.locked} yaw=${r.yaw.toFixed(3)}`)
  await lockPage.close()
}

// 2) Everything else runs with pointer lock denied, exercising the drag-to-look fallback
//    (headless Chromium reports meaningless movementX/Y while locked).
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new Error('pointer lock disabled by the smoke test'))
  }
  // Simulated microphone: the browser's speech recognition "hears" a fixed sentence
  // while push-to-talk is held, and finishes it when released (stop()).
  const result = (text, isFinal) => ({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] })
  window.SpeechRecognition = class {
    start() {
      this.timers = [
        setTimeout(() => this.onresult?.(result('This is', false)), 200),
        setTimeout(() => this.onresult?.(result('This is a voice test', false)), 400),
      ]
    }
    stop() {
      this.timers.forEach(clearTimeout)
      setTimeout(() => {
        this.onresult?.(result('This is a voice test', true))
        this.onend?.()
      }, 100)
    }
    abort() {}
  }
})
const errors = []
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`console: ${m.text()}`)
})

// The language the game asks the backend for when a conversation starts.
const conversationRequests = []
page.on('request', (r) => {
  if (r.method() === 'POST' && /\/conversations$/.test(r.url())) conversationRequests.push(r.postData())
})

const nv = (expr) => page.evaluate(`window.__nv.${expr}`)
const player = () => nv('player()')
const camera = () => nv('camera()')
const state = () => nv('state()')
const shot = (name) => page.screenshot({ path: path.join(OUT, `${name}.png`) })

async function hold(keys, ms) {
  for (const k of keys) await page.keyboard.down(k)
  await sleep(ms)
  for (const k of [...keys].reverse()) await page.keyboard.up(k)
}

async function teleport(x, z, yaw) {
  await page.evaluate(([x, z, yaw]) => window.__nv.teleport(x, z, yaw), [x, z, yaw])
  // Wait until the physics step has applied it (slow software WebGL can take a while).
  await page
    .waitForFunction(([x, z]) => Math.hypot(window.__nv.player().x - x, window.__nv.player().z - z) < 0.05, [x, z], { timeout: 5000 })
    .catch(() => {})
  await sleep(300)
}

try {
  await page.goto(GAME, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => !!window.__nv, null, { timeout: 60_000 })
  await page.getByTestId('press-start').waitFor({ timeout: 120_000 })
  await sleep(1500)
  const toggle = page.getByTestId('voice-toggle')
  await toggle.click()
  check(
    'voice chat toggle turns on and is remembered',
    (await toggle.getAttribute('aria-checked')) === 'true' &&
      (await page.evaluate(() => JSON.parse(localStorage.getItem('neural-vice-settings') ?? '{}').state?.voiceChat)) === true &&
      (await state()).phase === 'title',
  )
  // Settings menu: graphics debug (FPS, CPU, draw calls...) and the player's coordinates, each on and off again.
  {
    await page.getByTestId('settings-button').click()
    check('settings button opens the menu without starting the game', (await page.getByTestId('settings-menu').count()) === 1 && (await state()).phase === 'title')
    const debug = page.getByTestId('debug-toggle')
    await debug.click()
    // A timeout is one failed check, not an exception that would end the whole run.
    const liveFps = await page
      .waitForFunction(() => Number(document.querySelector('[data-testid="debug-fps"]')?.textContent) > 0, null, { timeout: 15_000 })
      .then(() => true, () => false)
    check('graphics debug shows the panel with a live FPS reading', liveFps && (await state()).phase === 'title')
    await debug.click()
    check('graphics debug switches off again', (await page.getByTestId('debug-panel').count()) === 0)
    const coords = page.getByTestId('coords-toggle')
    await coords.click()
    const shown = await page
      .waitForFunction(() => {
        const x = Number(document.querySelector('[data-testid="coords-x"]')?.textContent)
        const z = Number(document.querySelector('[data-testid="coords-z"]')?.textContent)
        const p = window.__nv.player()
        return Math.abs(x - p.x) < 0.05 && Math.abs(z - p.z) < 0.05
      }, null, { timeout: 5000 })
      .then(() => true, () => false)
    check("coordinates show the player's position", shown)
    await coords.click()
    check('coordinates switch off again', (await page.getByTestId('coords-panel').count()) === 0)
    await page.keyboard.press('Escape')
    check('Esc closes the settings menu', (await page.getByTestId('settings-menu').count()) === 0 && (await state()).phase === 'title')
  }
  // The language can be changed in the game (no restart); the rest of the run uses the default again.
  {
    const htmlLang = () => page.evaluate(() => document.documentElement.lang)
    const before = await htmlLang()
    const other = before === 'pt-BR' ? 'en' : 'pt-BR'
    await page.getByTestId(`language-${other}`).click()
    check(
      'language picker switches the interface at once and remembers it',
      (await htmlLang()) === other &&
        (await page.getByTestId(`language-${other}`).getAttribute('aria-checked')) === 'true' &&
        (await page.evaluate(() => JSON.parse(localStorage.getItem('neural-vice-settings') ?? '{}').state?.language)) === other &&
        (await state()).phase === 'title',
    )
    await page.getByTestId(`language-${before}`).click()
  }
  await shot('01-title')

  await page.mouse.click(640, 360)
  await page.waitForFunction(() => window.__nv.state().phase === 'playing', null, { timeout: 10_000 })
  await sleep(2500)
  await shot('02-spawn')
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0
        const t0 = performance.now()
        const tick = () => {
          frames++
          if (performance.now() - t0 < 2000) requestAnimationFrame(tick)
          else resolve((frames * 1000) / (performance.now() - t0))
        }
        requestAnimationFrame(tick)
      }),
  )
  console.log(`INFO  ~${fps.toFixed(1)} fps in headless software WebGL`)
  const spawn = await player()
  check('player spawns on the floor', Math.abs(spawn.y) < 0.1 && spawn.grounded, `y=${spawn.y.toFixed(3)}`)

  // --- walking ---
  await page.keyboard.down('w')
  await sleep(900)
  const walking = await player()
  await shot('03-walking')
  await sleep(600)
  await page.keyboard.up('w')
  const afterWalk = await player()
  check('W walks forward (toward the bar, -Z)', afterWalk.z < spawn.z - 1.0, `${fmt(spawn)} -> ${fmt(afterWalk)}`)
  check('walk animation while walking', walking.locomotion === 'walk', `locomotion=${walking.locomotion} speed=${walking.speed.toFixed(2)}`)
  await sleep(700)
  check('idle animation after releasing keys', (await player()).locomotion === 'idle')

  // --- running ---
  await teleport(0.8, 5.3, Math.PI)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await sleep(900)
  const running = await player()
  await shot('04-running')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  check('Shift+W runs', running.locomotion === 'run' && running.speed > 3, `locomotion=${running.locomotion} speed=${running.speed.toFixed(2)}`)

  // --- strafing is camera-relative ---
  await teleport(0, 2, Math.PI)
  const beforeStrafe = await player()
  await hold(['d'], 1500) // long enough for a few frames even in ~6 fps software WebGL
  const afterStrafe = await player()
  check(
    'D strafes right relative to the camera (+X when facing -Z)',
    // Direction is what matters; distance varies with the software-WebGL frame rate.
    afterStrafe.x > beforeStrafe.x + 0.15 && Math.abs(afterStrafe.z - beforeStrafe.z) < 0.15,
    `${fmt(beforeStrafe)} -> ${fmt(afterStrafe)}`,
  )

  // --- collision: bar counter ---
  await teleport(-3.0, -1.2, Math.PI)
  await hold(['Shift', 'w'], 2500)
  const atCounter = await player()
  await shot('05-counter-collision')
  check('bar counter blocks the player', atCounter.z > -3.25 && atCounter.z < -2.6, fmt(atCounter))

  // --- collision: walls on every side ---
  const walls = [
    { name: 'south wall', start: [-4, 5], yaw: 0, ok: (p) => p.z < 6.75 },
    { name: 'west wall', start: [-6, -1.5], yaw: -Math.PI / 2, ok: (p) => p.x > -8.75 },
    { name: 'east wall', start: [6, 0.4 - 1.6], yaw: Math.PI / 2, ok: (p) => p.x < 8.75 },
  ]
  for (const w of walls) {
    await teleport(w.start[0], w.start[1], w.yaw)
    await hold(['Shift', 'w'], 2500)
    const p = await player()
    check(`${w.name} blocks the player`, w.ok(p) && Math.abs(p.y) < 0.1, fmt(p))
  }

  // --- collision: pillar, pool table & back door ---
  await teleport(-3.7, 4, Math.PI)
  await hold(['w'], 2500)
  const atPillar = await player()
  check('pillar blocks the player', atPillar.z > 1.4 + 0.3, fmt(atPillar))
  // Start close: headless WebGL runs at a few FPS, so the player covers little ground.
  await teleport(7.65, -2.9, Math.PI)
  await hold(['w'], 2500)
  const atPool = await player()
  check('pool table blocks the player', atPool.z > -3.65 + 0.2, fmt(atPool))
  // The door stands out of the north wall, so it stops the player before the wall would.
  await teleport(5.0, -6.0, Math.PI)
  await hold(['w'], 2500)
  const atDoor = await player()
  check('back door is closed', atDoor.z > -6.72, fmt(atDoor))

  // --- camera collision: back against the south wall, camera must stay inside the room ---
  await teleport(-4, 5.8, Math.PI) // facing north; camera sits behind (south), toward the wall
  await sleep(800)
  const cam = await camera()
  await shot('06-camera-wall')
  check('camera never goes through walls', cam.z < 7 - 0.05, `camera z=${cam.z.toFixed(2)} distance=${cam.distance.toFixed(2)}`)
  // Into a corner, looking from outside the corner.
  await teleport(8.4, 6.4, Math.PI)
  await page.evaluate(() => window.__nv.setCamera(Math.PI / 4, 0.2))
  await sleep(800)
  const camCorner = await camera()
  check('camera stays inside in corners', camCorner.x < 9 - 0.05 && camCorner.z < 7 - 0.05, `camera x=${camCorner.x.toFixed(2)} z=${camCorner.z.toFixed(2)}`)
  await shot('07-camera-corner')

  // --- mouse look (drag fallback works without pointer lock) ---
  await teleport(0, 2, Math.PI)
  const yaw0 = (await camera()).yaw
  await page.mouse.move(640, 360)
  await page.mouse.down()
  await page.mouse.move(840, 360, { steps: 10 })
  await page.mouse.up()
  const yaw1 = (await camera()).yaw
  check('mouse drag rotates the camera', Math.abs(yaw1 - yaw0) > 0.2, `yaw ${yaw0.toFixed(2)} -> ${yaw1.toFixed(2)}`)

  // --- NPC: Detective Hale (interaction cue + free-text chat) ---
  const cue = () => page.getByTestId('cue-hale').getAttribute('data-state')
  await teleport(6.0, -1.2, Math.PI)
  await sleep(600)
  check('cue hidden when far from the detective', (await cue()) === 'hidden', `cue=${await cue()}`)
  await teleport(0.3, 3.0, -Math.PI / 2)
  await sleep(600)
  check('cue shows a speech bubble when the detective is near', (await cue()) === 'aware', `cue=${await cue()}`)
  await teleport(-1.4, 2.6, -1.94)
  await sleep(700)
  let s = await state()
  check('detective is in talk range', s.nearbyNpcId === 'hale', `nearby=${s.nearbyNpcId}`)
  check('cue shows [E] Talk in range', (await cue()) === 'ready', `cue=${await cue()}`)
  await shot('08-detective-cue')

  await page.keyboard.press('e')
  await page.getByTestId('dialogue').waitFor({ timeout: 5000 })
  await page.waitForFunction(() => window.__nv.state().dialogue === 'open', null, { timeout: 10_000 })
  await sleep(400)
  const line = page.getByTestId('dialogue-line')
  check(
    'E opens the chat with the detective on screen',
    (await line.getAttribute('data-speaker')) === 'npc' && (await page.getByTestId('dialogue-name').innerText()).includes('Hale'),
  )
  check('cue hides during the conversation', (await cue()) === 'hidden', `cue=${await cue()}`)
  await shot('09-detective-open')

  const input = page.getByTestId('dialogue-input')
  const say = async (text) => {
    await input.fill(text)
    await page.keyboard.press('Enter')
  }
  // The backend decides who answers: scripted lines (deterministic), the AI, or an
  // AI that is not configured (no key) which must fail gracefully.
  const health = await (await page.request.get(`${URL}/api/health`)).json()
  const mode = health.responder === 'scripted' ? 'scripted' : health.responder_ready === 'yes' ? 'ai' : 'ai-unavailable'
  const ptBR = health.language === 'pt-BR'
  console.log(`INFO  NPC responder: ${health.responder} (${mode}), language ${health.language}`)
  check(
    'the conversation starts in the language the player picked',
    conversationRequests.at(-1) === JSON.stringify({ language: health.language }),
    conversationRequests.at(-1),
  )
  check(
    'interface follows GAME_LANGUAGE',
    (ptBR ? /^(Fale com|Segure E)/ : /^(Talk to|Hold E)/).test(await page.getByTestId('dialogue-input').getAttribute('placeholder')) &&
      (await page.evaluate(() => document.documentElement.lang)) === health.language,
  )

  if (mode === 'ai-unavailable') {
    await say('Hello, detective.')
    await page.getByTestId('dialogue-error').waitFor({ timeout: 10_000 })
    s = await state()
    check('without an AI key the chat shows a clear error', s.dialogue === 'open' && /OPENAI_API_KEY/.test(s.error ?? ''), s.error)
    check('the undelivered line is handed back for a retry', (await input.inputValue()) === 'Hello, detective.' && s.messages.length === 0)
    await shot('10-detective-ai-error')
  } else {
    await say('Who killed the bartender?')
    await sleep(600)
    check(
      "player's line shows the player's portrait and name",
      (await line.getAttribute('data-speaker')) === 'player' && (await page.getByTestId('dialogue-name').innerText()).includes('Nico'),
    )
    await shot('10-detective-player-line')
    await page.waitForFunction(() => !window.__nv.state().awaitingReply && window.__nv.state().messages.length === 2, null, { timeout: 60_000 })
    await sleep(3000) // typewriter
    s = await state()
    const reply1 = s.messages[1]?.text ?? ''
    check(
      'detective answers with his portrait',
      (await line.getAttribute('data-speaker')) === 'npc' && s.messages[1]?.speaker === 'npc' && (await page.getByTestId('dialogue-text').innerText()) === reply1,
      reply1,
    )
    await shot('11-detective-reply')

    await say('Come on, I just want to talk.')
    await page.waitForFunction(() => window.__nv.state().messages.length === 4 && !window.__nv.state().awaitingReply, null, { timeout: 60_000 })
    await say('Qualquer coisa em português, com acentuação.')
    await page.waitForFunction(() => window.__nv.state().messages.length === 6 && !window.__nv.state().awaitingReply, null, { timeout: 60_000 })
    s = await state()
    const replies = s.messages.filter((m) => m.speaker === 'npc').map((m) => m.text)
    if (mode === 'scripted') {
      check(
        'detective alternates between his two lines whatever is said',
        replies.length === 3 && replies[0] !== replies[1] && replies[2] === replies[0],
        replies.join(' | '),
      )
    } else {
      const words = replies.map((r) => r.split(/\s+/).length)
      check('AI detective gives short replies', replies.length === 3 && words.every((n) => n > 0 && n <= 45), replies.join(' | '))
      const text = replies.join(' ').toLowerCase()
      const vocab = new Set(text.split(/[^\p{L}]+/u))
      const inLanguage = ptBR
        ? ['você', 'não', 'é', 'que', 'quem', 'por', 'aqui', 'seu', 'sua'].some((w) => vocab.has(w))
        : !/[ãçõ]/.test(text) && ['you', 'the', 'what', 'why', 'who', 'your'].some((w) => vocab.has(w))
      check(`AI detective answers in ${ptBR ? 'Portuguese' : 'English'} and asks questions`, replies.some((r) => r.includes('?')) && inLanguage)
    }
    check('accented text survives the round trip', s.messages[4]?.text === 'Qualquer coisa em português, com acentuação.')

    // Voice chat: speak through the (simulated) microphone, hear the detective.
    // Voice chat replies come as one stream: the text and the NPC's audio, sentence by sentence.
    const live = page.waitForResponse((r) => /\/api\/conversations\/[^/]+\/messages\/live$/.test(r.url()), { timeout: 60_000 }).catch(() => null)
    await input.evaluate((el) => el.blur())
    await page.keyboard.down('e') // push-to-talk: hold E...
    await sleep(1200)
    check('voice: holding E records (live text, nothing sent yet)', (await input.inputValue()) === 'This is a voice test' && (await state()).messages.length === 6)
    await page.keyboard.up('e') // ...release to send
    await page.waitForFunction(() => window.__nv.state().messages.length === 8 && !window.__nv.state().awaitingReply, null, { timeout: 60_000 })
    s = await state()
    check('voice: releasing E sends the spoken words as the player line', s.messages[6]?.speaker === 'player' && s.messages[6]?.text === 'This is a voice test', s.messages[6]?.text)
    const stream = await live
    const events = ((await stream?.text().catch(() => '')) ?? '')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line))
    const types = events.map((e) => e.type)
    check('voice: the reply streams its text in the same request', stream?.status() === 200 && types.includes('exchange'), types.join(','))
    if (health.voice_ready === 'yes') {
      check(
        "voice: the detective's line streams in as audio",
        types.includes('audio') && !types.includes('voice_error'),
        `events=${types.length} audio=${types.filter((t) => t === 'audio').length}`,
      )
    } else {
      await page.getByTestId('voice-error').waitFor({ timeout: 10_000 })
      check('voice: without a key the line stays readable and says the voice is unavailable', true)
    }
    await sleep(3000)
    await shot('12-detective-history')
  }

  const posDuring = await player()
  await input.fill('')
  await hold(['w'], 500)
  await input.fill('')
  check('player cannot move during the conversation', Math.hypot((await player()).x - posDuring.x, (await player()).z - posDuring.z) < 0.05)
  await page.keyboard.press('Escape')
  await sleep(400)
  s = await state()
  check('Esc leaves the conversation', s.dialogue === 'closed' && s.phase === 'playing', JSON.stringify({ phase: s.phase, dialogue: s.dialogue }))

  // --- NPC: Daisy by the aqua pillar (her own personality, same responder as the detective) ---
  await teleport(1.6, 2.4, Math.PI / 2)
  await sleep(700)
  check('Daisy is in talk range by her pillar', (await state()).nearbyNpcId === 'daisy', `nearby=${(await state()).nearbyNpcId}`)
  await page.keyboard.press('e')
  await page.waitForFunction(() => window.__nv.state().dialogue === 'open', null, { timeout: 10_000 })
  await say('What is the capital of Brazil?')
  if (mode === 'ai-unavailable') {
    await page.getByTestId('dialogue-error').waitFor({ timeout: 10_000 })
    check('without an AI key Daisy shows the same clear error', /OPENAI_API_KEY/.test((await state()).error ?? ''))
  } else {
    await page.waitForFunction(() => window.__nv.state().messages.length === 2 && !window.__nv.state().awaitingReply, null, { timeout: 60_000 })
    await sleep(800)
    const daisyLine = (await state()).messages[1]?.text ?? ''
    const shownAsDaisy =
      (await page.getByTestId('dialogue-name').innerText()).includes('Daisy') && (await line.locator('img').getAttribute('src')).endsWith('daisy.png')
    if (mode === 'scripted') {
      const first = ptBR ? 'Agora não, parceiro. Eu tenho planos, e você não está neles.' : "Not now, pal. I've got plans, and you're not in them."
      check('Daisy answers her first scripted line, with her portrait', daisyLine === first && shownAsDaisy, daisyLine)
    } else {
      check(
        'AI Daisy answers the question briefly, with her portrait',
        /bras[ií]lia/i.test(daisyLine) && daisyLine.split(/\s+/).length <= 45 && shownAsDaisy,
        daisyLine,
      )
    }
  }
  await shot('12-daisy-reply')
  await page.keyboard.press('Escape')
  await sleep(400)

  // --- stress: wander with mixed input, must stay grounded and inside ---
  await teleport(0, 3, Math.PI)
  const pattern = [['w'], ['w', 'a'], ['Shift', 'w', 'd'], ['s'], ['a'], ['Shift', 'w'], ['d', 's']]
  for (const keys of pattern) await hold(keys, 700)
  const wander = await player()
  check('stays grounded and inside the bar after wandering', Math.abs(wander.y) < 0.1 && Math.abs(wander.x) < 8.8 && Math.abs(wander.z) < 6.8, fmt(wander))

  // --- tour screenshots for visual review ---
  const views = [
    { name: '13-view-bar', at: [-1.5, 0.5], yaw: Math.PI, cam: [0.3, 0.18] },
    { name: '14-view-detective', at: [0.0, 2.6], yaw: -1.77, cam: [-1.77 + Math.PI + 0.35, 0.12] },
    { name: '15-view-lounge', at: [-5.0, 3.0], yaw: -Math.PI / 2, cam: [-Math.PI / 2 + Math.PI + 0.4, 0.2] },
    { name: '16-view-east', at: [3.0, 2.5], yaw: Math.PI / 2, cam: [Math.PI / 2 + Math.PI, 0.15] },
    { name: '17-view-entrance', at: [0.5, 1.0], yaw: 0, cam: [Math.PI, 0.15] },
    { name: '18-view-daisy', at: [0.8, 2.8], yaw: Math.PI / 2, cam: [Math.PI / 2 + Math.PI - 0.35, 0.12] },
    { name: '19-view-back-door', at: [4.2, -1.6], yaw: 2.64, cam: [2.64 - Math.PI, 0.12] },
  ]
  for (const v of views) {
    await teleport(v.at[0], v.at[1], v.yaw)
    await page.evaluate(([y, p]) => window.__nv.setCamera(y, p), v.cam)
    await sleep(1200)
    await shot(v.name)
  }
} catch (err) {
  check('test run completed without exceptions', false, String(err))
  await shot('99-failure').catch(() => {})
} finally {
  const relevant = errors.filter((e) => !/Failed to load resource|favicon/.test(e))
  check('no page errors', relevant.length === 0, relevant.slice(0, 5).join(' | '))
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors }, null, 2))
  await browser.close()
  // Hand screenshots back to the owner of the bind mount (container runs as root).
  try {
    const { uid, gid } = fs.statSync('.')
    for (const f of fs.readdirSync(OUT)) fs.chownSync(path.join(OUT, f), uid, gid)
    fs.chownSync(OUT, uid, gid)
  } catch {}
  console.log(`\n${results.length - failed}/${results.length} checks passed`)
  process.exit(failed ? 1 : 0)
}
