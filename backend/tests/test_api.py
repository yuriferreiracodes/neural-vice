"""The HTTP layer: routes hand the work to services and turn their results and errors into
the API's responses. Services are swapped for fakes with FastAPI's dependency_overrides,
so no database is needed; the turn logic is checked against an in-memory conversation."""

import asyncio
import os
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "mysql://test:test@localhost/test")  # never connected to

from app.main import app  # noqa: E402
from app.responders import ResponderError, ScriptedResponder  # noqa: E402
from app.schemas import ConversationOut, ExchangeOut, Message, NpcProfile  # noqa: E402
from app.services import NotFoundError  # noqa: E402
from app.services import conversations as conversations_module  # noqa: E402
from app.services.conversations import ConversationService  # noqa: E402
from app.services.npcs import NpcService  # noqa: E402

NOW = datetime(1986, 6, 1, 23, 0)
NPC = NpcProfile(id="hale", name="Det. Hale", role="a detective", greeting="Evening.", scripted_replies=["Hm.", "Go on."])


def message(id: int, speaker: str, text: str) -> Message:
    return Message(id=id, speaker=speaker, text=text, created_at=NOW)


class FakeNpcs:
    def all(self, language=None):
        return [NPC]

    def get(self, npc_id, language=None):
        if npc_id != NPC.id:
            raise NotFoundError(f"Unknown NPC '{npc_id}'")
        return NPC


class FakeConversations:
    def __init__(self, error: ResponderError | None = None):
        self.error = error
        self.calls: list[tuple] = []

    def start(self, npc_id, language=None):
        self.calls.append(("start", npc_id, language))
        FakeNpcs().get(npc_id)
        return ConversationOut(id="c1", npc=NPC.model_dump(), messages=[message(1, "npc", "Evening.")])

    def reply(self, conversation_id, player_text):
        if self.error:
            raise self.error
        return ExchangeOut(player=message(2, "player", player_text), reply=message(3, "npc", "Hm."))

    async def reply_live(self, conversation_id, player_text, voice):
        if conversation_id != "c1":
            raise NotFoundError("Unknown conversation")

        async def events():
            yield {"type": "audio", "data": "AAA="}
            yield {"type": "exchange", "player": {"text": player_text}, "reply": {"text": "Já."}}

        return events()

    async def voice_line(self, message_id):
        if self.error:
            raise self.error

        async def pcm():
            yield b"\x01\x02"
            yield b"\x03\x04"

        return pcm()


@pytest.fixture
def api():
    def use(conversations: FakeConversations | None = None) -> TestClient:
        app.dependency_overrides[NpcService] = FakeNpcs
        app.dependency_overrides[ConversationService] = lambda: conversations or FakeConversations()
        return TestClient(app)  # not entered: the lifespan (MySQL, seeding) does not run

    yield use
    app.dependency_overrides.clear()


# --- Routes ---------------------------------------------------------------------------


def test_lists_and_gets_npcs_as_summaries(api):
    client = api()
    assert client.get("/api/npcs").json() == [{"id": "hale", "name": "Det. Hale", "role": "a detective"}]
    assert client.get("/api/npcs/hale").json() == {"id": "hale", "name": "Det. Hale", "role": "a detective"}


def test_unknown_things_are_404_with_a_detail(api):
    client = api()
    response = client.get("/api/npcs/nobody")
    assert (response.status_code, response.json()) == (404, {"detail": "Unknown NPC 'nobody'"})
    response = client.post("/api/npcs/nobody/conversations", json={})
    assert (response.status_code, response.json()) == (404, {"detail": "Unknown NPC 'nobody'"})
    # A streamed turn for an unknown conversation is a plain 404, not a stream.
    response = client.post("/api/conversations/nope/messages/live", json={"text": "Hi"})
    assert (response.status_code, response.json()) == (404, {"detail": "Unknown conversation"})


def test_starting_a_conversation_passes_the_language_and_returns_201(api):
    conversations = FakeConversations()
    client = api(conversations)
    response = client.post("/api/npcs/hale/conversations", json={"language": "pt"})
    assert response.status_code == 201
    body = response.json()
    assert body["id"] == "c1" and body["npc"] == {"id": "hale", "name": "Det. Hale", "role": "a detective"}
    assert [m["text"] for m in body["messages"]] == ["Evening."]
    # No body at all is allowed too (GAME_LANGUAGE is used).
    assert client.post("/api/npcs/hale/conversations").status_code == 201
    assert conversations.calls == [("start", "hale", "pt-BR"), ("start", "hale", None)]


def test_a_turn_returns_both_stored_lines(api):
    response = api().post("/api/conversations/c1/messages", json={"text": "  Who are you?  "})
    assert response.status_code == 200
    assert [(m["speaker"], m["text"]) for m in response.json().values()] == [("player", "Who are you?"), ("npc", "Hm.")]


@pytest.mark.parametrize(("code", "status"), [("ai_rate_limited", 429), ("ai_timeout", 503), ("ai_unavailable", 503)])
def test_a_responder_failure_is_a_coded_error(api, code, status):
    error = ResponderError(code, "the AI could not answer")
    response = api(FakeConversations(error)).post("/api/conversations/c1/messages", json={"text": "Hi"})
    assert response.status_code == status
    assert response.json() == {"detail": {"code": code, "message": "the AI could not answer"}}


def test_a_live_turn_is_ndjson_that_is_not_buffered(api):
    response = api().post("/api/conversations/c1/messages/live", json={"text": "Olá", "voice": True})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/x-ndjson")
    assert response.headers["x-accel-buffering"] == "no" and response.headers["cache-control"] == "no-store"
    assert response.text.splitlines() == [
        '{"type": "audio", "data": "AAA="}',
        '{"type": "exchange", "player": {"text": "Olá"}, "reply": {"text": "Já."}}',
    ]


def test_a_voiced_line_is_pcm_with_its_sample_rate(api):
    response = api().get("/api/messages/1/speech")
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/pcm"
    assert response.headers["x-sample-rate"] == "24000"
    assert response.content == b"\x01\x02\x03\x04"


def test_a_voice_failure_before_any_audio_is_a_coded_error(api):
    error = ResponderError("voice_unavailable", "no voice")
    response = api(FakeConversations(error)).get("/api/messages/1/speech")
    assert (response.status_code, response.json()) == (503, {"detail": {"code": "voice_unavailable", "message": "no voice"}})


# --- The turn itself (ConversationService, database kept in memory) -------------------


class InMemoryConversations(ConversationService):
    def __init__(self):
        super().__init__(npcs=FakeNpcs())
        self.stored: list[Message] = [message(1, "npc", "Evening.")]

    def _npc(self, conversation_id):
        if conversation_id != "c1":
            raise NotFoundError("Unknown conversation")
        return NPC

    def _messages(self, conversation_id):
        return list(self.stored)

    def _add_message(self, conversation_id, speaker, text):
        self.stored.append(message(len(self.stored) + 1, speaker, text))
        return self.stored[-1]


class FailingResponder:
    def reply(self, npc, history, player_text):
        raise ResponderError("ai_timeout", "too slow")


def test_a_turn_stores_the_player_line_then_the_reply(monkeypatch):
    monkeypatch.setattr(conversations_module, "responder_for", lambda npc: ScriptedResponder())
    service = InMemoryConversations()
    exchange = service.reply("c1", "Who are you?")
    assert (exchange.player.text, exchange.reply.text) == ("Who are you?", "Hm.")
    assert [(m.speaker, m.text) for m in service.stored] == [("npc", "Evening."), ("player", "Who are you?"), ("npc", "Hm.")]


def test_a_failed_turn_stores_nothing(monkeypatch):
    monkeypatch.setattr(conversations_module, "responder_for", lambda npc: FailingResponder())
    service = InMemoryConversations()
    with pytest.raises(ResponderError):
        service.reply("c1", "Who are you?")
    assert [m.text for m in service.stored] == ["Evening."]


def test_a_live_turn_for_an_unknown_conversation_fails_before_streaming():
    with pytest.raises(NotFoundError):
        asyncio.run(InMemoryConversations().reply_live("nope", "Hi", voice=False))
