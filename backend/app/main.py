"""Neural Vice API.

Serves NPCs and free-text conversations with them. The NPC's side of a
conversation comes from a Responder (responders.py): an OpenAI model through
LangChain, or scripted lines offline, behind the same routes.
"""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware

from . import repository
from .config import settings
from .db import connection, migrate, wait_for_db
from .responders import ResponderError, UnavailableResponder, get_responder, responder_for
from .live_reply import live_reply
from .schemas import ConversationOut, ExchangeOut, LivePlayerMessageIn, Message, NpcSummary, PlayerMessageIn, StartConversationIn
from .seed import seed_npcs
from .speech import SAMPLE_RATE, get_speech

logging.basicConfig(level=settings.log_level, format="%(levelname)s %(name)s: %(message)s")
responder = get_responder()
log = logging.getLogger(__name__)
if isinstance(responder, UnavailableResponder):
    log.warning("NPC responder '%s' is unavailable (%s): NPCs will report an error", settings.npc_responder, responder.error.message)

# Streams must reach the browser piece by piece: no caching, no proxy buffering (nginx).
STREAM_HEADERS = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}

# How each failure reaches the client. 429 tells it to wait; 503 to try again later.
ERROR_STATUS = {"ai_rate_limited": 429}


def error_response(exc: ResponderError) -> JSONResponse:
    return JSONResponse(
        status_code=ERROR_STATUS.get(exc.code, 503),
        content={"detail": {"code": exc.code, "message": exc.message}},
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    wait_for_db()
    migrate()
    seed_npcs()
    yield


# FastAPI's built-in OpenTelemetry instrumentation is not used yet; it is switched
# off explicitly (FastAPI 0.16x + opentelemetry-api 1.46 fail on every request otherwise).
app = FastAPI(
    title="Neural Vice API",
    version="0.2.0",
    lifespan=lifespan,
    telemetry={"tracing": False, "metrics": False, "logs": False, "operation_spans": False},
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    with connection() as conn:
        conn.ping()
    return {
        "status": "ok",
        "database": "ok",
        "language": settings.game_language,
        "responder": settings.npc_responder,
        "responder_ready": "no" if isinstance(responder, UnavailableResponder) else "yes",
        "voice_ready": "yes" if settings.openai_api_key else "no",
    }


@app.get("/api/npcs", response_model=list[NpcSummary])
def list_npcs() -> list[dict]:
    return repository.list_npcs(settings.game_language)


@app.get("/api/npcs/{npc_id}", response_model=NpcSummary)
def get_npc(npc_id: str):
    npc = repository.get_npc(npc_id, settings.game_language)
    if npc is None:
        raise HTTPException(status_code=404, detail=f"Unknown NPC '{npc_id}'")
    return npc


@app.post("/api/npcs/{npc_id}/conversations", response_model=ConversationOut, status_code=201)
def start_conversation(npc_id: str, body: StartConversationIn = StartConversationIn()):
    language = body.language or settings.game_language
    npc = repository.get_npc(npc_id, language)
    if npc is None:
        raise HTTPException(status_code=404, detail=f"Unknown NPC '{npc_id}'")
    conversation_id = repository.create_conversation(npc.id, language)
    messages = [repository.add_message(conversation_id, "npc", npc.greeting)] if npc.greeting else []
    return {"id": conversation_id, "npc": npc, "messages": messages}


@app.post("/api/conversations/{conversation_id}/messages", response_model=ExchangeOut)
def send_message(conversation_id: str, body: PlayerMessageIn):
    npc = repository.get_conversation_npc(conversation_id)
    if npc is None:
        raise HTTPException(status_code=404, detail="Unknown conversation")
    history = repository.list_messages(conversation_id)
    try:
        reply_text = responder_for(npc).reply(npc, history, body.text)
    except ResponderError as exc:
        # Nothing is stored, so the player can simply send the same line again.
        return error_response(exc)
    player = repository.add_message(conversation_id, "player", body.text)
    reply = repository.add_message(conversation_id, "npc", reply_text)
    return {"player": player, "reply": reply}


@app.post("/api/conversations/{conversation_id}/messages/live")
async def send_message_live(conversation_id: str, body: LivePlayerMessageIn):
    """The same turn as POST .../messages, streamed as NDJSON events (see live_reply.py).
    With voice on, the NPC's audio comes in the same stream, sentence by sentence."""
    npc = await asyncio.to_thread(repository.get_conversation_npc, conversation_id)
    if npc is None:
        raise HTTPException(status_code=404, detail="Unknown conversation")
    history = await asyncio.to_thread(repository.list_messages, conversation_id)

    async def store(player_text: str, reply_text: str) -> tuple[Message, Message]:
        player = await asyncio.to_thread(repository.add_message, conversation_id, "player", player_text)
        reply = await asyncio.to_thread(repository.add_message, conversation_id, "npc", reply_text)
        return player, reply

    events = live_reply(
        npc, history, body.text, responder=responder_for(npc), store=store, speech=get_speech if body.voice else None
    )

    async def ndjson() -> AsyncIterator[str]:
        async for event in events:
            yield json.dumps(event, ensure_ascii=False) + "\n"

    return StreamingResponse(ndjson(), media_type="application/x-ndjson", headers=STREAM_HEADERS)


@app.get("/api/messages/{message_id}/speech", responses={200: {"content": {"audio/pcm": {}}}})
async def message_speech(message_id: int):
    """An NPC's line in the NPC's voice (e.g. a greeting), streamed as raw PCM:
    16-bit little-endian mono at X-Sample-Rate Hz. Replies get their voice through .../messages/live."""
    found = await asyncio.to_thread(repository.get_npc_message, message_id)
    if found is None:
        raise HTTPException(status_code=404, detail="Unknown NPC message")
    message, npc = found
    # The first piece is awaited here, so a failure is still a proper error response.
    try:
        audio = get_speech().stream(npc, message.text)
        first = await anext(audio, b"")
    except ResponderError as exc:
        return error_response(exc)

    async def pcm() -> AsyncIterator[bytes]:
        yield first
        async for chunk in audio:
            yield chunk

    return StreamingResponse(
        pcm(), media_type="audio/pcm", headers={**STREAM_HEADERS, "X-Sample-Rate": str(SAMPLE_RATE)}
    )
