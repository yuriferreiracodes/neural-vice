"""Runtime settings, read from environment variables (see .env.example)."""

import os
from dataclasses import dataclass, field

from .i18n import normalize_language


def _split_csv(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: os.environ["DATABASE_URL"])
    cors_origins: list[str] = field(
        default_factory=lambda: _split_csv(os.environ.get("CORS_ORIGINS", "http://localhost:5173"))
    )
    log_level: str = field(default_factory=lambda: os.environ.get("LOG_LEVEL", "info").upper())
    # Language of the game: interface (frontend) and NPC dialogue (here). en | pt-BR
    game_language: str = field(default_factory=lambda: normalize_language(os.environ.get("GAME_LANGUAGE", "en")))
    # Who answers for NPCs: "openai" (LangChain + OpenAI) or "scripted" (fixed lines).
    npc_responder: str = field(default_factory=lambda: os.environ.get("NPC_RESPONDER", "openai"))
    # Server-side only: never sent to the browser.
    openai_api_key: str = field(default_factory=lambda: os.environ.get("OPENAI_API_KEY", "").strip(), repr=False)
    openai_model: str = field(default_factory=lambda: os.environ.get("OPENAI_MODEL", "gpt-5.4-mini"))
    openai_timeout: float = field(default_factory=lambda: float(os.environ.get("OPENAI_TIMEOUT", "30")))
    # How much the chat model thinks before it answers (none | minimal | low | medium | high,
    # whichever the model accepts). Less thinking = the NPC starts talking sooner.
    # Empty: the model's own default.
    openai_reasoning_effort: str = field(default_factory=lambda: os.environ.get("OPENAI_REASONING_EFFORT", "").strip())
    # NPC voices (voice chat), streamed sentence by sentence: an audio chat model
    # (gpt-audio*, more natural) or a plain TTS model (gpt-4o-mini-tts). Both follow
    # per-NPC delivery instructions.
    openai_tts_model: str = field(default_factory=lambda: os.environ.get("OPENAI_TTS_MODEL", "gpt-audio-1.5"))


settings = Settings()
