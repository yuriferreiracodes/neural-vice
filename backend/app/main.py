"""Neural Vice API.

Serves NPCs and free-text conversations with them. The NPC's side of a
conversation comes from a Responder (responders.py): an OpenAI model through
LangChain, or scripted lines offline, behind the same routes.
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware

from . import repository
from .config import settings
from .db import connection, migrate, wait_for_db
from .i18n import resolve_language
from .responders import ResponderError, UnavailableResponder, get_responder, responder_for
from .schemas import ConversationOut, ExchangeOut, NpcSummary, PlayerMessageIn, StartConversationIn
from .seed import seed_npcs
from .speech import get_speech

logging.basicConfig(level=settings.log_level, format="%(levelname)s %(name)s: %(message)s")
responder = get_responder()
log = logging.getLogger(__name__)
if isinstance(responder, UnavailableResponder):
    log.warning("NPC responder '%s' is unavailable (%s): NPCs will report an error", settings.npc_responder, responder.error.message)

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


def request_language(raw: str | None) -> str:
    """The language the client asked for (en | pt-BR); without one, the GAME_LANGUAGE default."""
    try:
        return resolve_language(raw, settings.game_language)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/health")
def health() -> dict[str, str]:
    with connection() as conn:
        conn.ping()
    return {
        "status": "ok",
        "database": "ok",
        "language": settings.game_language,  # the default; clients may ask for another one
        "responder": settings.npc_responder,
        "responder_ready": "no" if isinstance(responder, UnavailableResponder) else "yes",
        "voice_ready": "yes" if settings.openai_api_key else "no",
    }


@app.get("/api/npcs", response_model=list[NpcSummary])
def list_npcs(language: str | None = None) -> list[dict]:
    return repository.list_npcs(request_language(language))


@app.get("/api/npcs/{npc_id}", response_model=NpcSummary)
def get_npc(npc_id: str, language: str | None = None):
    npc = repository.get_npc(npc_id, request_language(language))
    if npc is None:
        raise HTTPException(status_code=404, detail=f"Unknown NPC '{npc_id}'")
    return npc


@app.post("/api/npcs/{npc_id}/conversations", response_model=ConversationOut, status_code=201)
def start_conversation(npc_id: str, body: StartConversationIn | None = None):
    language = request_language(body.language if body else None)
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


@app.get("/api/messages/{message_id}/speech", responses={200: {"content": {"audio/mpeg": {}}}})
def message_speech(message_id: int):
    """The NPC's line as MP3, in the NPC's voice (voice chat mode)."""
    found = repository.get_npc_message(message_id)
    if found is None:
        raise HTTPException(status_code=404, detail="Unknown NPC message")
    message, npc = found
    try:
        audio = get_speech().synthesize(npc, message.text)
    except ResponderError as exc:
        return error_response(exc)
    # A line never changes, so the browser may keep it.
    return Response(content=audio, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=86400"})
