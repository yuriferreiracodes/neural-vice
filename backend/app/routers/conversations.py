import json
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from ..schemas import ConversationOut, ExchangeOut, LivePlayerMessageIn, PlayerMessageIn, StartConversationIn
from ..services.conversations import ConversationService
from ..speech import SAMPLE_RATE

router = APIRouter(prefix="/api")
Conversations = Annotated[ConversationService, Depends()]

# Streams must reach the browser piece by piece: no caching, no proxy buffering (nginx).
STREAM_HEADERS = {"Cache-Control": "no-store", "X-Accel-Buffering": "no"}


@router.post("/npcs/{npc_id}/conversations", response_model=ConversationOut, status_code=201)
def start_conversation(npc_id: str, conversations: Conversations, body: StartConversationIn = StartConversationIn()):
    return conversations.start(npc_id, body.language)


@router.post("/conversations/{conversation_id}/messages", response_model=ExchangeOut)
def send_message(conversation_id: str, body: PlayerMessageIn, conversations: Conversations):
    return conversations.reply(conversation_id, body.text)


@router.post("/conversations/{conversation_id}/messages/live")
async def send_message_live(conversation_id: str, body: LivePlayerMessageIn, conversations: Conversations):
    """The same turn as POST .../messages, streamed as NDJSON events (see live_reply.py).
    With voice on, the NPC's audio comes in the same stream, sentence by sentence."""
    events = await conversations.reply_live(conversation_id, body.text, body.voice)

    async def ndjson() -> AsyncIterator[str]:
        async for event in events:
            yield json.dumps(event, ensure_ascii=False) + "\n"

    return StreamingResponse(ndjson(), media_type="application/x-ndjson", headers=STREAM_HEADERS)


@router.get("/messages/{message_id}/speech", responses={200: {"content": {"audio/pcm": {}}}})
async def message_speech(message_id: int, conversations: Conversations):
    """An NPC's line in the NPC's voice (e.g. a greeting), streamed as raw PCM:
    16-bit little-endian mono at X-Sample-Rate Hz. Replies get their voice through .../messages/live."""
    audio = await conversations.voice_line(message_id)
    return StreamingResponse(
        audio, media_type="audio/pcm", headers={**STREAM_HEADERS, "X-Sample-Rate": str(SAMPLE_RATE)}
    )
