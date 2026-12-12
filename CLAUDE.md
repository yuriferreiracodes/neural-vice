# Rules for this project

Neural Vice is a 3D game for the browser. It is 1986, in a neon art-deco bar, and an AI plays the NPCs you talk to.
The backend is FastAPI (Python) with MySQL. The frontend is React, Three.js, React Three Fiber and Rapier.
Everything runs in Docker. The README explains how to run it and how the game is built.

## Code

Keep the code simple, clean, and easy to maintain. Avoid duplicate code and unnecessary complexity. Check React components, state, re-renders, per-frame work, FastAPI validation, API contracts, security, performance, error handling, and tests for critical flows. Remove unused code and dependencies.

## Backend

- Routers (`backend/app/routers/`) only speak HTTP: they read the request, call a service and return the response. No SQL and no business logic in a router.
- Business logic lives in services (`backend/app/services/`), one per domain: `NpcService`, `ConversationService`. A new domain gets a new service file.
- Services run their SQL directly with `db.connection()` (PyMySQL, plain SQL). Do not add a repository layer or an ORM.
- Inject services with `Annotated[SomeService, Depends()]`. Do not add factories, interfaces or wrappers only for injection. Tests swap services with `app.dependency_overrides`.
- Services raise `NotFoundError` (404) or `ResponderError` (429 or 503, as `{"detail": {"code", "message"}}`). `main.py` turns them into responses. Do not catch them in routers.
- Never store a line the NPC did not answer. A failed turn stores nothing, so the player can send it again.
- Streaming routes: do every lookup, and await the first chunk, before returning the `StreamingResponse`. Why: an error then is a real 404 or 503, not a broken 200 stream.
- Database calls are blocking. In async code, run them with `asyncio.to_thread`.
- Schema changes are a new step at the end of `MIGRATIONS` in `backend/app/db.py`. Never change a step that is already there.
- The API schemas (`backend/app/schemas.py`) mirror `frontend/src/dialogue/types.ts`. Change both together.

## NPCs

- An NPC is data, not code: `backend/app/data/npcs.json` (story, personality, scene, voice, scripted lines, translations). It loads again at every backend start.
- `backend/app/prompts.py` holds the rules for every NPC and nothing about any one character. Character details go in `npcs.json`.
- `persona` and `personality` are written in English, for the AI. The language rules decide the language the NPC speaks.
- A new AI provider is one class and one entry in `RESPONDERS` (`backend/app/responders.py`).
- To add an NPC, follow "Adding an NPC" in the README: the model, `frontend/src/game/npc/registry.ts` and `npcs.json`, with the same `id`.

## Languages

- The game has two languages: en and pt-BR.
- The list lives in two places only: `LANGUAGES` in `backend/app/i18n.py` and `LANGUAGES` in `frontend/src/i18n.ts`. Do not write the list anywhere else in the code: use these.
- When you add an interface text, add it to every dictionary in `frontend/src/i18n.ts`. TypeScript reports a missing one.
- When you add a text the player sees from an NPC (`role`, `greeting`, `scripted_replies`), add its `translations` in `npcs.json`.
- To add a language, follow the comment at the top of `frontend/src/i18n.ts`.

## Look and assets

- The look is a late PS2 game: a neon art-deco bar, with pink and aqua neon. All colors are in `frontend/src/game/world/palette.ts`.
- Settings (speed, camera, look, collision groups) live in `frontend/src/game/config.ts`. Do not put tuning numbers inside components.
- Per-frame state (player, camera) lives in `frontend/src/game/runtime.ts`, outside React. Do not set React state every frame.
- Props seen up close are built in code, and textures are painted in code (`world/textures.ts`). Keep the scene light: check draw calls and triangles in the debug overlay.
- Every third-party asset needs its license next to its files and a line in `frontend/public/assets/CREDITS.md`.
- The character source meshes (`assets-src/characters/*.glb`) are not in git. Never commit them, or `assets-src/build/`.

## Before a pull request

Run all the checks. They must pass.

```bash
docker compose exec backend pytest tests
docker compose run --rm --no-deps frontend npm run typecheck
docker compose run --rm --no-deps frontend npm run build
```

When the change touches gameplay, the chat or the voice, also run the browser smoke test:

```bash
docker compose up -d --build
docker compose --profile test run --rm e2e
```

If you cannot run a check (for example, Docker is not available), say which one in the pull request.

## Pull requests

- Open every pull request against `main`.
- Do not open a pull request against another feature branch. This repo does not delete merged branches, so the work can stay out of `main`.
- One pull request does one thing.
- When you change how to run, configure or extend the game, update the README in the same pull request.
- Write every pull request description with this template:

```markdown
## Why
Explain why this change is needed.

## Changes
Describe what was implemented.

## Acceptance Criteria
- Given: Initial context.
- When: An action occurs.
- Then: Expected behavior.

## Testing
Describe how the change was validated.

## Impact
Describe affected services and potential risks.
```

## Commits

- Write the title in English, in the imperative: "Add ...", "Fix ...".
- In the body, say why you made the change.

## OpenAI

- With `OPENAI_API_KEY` set, a talk with an NPC calls the real OpenAI API (the reply and the voice). So does the browser smoke test. It costs money.
- `NPC_RESPONDER=scripted` turns the AI replies off, but the voice still calls OpenAI while a key is set. Only an empty `OPENAI_API_KEY` makes a run free.
- Run anything that calls OpenAI (the smoke test with a key, scripts that talk to NPCs) only when the user asks.
- The unit tests (`backend/tests/`) never call OpenAI. Keep it that way: use fakes.

## Secrets

- Never commit `.env` or any key.
- Keys stay on the backend. Never send them to the browser, and never put them in a `VITE_` variable.
