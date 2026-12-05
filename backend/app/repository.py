"""Data access for NPCs, conversations and messages."""

import json
import uuid
from typing import Any

from .db import connection
from .schemas import Message, NpcProfile, Speaker


def upsert_npc(npc: NpcProfile) -> None:
    profile = npc.model_dump(exclude={"id", "name", "role"})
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


def _profile(row: dict[str, Any]) -> NpcProfile:
    return NpcProfile(id=row["id"], name=row["name"], role=row["role"], **json.loads(row["profile"] or "{}"))


def list_npcs() -> list[dict[str, Any]]:
    with connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, name, role FROM npcs ORDER BY id")
        return list(cur.fetchall())


def get_npc(npc_id: str) -> NpcProfile | None:
    with connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT id, name, role, profile FROM npcs WHERE id = %s", (npc_id,))
        row = cur.fetchone()
    return _profile(row) if row else None


def create_conversation(npc_id: str) -> str:
    conversation_id = str(uuid.uuid4())
    with connection() as conn, conn.cursor() as cur:
        cur.execute("INSERT INTO conversations (id, npc_id) VALUES (%s, %s)", (conversation_id, npc_id))
    return conversation_id


def get_conversation_npc(conversation_id: str) -> NpcProfile | None:
    with connection() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT n.id, n.name, n.role, n.profile
            FROM conversations c JOIN npcs n ON n.id = c.npc_id
            WHERE c.id = %s
            """,
            (conversation_id,),
        )
        row = cur.fetchone()
    return _profile(row) if row else None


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
            SELECT m.id, m.speaker, m.text, m.created_at, n.id AS npc_id, n.name, n.role, n.profile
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
    return message, _profile({"id": row["npc_id"], "name": row["name"], "role": row["role"], "profile": row["profile"]})


def list_messages(conversation_id: str) -> list[Message]:
    with connection() as conn, conn.cursor() as cur:
        cur.execute(
            "SELECT id, speaker, text, created_at FROM messages WHERE conversation_id = %s ORDER BY id",
            (conversation_id,),
        )
        return [Message(**row) for row in cur.fetchall()]
