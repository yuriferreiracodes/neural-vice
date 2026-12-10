"""One conversation turn, streamed: the NPC starts speaking before the reply is finished.

The reply is read from the responder as it is written and cut into sentences.
With voice on, each sentence is voiced as soon as it is complete, while the model
keeps writing the next one, and its audio is sent on at once. The client gets a
stream of events (one JSON object per line):

  {"type": "audio", "data": <base64 PCM>}       NPC voice, in order (voice on only)
  {"type": "exchange", "player": ..., "reply": ...}  the stored turn, once the text is whole
  {"type": "voice_error", "code", "message"}    the voice failed; the text still comes
  {"type": "error", "code", "message"}          no reply: nothing stored, the stream ends

Audio may arrive before "exchange". Every stream ends with "exchange" (or "error")
having been sent; audio may follow "exchange" until the line is fully voiced.
"""

import asyncio
import base64
import logging
import re
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any, Protocol

from .responders import Responder, ResponderError
from .schemas import Message, NpcProfile

log = logging.getLogger(__name__)

# End of a sentence: . ! ? or … (maybe repeated, maybe closed by a quote or bracket), then a space.
SENTENCE_END = re.compile(r"[.!?…]+[\"'”’)\]]*\s")
# Shorter pieces ("Hm.", "Det.") are joined to the next one: one voice request per real sentence.
MIN_SENTENCE_CHARS = 20


class SentenceSplitter:
    """Collects streamed text and hands back each sentence once it is complete."""

    def __init__(self, min_chars: int = MIN_SENTENCE_CHARS):
        self.min_chars = min_chars
        self.buffer = ""

    def feed(self, text: str) -> list[str]:
        self.buffer += text
        sentences, start = [], 0
        for match in SENTENCE_END.finditer(self.buffer):
            piece = self.buffer[start : match.end()].strip()
            if len(piece) >= self.min_chars:
                sentences.append(piece)
                start = match.end()
        self.buffer = self.buffer[start:]
        return sentences

    def flush(self) -> list[str]:
        """Whatever is left once the reply is complete."""
        rest, self.buffer = self.buffer.strip(), ""
        return [rest] if rest else []


class Speech(Protocol):
    def stream(self, npc: NpcProfile, text: str) -> AsyncIterator[bytes]: ...


# Saves the turn (player line, NPC reply) and returns both stored messages.
StoreExchange = Callable[[str, str], Awaitable[tuple[Message, Message]]]


def _error(kind: str, exc: ResponderError) -> dict[str, Any]:
    return {"type": kind, "code": exc.code, "message": exc.message}


async def live_reply(
    npc: NpcProfile,
    history: list[Message],
    player_text: str,
    *,
    responder: Responder,
    store: StoreExchange,
    speech: Callable[[], Speech] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """The events of one turn. `speech` (a factory, so a missing key only fails the voice) turns voice on."""
    events: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()
    sentences: asyncio.Queue[str | None] = asyncio.Queue()
    started = time.perf_counter()
    timings: dict[str, float] = {}

    def mark(name: str) -> None:
        timings.setdefault(name, round((time.perf_counter() - started) * 1000))

    async def write() -> None:
        splitter = SentenceSplitter()
        parts: list[str] = []
        try:
            async for piece in responder.stream(npc, history, player_text):
                mark("first_text_ms")
                parts.append(piece)
                for sentence in splitter.feed(piece):
                    sentences.put_nowait(sentence)
            text = "".join(parts).strip()
            if not text:
                raise ResponderError("ai_unavailable", "The model returned an empty reply")
            for sentence in splitter.flush():
                sentences.put_nowait(sentence)
            mark("text_done_ms")
            player, reply = await store(player_text, text)
            await events.put({"type": "exchange", "player": player.model_dump(mode="json"), "reply": reply.model_dump(mode="json")})
        except ResponderError as exc:
            await events.put(_error("error", exc))
        except Exception:
            log.exception("Streaming reply failed")
            await events.put({"type": "error", "code": "server_error", "message": "The reply could not be completed"})
        finally:
            sentences.put_nowait(None)

    async def speak() -> None:
        assert speech is not None
        try:
            voice = speech()
            while (sentence := await sentences.get()) is not None:
                async for pcm in voice.stream(npc, sentence):
                    mark("first_audio_ms")
                    await events.put({"type": "audio", "data": base64.b64encode(pcm).decode("ascii")})
        except ResponderError as exc:
            await events.put(_error("voice_error", exc))
        except Exception:
            log.exception("Streaming voice failed")
            await events.put({"type": "voice_error", "code": "voice_unavailable", "message": "The voice failed"})

    tasks = [asyncio.create_task(write())]
    if speech is not None:
        tasks.append(asyncio.create_task(speak()))
    for task in tasks:
        task.add_done_callback(lambda _: events.put_nowait(None))
    running = len(tasks)
    try:
        while running:
            event = await events.get()
            if event is None:
                running -= 1
                continue
            yield event
            if event["type"] == "error":
                return  # nothing was stored: stop the voice too
    finally:
        for task in tasks:
            task.cancel()
        mark("total_ms")
        log.info("Reply for %s (voice %s): %s", npc.id, "on" if speech else "off", timings)
