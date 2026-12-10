"""API and content schemas. The conversation format mirrors frontend/src/dialogue/types.ts."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from .i18n import normalize_language

Speaker = Literal["player", "npc"]


class Trait(BaseModel):
    """One personality trait and how it shows when the NPC talks."""

    name: str = Field(min_length=1)
    behavior: str = Field(min_length=1)


class Personality(BaseModel):
    """How an AI NPC behaves, independent of their story. Written for the AI (English);
    the language rules decide what language it is spoken in."""

    traits: list[Trait] = Field(min_length=1)
    # Extra "how you talk" rules for this NPC only (the shared ones are in prompts.py).
    speaking_style: list[str] = []


class NpcProfile(BaseModel):
    """Authored NPC content (data/npcs.json)."""

    id: str = Field(pattern=r"^[a-z0-9_-]{1,64}$")
    name: str
    role: str
    # Character brief for the AI responder: who they are, their story, what they know.
    persona: str = ""
    # Traits and speaking style for the AI responder; scripted-only NPCs can leave it out.
    personality: Personality | None = None
    # What is going on around them when the player walks up (AI responder).
    scene: str = ""
    # CEFR level of the language the AI speaks (A1 = very simple).
    language_level: str = "A1"
    # Voice chat: OpenAI voice id and how the line should be delivered.
    voice: str = "cedar"
    voice_instructions: str = ""
    # Opening line when a conversation starts; null means the player speaks first.
    greeting: str | None = None
    # The scripted responder (offline mode) cycles through these, whatever the player says.
    scripted_replies: list[str] = Field(min_length=1)
    # Who answers for this NPC ("openai", "scripted"); null follows NPC_RESPONDER.
    responder: str | None = None
    # Language this profile is spoken in; set by NpcSource.localized(), not authored.
    language: str = "en"


class NpcTranslation(BaseModel):
    """Per-language overrides of an NPC's player-facing text."""

    role: str | None = None
    greeting: str | None = None
    scripted_replies: list[str] | None = None


class NpcSource(NpcProfile):
    """An entry of data/npcs.json: the profile in English plus its translations."""

    translations: dict[str, NpcTranslation] = {}

    def localized(self, language: str) -> NpcProfile:
        data = self.model_dump(exclude={"translations"})
        tr = self.translations.get(language)
        if tr:
            data.update({k: v for k, v in tr.model_dump().items() if v is not None})
        data["language"] = language
        return NpcProfile.model_validate(data)


class NpcSummary(BaseModel):
    id: str
    name: str
    role: str


class Message(BaseModel):
    id: int
    speaker: Speaker
    text: str
    created_at: datetime


class StartConversationIn(BaseModel):
    # en | pt-BR; omitted means the server's GAME_LANGUAGE. Fixed for the whole conversation.
    language: str | None = None

    @field_validator("language")
    @classmethod
    def supported(cls, value: str | None) -> str | None:
        return value if value is None else normalize_language(value)


class ConversationOut(BaseModel):
    id: str
    npc: NpcSummary
    messages: list[Message]


class PlayerMessageIn(BaseModel):
    text: str = Field(max_length=500)

    @field_validator("text")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("message is empty")
        return value


class LivePlayerMessageIn(PlayerMessageIn):
    # Voice chat: also stream the NPC's reply as audio.
    voice: bool = False


class ExchangeOut(BaseModel):
    """One turn: what the player said and the NPC's answer."""

    player: Message
    reply: Message
