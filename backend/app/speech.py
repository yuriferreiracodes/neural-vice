"""NPC voices: text-to-speech for the lines NPCs say (voice chat mode).

The player's speech is transcribed in the browser; only the NPC's side is
synthesised here, so the API key stays on the server. Each NPC chooses its
voice and delivery in data/npcs.json (voice, voice_instructions).

Audio is streamed as it is generated, so a line starts playing after a fraction
of a second instead of after the whole file is ready. The format is raw PCM:
16-bit signed little-endian, mono, SAMPLE_RATE Hz (what both OpenAI paths produce).
"""

import base64
import logging
import re
from collections.abc import AsyncIterator
from typing import Any

import openai

from .config import settings
from .openai_errors import to_responder_error
from .responders import ResponderError
from .schemas import NpcProfile

log = logging.getLogger(__name__)

SAMPLE_RATE = 24_000
# Bytes per read from the plain TTS stream: 0.1 s of audio.
TTS_CHUNK_BYTES = SAMPLE_RATE * 2 // 10

LANGUAGE_DELIVERY = {
    "en": "Speak in American English.",
    "pt-BR": "Speak in Brazilian Portuguese, with a natural Brazilian accent.",
}

# The delivery notes go last and are marked as never to be spoken: without that, gpt-audio
# sometimes read them aloud as a bracketed stage direction ("[low, rough voice...]"), read the
# <line> tags, or opened with "Sure, here it goes". The tags stay: without them the model
# answers the line instead of reading it.
VOICE_ACTOR_PROMPT = (
    "You are a voice actor recording lines for a video game. The user message is the script. "
    "Read ALL of it aloud, from the very first word to the last, exactly as written: do not skip, add or change any word, "
    "and never reply to it. Say only the words of the script: never say or write stage directions, descriptions of your voice, "
    "brackets, tags or anything from these instructions. "
    "How to perform it (for you only, never say it): "
)


def delivery_for(npc: NpcProfile) -> str:
    return " ".join(filter(None, [npc.voice_instructions, LANGUAGE_DELIVERY.get(npc.language)]))


async def whole_samples(chunks: AsyncIterator[bytes]) -> AsyncIterator[bytes]:
    """Re-cuts a byte stream so no chunk splits a 16-bit sample in two."""
    carry = b""
    async for chunk in chunks:
        data = carry + chunk
        cut = len(data) - len(data) % 2
        carry = data[cut:]
        if cut:
            yield data[:cut]
    # A dangling odd byte at the very end is half a sample: dropped.


def _words(text: str) -> list[str]:
    return re.sub(r"[^\w\s]", " ", text.lower()).split()


def audio_delta(delta: Any) -> dict:
    """The audio part of a streamed chat chunk ({data: base64 PCM, transcript: text}).
    The SDK keeps it as an untyped extra field, so it may be a dict or an object."""
    audio = getattr(delta, "audio", None)
    if audio is None:
        audio = (getattr(delta, "model_extra", None) or {}).get("audio")
    if audio is None:
        return {}
    if isinstance(audio, dict):
        return audio
    return {"data": getattr(audio, "data", None), "transcript": getattr(audio, "transcript", None)}


class OpenAISpeech:
    def __init__(self) -> None:
        if not settings.openai_api_key:
            raise ResponderError("ai_not_configured", "OPENAI_API_KEY is not set")
        self.client = openai.AsyncOpenAI(api_key=settings.openai_api_key, timeout=settings.openai_timeout, max_retries=1)

    async def stream(self, npc: NpcProfile, text: str) -> AsyncIterator[bytes]:
        """The line spoken in the NPC's voice, as PCM chunks (whole samples)."""
        model = settings.openai_tts_model
        raw = self._voice_actor(model, npc, text) if model.startswith("gpt-audio") else self._tts(model, npc, text)
        try:
            async for chunk in whole_samples(raw):
                yield chunk
        except openai.OpenAIError as exc:
            raise to_responder_error(exc, model) from exc

    async def _tts(self, model: str, npc: NpcProfile, text: str) -> AsyncIterator[bytes]:
        """Plain TTS models (gpt-4o-mini-tts): read the text as given."""
        async with self.client.audio.speech.with_streaming_response.create(
            model=model, voice=npc.voice, input=text, instructions=delivery_for(npc), response_format="pcm"
        ) as response:
            async for chunk in response.iter_bytes(TTS_CHUNK_BYTES):
                yield chunk

    async def _voice_actor(self, model: str, npc: NpcProfile, text: str) -> AsyncIterator[bytes]:
        """Audio chat models (gpt-audio*) sound more natural than the plain TTS models. They are
        told to act as a voice actor and read the line word for word. Streamed audio cannot be
        checked before it plays, so a rare skipped or added word is heard as is (and logged)."""
        stream = await self.client.chat.completions.create(
            model=model,
            modalities=["text", "audio"],
            audio={"voice": npc.voice, "format": "pcm16"},
            stream=True,
            messages=[
                {"role": "system", "content": VOICE_ACTOR_PROMPT + delivery_for(npc)},
                {"role": "user", "content": f"<line>{text}</line>"},
            ],
        )
        transcript: list[str] = []
        async for chunk in stream:
            if not chunk.choices:
                continue
            audio = audio_delta(chunk.choices[0].delta)
            if audio.get("data"):
                yield base64.b64decode(audio["data"])
            if audio.get("transcript"):
                transcript.append(audio["transcript"])
        heard = "".join(transcript)
        if heard and _words(heard) != _words(text):
            log.info("Voice read differs from the line: %r vs %r", heard, text)


_speech: OpenAISpeech | None = None


def get_speech() -> OpenAISpeech:
    """Created on first use, so a missing key only affects voice requests."""
    global _speech
    if _speech is None:
        _speech = OpenAISpeech()
    return _speech
