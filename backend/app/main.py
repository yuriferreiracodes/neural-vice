"""Neural Vice API.

Serves NPCs and free-text conversations with them. Routes live in routers/ and only
speak HTTP; the work is done by services/ (one per domain), injected with Depends().
The NPC's side of a conversation comes from a Responder (responders.py): an OpenAI
model through LangChain, or scripted lines offline, behind the same routes.
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .db import connection, migrate, wait_for_db
from .responders import ResponderError, UnavailableResponder, get_responder
from .routers import conversations, npcs
from .seed import seed_npcs
from .services import NotFoundError

logging.basicConfig(level=settings.log_level, format="%(levelname)s %(name)s: %(message)s")
responder = get_responder()
log = logging.getLogger(__name__)
if isinstance(responder, UnavailableResponder):
    log.warning("NPC responder '%s' is unavailable (%s): NPCs will report an error", settings.npc_responder, responder.error.message)

# How each failure reaches the client. 429 tells it to wait; 503 to try again later.
ERROR_STATUS = {"ai_rate_limited": 429}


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


@app.exception_handler(NotFoundError)
async def not_found(_: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": exc.message})


@app.exception_handler(ResponderError)
async def responder_failed(_: Request, exc: ResponderError) -> JSONResponse:
    """The NPC (or their voice) could not answer. Nothing was stored, so the player can retry."""
    return JSONResponse(
        status_code=ERROR_STATUS.get(exc.code, 503),
        content={"detail": {"code": exc.code, "message": exc.message}},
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


app.include_router(npcs.router)
app.include_router(conversations.router)
