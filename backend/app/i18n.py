"""Language of NPC dialogue (en | pt-BR).

GAME_LANGUAGE is the default; the player can pick another one in the game and the
frontend sends it when a conversation starts (it stays fixed for that conversation).
Adding a language: add its rules below, translations in data/npcs.json, and the
frontend dictionary (frontend/src/i18n.ts).
"""

LANGUAGES = ("en", "pt-BR")


def normalize_language(raw: str) -> str:
    value = raw.strip().lower().replace("_", "-")
    if value in ("pt-br", "pt"):
        return "pt-BR"
    if value in ("en", "en-us", "en-gb", ""):
        return "en"
    raise ValueError(f"Unsupported language '{raw}' (use one of: {', '.join(LANGUAGES)})")


# How the AI must speak, per language. {level} is the NPC's CEFR level.
LANGUAGE_RULES = {
    "en": (
        "- Always answer in English, even if the player writes in another language.\n"
        "- Use only CEFR {level} English: very common words, simple present or past tense, short sentences."
    ),
    "pt-BR": (
        "- Always answer in Brazilian Portuguese (português do Brasil), even if the player writes in another language.\n"
        "- Use only very simple Portuguese, CEFR {level} level: common everyday words, simple tenses, short sentences.\n"
        "- Use \"você\" with the player. Natural Brazilian wording, never European Portuguese."
    ),
}


def resolve_language(raw: str | None, default: str) -> str:
    """The language a request asks for (None: the server default). Raises ValueError if unsupported."""
    return default if raw is None else normalize_language(raw)
