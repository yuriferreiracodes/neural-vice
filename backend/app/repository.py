"""Data access for NPCs, conversations and messages."""

import json
import uuid
from typing import Any

from .db import connection
from .schemas import Message, NpcProfile, NpcSource, Speaker


def upsert_npc(npc: NpcSource) -> None:
    """Stores the NPC in every language (role in English, translations inside the profile);
    the language is picked when it is read."""
    profile = npc.model_dump(exclude={"id", "name", "role", "language"})
    with connection() as conn, conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO npcs (id, name, role, profile)
            VALUES (%s, %s, %s, %s) AS new
            ON DUPLICATE KEY UPDATE name = new.name, role = new.role, profile = new.profile
            """,
            (npc.id, npc.name, npc.role, json.dumps(profile, ensure_ascii=False)),
        )


def delete_npcs_except(keep: list[str]) -> None:
    """Drop NPCs that are no longer in the content file (and their conversations)."""
    with connection() as conn, conn.cursor() as cur:
        if keep:
            cur.execute(f"DELETE FROM npcs WHERE id NOT IN ({', '.join(['%s'] * len(keep))})", keep)
        else:
            cur.execute("DELETE FROM npcs")


def _profile(row: dict[str, Any], language: str) -> NpcProfile:
    source = NpcSource(id=row["id"], name=row["name"], role=row["role"], **json.loads(row["profile"] or "{}"))
    return source.localized(language)


def list_npcs(language: str) -> list[dict[str, Any]]:
    with connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, name, role, profile FROM npcs ORDER BY id")
        rows = cur.fetchall()
    return [_profile(row, language).model_dump(include={"id", "name", "role"}) for row in rows]


def get_npc(npc_id: str, language: str) -> NpcProfile | None:
    with connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, name, role, profile FROM npcs WHERE id = %s", (npc_id,))
        row = cur.fetchone()
    return _profile(row, language) if row else None


def create_conversation(npc_id: str, language: str) -> str:
    conversation_id = str(uuid.uuid4())
    with connection() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO conversations (id, npc_id, language) VALUES (%s, %s, %s)", (conversation_id, npc_id, language)
        )
    return conversation_id


def get_conversation_npc(conversation_id: str) -> NpcProfile | None:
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
    return _profile(row, row["language"]) if row else None


def add_message(conversation_id: str, speaker: Speaker, text: str) -> Message:
    with connection() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO messages (conversation_id, speaker, text) VALUES (%s, %s, %s)",
            (conversation_id, speaker, text),
        )
        cur.execute("SELECT id, speaker, text, created_at FROM messages WHERE id = %s", (cur.lastrowid,))
        return Message(**cur.fetchone())


def get_npc_message(message_id: int) -> tuple[Message, NpcProfile] | None:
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
        return None
    message = Message(id=row["id"], speaker=row["speaker"], text=row["text"], created_at=row["created_at"])
    npc_row = {"id": row["npc_id"], "name": row["name"], "role": row["role"], "profile": row["profile"]}
    return message, _profile(npc_row, row["language"])


def list_messages(conversation_id: str) -> list[Message]:
    with connection() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT id, speaker, text, created_at FROM messages WHERE conversation_id = %s ORDER BY id",
            (conversation_id,),
        )
        return [Message(**row) for row in cur.fetchall()]
