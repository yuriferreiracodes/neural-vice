"""Conversations with NPCs: starting one, each turn (whole or streamed), and voicing NPC lines.

A turn is stored only once the NPC has answered: if the responder fails (ResponderError),
nothing is saved, so the player can simply send the same line again.
"""

import asyncio
import uuid
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import Depends

from ..config import settings
from ..db import connection
from ..live_reply import live_reply
from ..responders import responder_for
from ..schemas import ConversationOut, ExchangeOut, Message, NpcProfile, Speaker
from ..speech import get_speech
from . import NotFoundError
from .npcs import NpcService, npc_from_row


class ConversationService:
    def __init__(self, npcs: Annotated[NpcService, Depends()]):
        self.npcs = npcs

    def start(self, npc_id: str, language: str | None = None) -> ConversationOut:
        """A new conversation in `language` (default: GAME_LANGUAGE), fixed for its whole
        length. It opens with the NPC's greeting, if they have one."""
        language = language or settings.game_language
        npc = self.npcs.get(npc_id, language)
        conversation_id = str(uuid.uuid4())
        with connection() as conn, conn.cursor() as cur:
            cur.execute(
                "INSERT INTO conversations (id, npc_id, language) VALUES (%s, %s, %s)", (conversation_id, npc.id, language)
            )
        messages = [self._add_message(conversation_id, "npc", npc.greeting)] if npc.greeting else []
        return ConversationOut(id=conversation_id, npc=npc.model_dump(), messages=messages)

    def reply(self, conversation_id: str, player_text: str) -> ExchangeOut:
        """The player says `player_text`; the NPC answers. Raises ResponderError if it cannot."""
        npc = self._npc(conversation_id)
        history = self._messages(conversation_id)
        reply_text = responder_for(npc).reply(npc, history, player_text)
        player = self._add_message(conversation_id, "player", player_text)
        reply = self._add_message(conversation_id, "npc", reply_text)
        return ExchangeOut(player=player, reply=reply)

    async def reply_live(self, conversation_id: str, player_text: str, voice: bool) -> AsyncIterator[dict[str, Any]]:
        """The same turn as reply(), as the events of live_reply.py. An unknown conversation
        fails here, before the first event."""
        npc = await asyncio.to_thread(self._npc, conversation_id)
        history = await asyncio.to_thread(self._messages, conversation_id)

        async def store(player_text: str, reply_text: str) -> tuple[Message, Message]:
            player = await asyncio.to_thread(self._add_message, conversation_id, "player", player_text)
            reply = await asyncio.to_thread(self._add_message, conversation_id, "npc", reply_text)
            return player, reply

        return live_reply(
            npc, history, player_text, responder=responder_for(npc), store=store, speech=get_speech if voice else None
        )

    async def voice_line(self, message_id: int) -> AsyncIterator[bytes]:
        """An NPC's line in the NPC's voice, as PCM. The first piece is awaited here, so an
        unknown line or a voice failure (ResponderError) is raised before any audio is sent."""
        message, npc = await asyncio.to_thread(self._npc_line, message_id)
        audio = get_speech().stream(npc, message.text)
        first = await anext(audio, b"")

        async def pcm() -> AsyncIterator[bytes]:
            yield first
            async for chunk in audio:
                yield chunk

        return pcm()

    def _npc(self, conversation_id: str) -> NpcProfile:
        """The conversation's NPC, in the language the conversation started with."""
        with connection() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT n.id, n.name, n.role, n.profile, c.language
                FROM conversations c JOIN npcs n ON n.id = c.npc_id
                WHERE c.id = %s
                """,
                (conversation_id,),
            )
            row = cur.fetchone()
        if row is None:
            raise NotFoundError("Unknown conversation")
        return npc_from_row(row, row["language"])

    def _messages(self, conversation_id: str) -> list[Message]:
        """The conversation so far, oldest first."""
        with connection() as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT id, speaker, text, created_at FROM messages WHERE conversation_id = %s ORDER BY id",
                (conversation_id,),
            )
            return [Message(**row) for row in cur.fetchall()]

    def _add_message(self, conversation_id: str, speaker: Speaker, text: str) -> Message:
        with connection() as conn, conn.cursor() as cur:
            cur.execute(
                "INSERT INTO messages (conversation_id, speaker, text) VALUES (%s, %s, %s)",
                (conversation_id, speaker, text),
            )
            cur.execute("SELECT id, speaker, text, created_at FROM messages WHERE id = %s", (cur.lastrowid,))
            return Message(**cur.fetchone())

    def _npc_line(self, message_id: int) -> tuple[Message, NpcProfile]:
        """An NPC's line and who said it (only NPC lines can be voiced)."""
        with connection() as conn, conn.cursor() as cur:
            cur.execute(
                """
                SELECT m.id, m.speaker, m.text, m.created_at, c.language, n.id AS npc_id, n.name, n.role, n.profile
                FROM messages m
                JOIN conversations c ON c.id = m.conversation_id
                JOIN npcs n ON n.id = c.npc_id
                WHERE m.id = %s AND m.speaker = 'npc'
                """,
                (message_id,),
            )
            row = cur.fetchone()
        if row is None:
            raise NotFoundError("Unknown NPC message")
        message = Message(id=row["id"], speaker=row["speaker"], text=row["text"], created_at=row["created_at"])
        npc_row = {"id": row["npc_id"], "name": row["name"], "role": row["role"], "profile": row["profile"]}
        return message, npc_from_row(npc_row, row["language"])
