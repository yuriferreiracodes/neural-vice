"""NPCs: the authored characters, read in the language they speak."""

import json
from typing import Any

from ..config import settings
from ..db import connection
from ..schemas import NpcProfile, NpcSource, NpcSummary
from . import NotFoundError


def npc_from_row(row: dict[str, Any], language: str) -> NpcProfile:
    """An `npcs` row (id, name, role, profile) as the NPC speaks in `language`."""
    return NpcSource(id=row["id"], name=row["name"], role=row["role"], **json.loads(row["profile"] or "{}")).localized(language)


class NpcService:
    def all(self, language: str | None = None) -> list[NpcSummary]:
        language = language or settings.game_language
        with connection() as conn, conn.cursor() as cur:
            cur.execute("SELECT id, name, role, profile FROM npcs ORDER BY id")
            rows = cur.fetchall()
        return [NpcSummary.model_validate(npc_from_row(row, language).model_dump()) for row in rows]

    def get(self, npc_id: str, language: str | None = None) -> NpcProfile:
        """The NPC in `language` (default: GAME_LANGUAGE). NotFoundError if there is none."""
        language = language or settings.game_language
        with connection() as conn, conn.cursor() as cur:
            cur.execute("SELECT id, name, role, profile FROM npcs WHERE id = %s", (npc_id,))
            row = cur.fetchone()
        if row is None:
            raise NotFoundError(f"Unknown NPC '{npc_id}'")
        return npc_from_row(row, language)

    def sync(self, npcs: list[NpcSource]) -> None:
        """Make the database hold exactly these NPCs. Each is stored in every language
        (role in English, translations inside the profile); the language is picked when it
        is read. NPCs not in the list are deleted, with their conversations."""
        with connection() as conn, conn.cursor() as cur:
            for npc in npcs:
                profile = npc.model_dump(exclude={"id", "name", "role", "language"})
                cur.execute(
                    """
                    INSERT INTO npcs (id, name, role, profile)
                    VALUES (%s, %s, %s, %s) AS new
                    ON DUPLICATE KEY UPDATE name = new.name, role = new.role, profile = new.profile
                    """,
                    (npc.id, npc.name, npc.role, json.dumps(profile, ensure_ascii=False)),
                )
            keep = [npc.id for npc in npcs]
            if keep:
                cur.execute(f"DELETE FROM npcs WHERE id NOT IN ({', '.join(['%s'] * len(keep))})", keep)
            else:
                cur.execute("DELETE FROM npcs")
