"""NPC voices: text-to-speech for the lines NPCs say (voice chat mode).

The player's speech is transcribed in the browser; only the NPC's side is
synthesised here, so the API key stays on the server. Each NPC chooses its
voice and delivery in data/npcs.json (voice, voice_instructions).
"""

import base64
import logging
import re

import openai

from .config import settings
from .openai_errors import to_responder_error
from .responders import ResponderError
from .schemas import NpcProfile

log = logging.getLogger(__name__)

# Plain TTS model used when the voice actor model does not read the line faithfully.
FALLBACK_TTS_MODEL = "gpt-4o-mini-tts"
VOICE_ACTOR_ATTEMPTS = 2


def _words(text: str) -> list[str]:
    return re.sub(r"[^\w\s]", " ", text.lower()).split()


LANGUAGE_DELIVERY = {
    "en": "Speak in American English.",
    "pt-BR": "Speak in Brazilian Portuguese, with a natural Brazilian accent.",
}


class OpenAISpeech:
    def __init__(self) -> None:
        if not settings.openai_api_key:
            raise ResponderError("ai_not_configured", "OPENAI_API_KEY is not set")
        self.client = openai.OpenAI(api_key=settings.openai_api_key, timeout=settings.openai_timeout, max_retries=1)

    def synthesize(self, npc: NpcProfile, text: str) -> bytes:
        model = settings.openai_tts_model
        delivery = " ".join(filter(None, [npc.voice_instructions, LANGUAGE_DELIVERY.get(settings.game_language)]))
        try:
            if model.startswith("gpt-audio"):
                for _ in range(VOICE_ACTOR_ATTEMPTS):
                    audio = self._voice_actor(model, npc.voice, text, delivery)
                    if audio is not None:
                        return audio
                log.warning("Voice actor model kept changing the line; using %s", FALLBACK_TTS_MODEL)
                model = FALLBACK_TTS_MODEL
            response = self.client.audio.speech.create(
                model=model, voice=npc.voice, input=text, instructions=delivery, response_format="mp3"
            )
            return response.content
        except openai.OpenAIError as exc:
            raise to_responder_error(exc, model) from exc

    def _voice_actor(self, model: str, voice: str, text: str, delivery: str) -> bytes | None:
        """Audio chat models (gpt-audio*) sound more natural than the plain TTS models.
        They are told to act as a voice actor and read the line word for word, but now
        and then they skip or add words; then this returns None (the caller retries)."""
        response = self.client.chat.completions.create(
            model=model,
            modalities=["text", "audio"],
            audio={"voice": voice, "format": "mp3"},
            messages=[
                {
                    "role": "system",
                    "content": "You are a voice actor recording lines for a video game. The user gives you a script "
                    "between <line> tags. Read ALL of it aloud, from the very first word to the last, exactly as "
                    "written: do not skip, add or change any word, and never reply to it. Delivery: " + delivery,
                },
                {"role": "user", "content": f"<line>{text}</line>"},
            ],
        )
        audio = response.choices[0].message.audio
        if audio is None or not audio.data:
            return None
        if _words(audio.transcript or "") != _words(text):
            log.info("Voice read differs from the line: %r vs %r", audio.transcript, text)
            return None
        return base64.b64decode(audio.data)


_speech: OpenAISpeech | None = None


def get_speech() -> OpenAISpeech:
    """Created on first use, so a missing key only affects voice requests."""
    global _speech
    if _speech is None:
        _speech = OpenAISpeech()
    return _speech
