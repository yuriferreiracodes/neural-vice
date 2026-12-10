"""Streamed replies: sentences are voiced while the model is still writing, the turn is
stored once the text is whole, and a failure never leaves a half-stored turn."""

import asyncio
import base64
from datetime import datetime

import pytest

from app.live_reply import SentenceSplitter, live_reply
from app.responders import ResponderError
from app.schemas import Message, NpcProfile
from app.speech import audio_delta, whole_samples

NPC = NpcProfile(id="tester", name="Sam Tester", role="a regular", voice="ash", scripted_replies=["Hi."])


def run(coro):
    return asyncio.run(coro)


async def collect(events) -> list[dict]:
    return [event async for event in events]


class FakeResponder:
    def __init__(self, pieces: list[str], fail_after: int | None = None, error: ResponderError | None = None):
        self.pieces = pieces
        self.fail_after = fail_after
        self.error = error or ResponderError("ai_timeout", "too slow")

    def reply(self, npc, history, player_text):
        return "".join(self.pieces)

    async def stream(self, npc, history, player_text):
        for i, piece in enumerate(self.pieces):
            if self.fail_after is not None and i == self.fail_after:
                raise self.error
            await asyncio.sleep(0)
            yield piece


class FakeSpeech:
    """Speaks each sentence as two pieces of 'audio' that spell it out, so the order can be checked."""

    def __init__(self, log: list[str] | None = None, error: ResponderError | None = None):
        self.spoken = log if log is not None else []
        self.error = error

    async def stream(self, npc, text):
        if self.error:
            raise self.error
        self.spoken.append(text)
        half = len(text) // 2
        for part in (text[:half], text[half:]):
            await asyncio.sleep(0)
            yield part.encode()


class FakeStore:
    def __init__(self):
        self.saved: list[tuple[str, str]] = []

    async def __call__(self, player_text: str, reply_text: str):
        self.saved.append((player_text, reply_text))
        now = datetime(1986, 6, 1, 23, 0)
        return Message(id=1, speaker="player", text=player_text, created_at=now), Message(
            id=2, speaker="npc", text=reply_text, created_at=now
        )


def audio_text(events: list[dict]) -> str:
    return b"".join(base64.b64decode(e["data"]) for e in events if e["type"] == "audio").decode()


# --- Sentences -----------------------------------------------------------------------


def test_splitter_hands_back_each_sentence_once_it_is_complete():
    s = SentenceSplitter(min_chars=5)
    assert s.feed("Twenty years on the") == []
    assert s.feed(" job. You don't look") == ["Twenty years on the job."]
    assert s.feed(" local! Where were you?") == ["You don't look local!"]
    assert s.flush() == ["Where were you?"]
    assert s.flush() == []


def test_splitter_joins_short_pieces_to_the_next_sentence():
    s = SentenceSplitter(min_chars=20)
    assert s.feed("Hm. Det. Hale is my name. ") == ["Hm. Det. Hale is my name."]


def test_splitter_keeps_closing_quotes_and_ellipses_with_their_sentence():
    s = SentenceSplitter(min_chars=8)
    assert s.feed('She said "never again." Then… nothing. And') == ['She said "never again."', "Then… nothing."]
    assert s.flush() == ["And"]


def test_splitter_does_not_cut_numbers_or_a_sentence_still_being_written():
    s = SentenceSplitter(min_chars=5)
    assert s.feed("It cost 3.50 dollars") == []
    assert s.feed(".") == []  # no space yet: maybe more is coming
    assert s.flush() == ["It cost 3.50 dollars."]


# --- The streamed turn ---------------------------------------------------------------


def test_text_only_turn_stores_the_whole_reply_and_sends_no_audio():
    store = FakeStore()
    responder = FakeResponder(["Keep talking, ", "pal. I'm listening."])
    events = run(collect(live_reply(NPC, [], "Hello", responder=responder, store=store)))
    assert [e["type"] for e in events] == ["exchange"]
    assert store.saved == [("Hello", "Keep talking, pal. I'm listening.")]
    assert events[0]["reply"]["text"] == "Keep talking, pal. I'm listening."
    assert events[0]["player"]["speaker"] == "player"


def test_voice_speaks_every_sentence_in_order_and_says_the_whole_reply():
    store = FakeStore()
    speech = FakeSpeech()
    reply = ["Camisa florida, às duas ", "da manhã. Você não é daqui, ", "é? Onde você estava na quinta?"]
    events = run(
        collect(live_reply(NPC, [], "Oi", responder=FakeResponder(reply), store=store, speech=lambda: speech))
    )
    assert speech.spoken == ["Camisa florida, às duas da manhã.", "Você não é daqui, é?", "Onde você estava na quinta?"]
    assert audio_text(events) == "".join(speech.spoken)
    assert [e["type"] for e in events].count("exchange") == 1
    assert store.saved == [("Oi", "".join(reply))]


def test_voice_starts_before_the_reply_is_finished():
    """The first sentence's audio arrives before the model has written the rest."""
    reply = ["I have heard every lie in this town. ", "Twenty ", "years ", "of ", "them."]
    events = run(
        collect(live_reply(NPC, [], "Hi", responder=FakeResponder(reply), store=FakeStore(), speech=lambda: FakeSpeech()))
    )
    types = [e["type"] for e in events]
    assert types.index("audio") < types.index("exchange")


def test_a_failed_reply_is_not_stored_and_ends_the_stream_with_its_error():
    store = FakeStore()
    responder = FakeResponder(["I have heard every lie in this town. ", "And"], fail_after=1)
    events = run(collect(live_reply(NPC, [], "Hi", responder=responder, store=store, speech=lambda: FakeSpeech())))
    assert events[-1] == {"type": "error", "code": "ai_timeout", "message": "too slow"}
    assert "exchange" not in [e["type"] for e in events]
    assert store.saved == []


def test_an_empty_reply_is_an_error():
    store = FakeStore()
    events = run(collect(live_reply(NPC, [], "Hi", responder=FakeResponder(["  ", ""]), store=store)))
    assert events == [{"type": "error", "code": "ai_unavailable", "message": "The model returned an empty reply"}]
    assert store.saved == []


@pytest.mark.parametrize("where", ["creating", "speaking"])
def test_a_voice_failure_still_delivers_the_text(where):
    store = FakeStore()
    error = ResponderError("ai_not_configured", "OPENAI_API_KEY is not set")

    def speech():
        if where == "creating":
            raise error
        return FakeSpeech(error=error)

    events = run(collect(live_reply(NPC, [], "Hi", responder=FakeResponder(["Not tonight, pal."]), store=store, speech=speech)))
    types = [e["type"] for e in events]
    assert "voice_error" in types and "exchange" in types and "audio" not in types
    assert store.saved == [("Hi", "Not tonight, pal.")]


def test_closing_the_stream_early_stops_the_work():
    """The player walks away mid-reply: closing the stream must not leave tasks running."""

    async def scenario():
        speech = FakeSpeech()
        events = live_reply(
            NPC, [], "Hi", responder=FakeResponder(["One sentence is here. ", "Another one follows. "] * 5), store=FakeStore(), speech=lambda: speech
        )
        first = await anext(events)
        await events.aclose()
        await asyncio.sleep(0.01)
        return first, [t for t in asyncio.all_tasks() if t is not asyncio.current_task()]

    first, leftover = run(scenario())
    assert first["type"] in ("audio", "exchange")
    assert leftover == []


# --- Speech helpers ------------------------------------------------------------------


def test_whole_samples_never_splits_a_16_bit_sample():
    async def chunks():
        for c in (b"\x01", b"\x02\x03", b"\x04\x05\x06", b"\x07"):
            yield c

    async def gather():
        return [c async for c in whole_samples(chunks())]

    out = run(gather())
    assert all(len(c) % 2 == 0 for c in out)
    assert b"".join(out) == b"\x01\x02\x03\x04\x05\x06"  # the dangling last byte is half a sample


def test_audio_delta_reads_the_untyped_audio_field_of_a_streamed_chunk():
    class Delta:
        def __init__(self, audio=None, extra=None):
            if audio is not None:
                self.audio = audio
            self.model_extra = extra

    assert audio_delta(Delta(audio={"data": "AAA=", "transcript": "Hi"})) == {"data": "AAA=", "transcript": "Hi"}
    assert audio_delta(Delta(extra={"audio": {"data": "AAA="}})) == {"data": "AAA="}
    assert audio_delta(Delta()) == {}
