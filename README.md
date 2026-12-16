# Neural Vice

A 3D game for the browser. It is 1986, in a neon art-deco bar in Port Neon. The look is
like a late PS2 game, with pink and aqua neon. The camera is behind the player, like in
GTA. You can talk to a detective and to Daisy, a regular across the room. An AI plays
both (LangChain + OpenAI), each with their own story and personality.

**Stack:** React 19, TypeScript, Three.js, React Three Fiber, Rapier (frontend) ·
FastAPI + MySQL (backend) · Docker Compose.

## Quick start

You only need Docker. You do not need Node.js or Python.

```bash
cp .env.example .env        # then put your key in OPENAI_API_KEY
docker compose up --build
```

Open **http://localhost:5173** and click to start.

The detective uses OpenAI, so set `OPENAI_API_KEY` in `.env`. The key stays on the
server, and `.env` is not in git. With no key, the game runs, but the chat says the AI is
not set. To play offline with fixed lines, set `NPC_RESPONDER=scripted`.

**Voice chat:** turn it on in the title screen. In a talk, hold **E**, speak, then let
go. Your browser turns your voice into text (Chrome or Edge). The detective speaks with
an OpenAI voice, streamed: each sentence is voiced as soon as the model has written it, so
the NPC starts talking before the reply is finished. `OPENAI_TTS_MODEL` sets the model
(default `gpt-audio-1.5`; `gpt-4o-mini-tts` is the openai.fm model, flatter, and will stop
on 2027-01-06). Each NPC has `voice` and `voice_instructions` in `npcs.json` (try them at
https://www.openai.fm). `OPENAI_REASONING_EFFORT` trades the model's thinking for speed;
the backend logs each reply's timings (`first_text_ms`, `first_audio_ms`, ...).

**Language:** pick **English** or **Português** on the title screen (or the pause screen). It
changes the menus and the NPCs together, at once, with no restart; the browser remembers it,
and a conversation uses the language it starts with. `GAME_LANGUAGE` in `.env` (`en` or
`pt-BR`) is only the default for players who have not picked one. Texts:
`frontend/src/i18n.ts` (menus), `backend/app/data/npcs.json` (`translations`),
`backend/app/i18n.py` (AI rules).

**Settings:** the **Settings** button on the title screen (and the pause screen) opens a menu
with two switches. The browser remembers both.

- **Graphics debug** shows FPS, frame time, a frame graph, CPU time per frame, draw calls and
  triangles, the render resolution and the graphics card, top left. If the card says
  SwiftShader or llvmpipe the browser is rendering in software, so low FPS is expected.
- **Coordinates** shows where the player stands, top centre: `X` and `Z` in metres (the units
  of `frontend/src/game/world/layout.ts`: +X east, +Z south, towards the entrance) and the
  direction the player faces (`0° S`, `90° E`, ...). Put it in a screenshot to say where in
  the bar something should go.

| Service    | URL                              | Notes                              |
|------------|----------------------------------|------------------------------------|
| `frontend` | http://localhost:5173            | Vite, hot reload, proxy for `/api` |
| `backend`  | http://localhost:8000/api/health | FastAPI, docs at `/docs`           |
| `db`       | internal only                    | MySQL 8.4, volume `mysqldata`      |

## Controls

| Key                          | Action                                        |
|------------------------------|-----------------------------------------------|
| `W` `A` `S` `D`              | Move                                          |
| `Shift`                      | Run                                           |
| Mouse                        | Turn the camera                               |
| `E`                          | Talk to a near NPC (when you see `[E] Talk`)  |
| Type + `Enter`               | Say something                                 |
| Hold `E` in a talk           | Speak (voice chat on). Let go to send         |
| `Enter` (empty)              | Skip the NPC's typing                         |
| `Esc`                        | Leave a talk / pause                          |

## Development

- **Hot reload:** `frontend/` and `backend/app/` are mounted, so changes show at once.
  If not (for example, WSL on a Windows drive), set `VITE_USE_POLLING=true`.
- **Packages:** `node_modules` is in a Docker volume. To add a package:
  ```bash
  docker compose run --rm --no-deps frontend npm install <pkg>
  ```
  The container installs again when `package-lock.json` changes.
- **Check and build:**
  ```bash
  docker compose run --rm --no-deps frontend npm run typecheck
  docker compose run --rm --no-deps frontend npm run build
  docker compose exec backend pytest tests      # backend unit tests (prompts, NPC content, streamed replies, routes)
  ```
  Both Dockerfiles have a `prod` target (nginx, and uvicorn as non-root).
- **Reset the database:** `docker compose down -v`. NPCs in `backend/app/data/npcs.json`
  load again at each backend start, so edit that file to change an NPC. Schema changes go
  in `MIGRATIONS` (`backend/app/db.py`).
- **Settings:** all come from environment variables. `.env.example` lists them.

### Browser smoke test

A Playwright container plays the real game in headless Chromium. It checks movement,
collisions, the camera, the talk cue and a full chat. Screenshots go to
`e2e/screenshots/`.

```bash
docker compose up -d --build
docker compose --profile test run --rm e2e
```

### Character pipeline

Blender (in a container) turns a heavy AI mesh (from Meshy or Tripo) into a light,
animated character.

> You do not need this to play or to work on the game. The ready characters are in
> `frontend/public/assets/models/characters/`. The Meshy source files
> (`assets-src/characters/*.glb`, ~58 MB) are not in git. Download them from the
> `sources` release of this repo:
>
> ```bash
> gh release download sources --pattern '*.glb' --dir assets-src/characters
> ```

```bash
# 1. weld, cut to ~6k triangles, new UV, bake a 512 px texture
docker compose run --rm blender tools/blender/prepare_character.py -- \
  assets-src/characters/player_meshy.glb assets-src/build/player_low.blend 1.8 6000 512 assets-src/build/player_low
# 2. make the skeleton and weights, add idle/walk/run, export
docker compose run --rm blender tools/blender/rig_character.py -- \
  assets-src/build/player_low.blend frontend/public/assets/models/characters/player.glb assets-src/build/rig \
  --portrait frontend/public/assets/portraits/player.png
```

The detective is the same: `detective_meshy.glb`, height `1.78`, `--idle crossed` and
`--portrait frontend/public/assets/portraits/detective.png`. Daisy: `daisy_meshy.glb`,
height `1.68`, `--portrait frontend/public/assets/portraits/daisy.png`.

Previews go to `assets-src/build/`. The clips are `idle`, `walk` and `run`.
`--portrait` makes the 256 px head picture. `NEURAL_RIG` in `characters/rig.ts` maps
the clips.

### Debugging

- `http://localhost:5173/?colliders` shows the collider wireframes.
- `http://localhost:5173/?res=480` sets the render height (`LOOK.targetHeight`).
- In dev, `window.__nv` has `player()`, `camera()`, `state()`, `teleport(x, z, yaw?)` and
  `setCamera(yaw, pitch?)`.

## Architecture

```
frontend/src/
  game/
    config.ts            all settings: speed, camera, look, collision groups
    runtime.ts           per-frame state (player, camera), outside React
    session.ts           start, pause, open/close talk, pointer lock
    Game.tsx             Canvas, physics, scene
    input/               keys and pointer lock
    player/Player.tsx    capsule + Rapier character controller
    camera/              orbit camera with wall collision
    characters/          GLTF loader, animations, rig profiles, head look-at
    npc/                 NPC list, NPC component, [E] cue, range check
    world/               the bar: room, counter, lounge, decor, lights, palette
    rendering/           bloom + color grade
  dialogue/              types, HTTP source, store
  voice/                 speech recognition (player), NPC voice playback
  state/gameStore.ts     game phase, near NPC, pointer lock
  ui/                    title, pause, HUD, dialogue box
backend/app/
  main.py                FastAPI app: routers, error -> status mapping, health
  routers/               HTTP only: read the request, call a service (list at /docs)
  services/              business logic per domain (npcs, conversations), SQL included;
                         injected into routes with Depends()
  responders.py          who writes the NPC replies (openai or scripted)
  openai_responder.py    LangChain chain -> OpenAI
  prompts.py             shared system prompt for AI NPCs
  i18n.py                languages and AI language rules
  live_reply.py          streamed turn: reply text + voice, sentence by sentence (NDJSON)
  speech.py              NPC voice as streamed PCM (also GET /api/messages/{id}/speech)
  schemas.py             NPC and conversation schemas
  db.py                  MySQL connections and migrations
  data/npcs.json         NPC profiles
```

Key decisions:

- **Movement:** Rapier's kinematic character controller, in `useBeforePhysicsStep`.
  Slide, autostep and snap-to-ground use the exact collider state of that step. The
  animation follows the real speed, so a player who pushes a wall plays idle, not run.
- **Camera:** a small sphere swept from the pivot (one Rapier shape cast) hits only the
  world, not stools, chairs or NPCs.
  The camera moves in fast and out slowly. It turns behind a walking player after 1
  second without mouse input. Running pulls it back and widens the FOV. Tune it in
  `CAMERA`.
- **Look** (`LOOK` in `config.ts`): the scene renders at about 480 lines (PS2 size) and
  is scaled up. Then: bloom, ACES tone mapping, a purple and warm color grade, and a
  vignette. Lights have GTA-style coronas (`world/Corona.tsx`). All colors are in
  `world/palette.ts`.
- **Props made in code:** the props you see up close are built in code, not loaded as
  models, so they keep the PS2 look and stay light:
  - `world/Palm.tsx`: potted palms. Each frond is real geometry (a midrib and about 50
    folded leaflets), with no cut-out texture, so the edges stay clean up close. Each palm
    has three layers of fronds (young, mature, old), a bent trunk with rings, and an
    art-deco pot. `Succulent` is the small plant on the coffee table.
  - `world/Sofa.tsx`: the lounge sofa and armchairs (`Sofa`, with `seats` 3 or 1) have
    rounded cushions, velvet, and chrome feet. `CoffeeTable` is lacquer with a chrome
    edge. Change the colors in `SOFA_COLOR` and `PILLOW_COLOR`.
  - `world/BackBar.tsx`: bottles in four shapes (wine, whiskey, liqueur, gin), with
    labels and caps, and a warm light strip under each shelf. Each shape takes two draw
    calls (bottles and labels).
  - `world/BarCounter.tsx`: see-through tumblers and a martini glass.
  - `world/BistroSet.tsx`: the bistro table and its two 80s diner chairs. Each chair is
    one bent chrome tube (sled base and back frame) with a foot rail, a rounded vinyl
    seat and a tufted backrest with teal piping, and a blob shadow. The parts that share
    a material are merged once, so a whole set takes five draw calls (plus the shadows).
  - `world/DoubleDoor.tsx`: the back door, in the north wall next to the pool table.
    It has two lacquered 80s diner swing doors with porthole windows and chrome plates,
    in a stepped art-deco frame with a pink neon inlay. It is closed for now and will
    lead to the next room (`BACK_DOOR` in `world/layout.ts`). It takes six draw calls.

  To merge parts that share a material, use `place` and `merge` in `world/geometry.ts`.

  The other props (lamp, frames, rug, round tables, door, crates, jars) are still
  KayKit models.
- **Conversations:** free text. The frontend sends the player's text to the backend. The
  backend saves every message in MySQL (`conversations`, `messages`) and asks a
  `Responder` (`NPC_RESPONDER`):
  - `openai` (default): a LangChain chain (`ChatPromptTemplate` -> `ChatOpenAI` ->
    `StrOutputParser`). One shared prompt (`prompts.py`) holds the rules for every NPC
    and nothing about any one character. Each NPC fills it from its profile: `persona`
    (story, what they know), `personality` (see below), `scene` and the language rules.
    Both NPCs speak at A1 level: short and simple. The last 20 messages are the history. Settings: `OPENAI_MODEL`, `OPENAI_TIMEOUT`,
    `OPENAI_API_KEY`.
  - `scripted`: repeats `scripted_replies` (offline).

  An NPC can pin its own responder with `"responder"` in `npcs.json` (for example
  `"scripted"` for a background character who should never use the AI).

  **Personality** is data, not code. In `npcs.json`, each NPC has `traits` (a name and
  how the trait shows in a talk) and `speaking_style` (extra "how you talk" rules for
  that NPC only):

  ```json
  "personality": {
    "traits": [{ "name": "Rebellious", "behavior": "You challenge rules and authority..." }],
    "speaking_style": ["Quick, sharp and a little sarcastic."]
  }
  ```

  It is validated at start (at least one trait) and saved with the profile in MySQL
  (`npcs.profile`). It is written in English for the AI; the language rules decide the
  language the NPC speaks. Daisy is determined, ambitious, rebellious, confident,
  cunning, brave and resilient. The detective is serious, observant and suspicious.

  A new AI NPC is a new entry in `npcs.json`. A new provider is one class and one line
  in `RESPONDERS`.
- **Errors:** the backend never saves a line the NPC did not answer. Errors come as
  `{"detail": {"code", "message"}}` (`ai_not_configured`, `ai_auth`, `ai_config`,
  `ai_rate_limited` = 429, `ai_timeout`, `ai_unavailable`; the others = 503). The chat
  shows a short message and puts the line back in the text box.
- **Interaction cue** (`npc/InteractCue.tsx`): inside `INTERACTION.awareRadius`, a small
  bubble floats over the NPC. In talk range, it grows and shows `[E] Talk`. It hides
  during a talk.

### Adding an NPC

1. Make a character (for example in Meshy) and run the character pipeline. Put the
   result in `frontend/public/assets/models/characters/`. If the clip names are
   different, add a `RigProfile` in `characters/rig.ts`. Make the portrait with
   `--portrait`.
2. Add an entry to `NPCS` in `frontend/src/game/npc/registry.ts` (position, facing,
   animation, portrait, radius).
3. Add its profile in `backend/app/data/npcs.json`, with the same `id`: `persona`,
   `personality` and `scene` for the AI, and `scripted_replies` for offline mode.

## Asset credits

See [`frontend/public/assets/CREDITS.md`](frontend/public/assets/CREDITS.md).

- Furniture and props: **KayKit Furniture Bits** and **KayKit Restaurant Bits** by Kay
  Lousberg (CC0, public domain).
- Characters: made with Meshy AI and processed by `tools/blender/`. Check your Meshy
  plan's license before you sell the game.
- Textures (walls, floor, signs, posters, windows, velvet, palm bark, bottle labels) are
  painted in code. The palms, sofa, armchairs, coffee table, bottles and glasses are
  built in code.
