"""Who writes the NPC's side of a conversation.

The API only talks to the Responder protocol. Pick one with NPC_RESPONDER:
  openai    LangChain + OpenAI chat model, in character (openai_responder.py)
  scripted  cycles through the NPC's authored lines (offline, deterministic)
Adding another provider means one more class and one more entry in RESPONDERS.
"""

from collections.abc import AsyncIterator, Callable
from typing import Protocol

from .config import settings
from .schemas import Message, NpcProfile


class ResponderError(Exception):
    """The NPC could not answer. `code` tells the client what kind of failure it was."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


class Responder(Protocol):
    def reply(self, npc: NpcProfile, history: list[Message], player_text: str) -> str:
        """history: the conversation so far, oldest first, not including player_text."""
        ...

    def stream(self, npc: NpcProfile, history: list[Message], player_text: str) -> AsyncIterator[str]:
        """The same reply, in pieces as they are written (voice chat starts speaking early)."""
        ...


class ScriptedResponder:
    """Cycles through the NPC's authored replies, ignoring what the player said."""

    def reply(self, npc: NpcProfile, history: list[Message], player_text: str) -> str:
        answered = sum(1 for m in history if m.speaker == "npc" and m.text != npc.greeting)
        return npc.scripted_replies[answered % len(npc.scripted_replies)]

    async def stream(self, npc: NpcProfile, history: list[Message], player_text: str) -> AsyncIterator[str]:
        yield self.reply(npc, history, player_text)


class UnavailableResponder:
    """Stands in when the configured responder cannot start (e.g. no API key), so the
    game still runs and every message gets a clear, handled error."""

    def __init__(self, error: ResponderError):
        self.error = error

    def reply(self, npc: NpcProfile, history: list[Message], player_text: str) -> str:
        raise self.error

    async def stream(self, npc: NpcProfile, history: list[Message], player_text: str) -> AsyncIterator[str]:
        raise self.error
        yield  # makes this an async generator


def _openai() -> Responder:
    from .openai_responder import OpenAIResponder  # imported lazily: only needed when selected

    return OpenAIResponder()


RESPONDERS: dict[str, Callable[[], Responder]] = {
    "openai": _openai,
    "scripted": ScriptedResponder,
}


def get_responder(name: str | None = None) -> Responder:
    """The responder called `name` (default: NPC_RESPONDER), created once and reused."""
    name = name or settings.npc_responder
    if name not in _instances:
        factory = RESPONDERS.get(name)
        if factory is None:
            raise ValueError(f"Unknown responder '{name}' (known: {', '.join(RESPONDERS)})")
        try:
            _instances[name] = factory()
        except ResponderError as exc:
            _instances[name] = UnavailableResponder(exc)
    return _instances[name]


_instances: dict[str, Responder] = {}


def responder_for(npc: NpcProfile) -> Responder:
    """An NPC may pin its own responder (e.g. a background character with fixed lines)."""
    return get_responder(npc.responder)
