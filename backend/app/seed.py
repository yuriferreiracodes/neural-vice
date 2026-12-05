"""Loads authored NPC content from data/npcs.json into the database.

The JSON file is the source of truth for NPCs, so it is upserted on every
start, in the language set by GAME_LANGUAGE: edit the file (or the language) and
restart the backend. NPCs removed from the file are removed from the database too.
"""

import json
import logging
from pathlib import Path

from . import repository
from .config import settings
from .responders import RESPONDERS
from .schemas import NpcSource

log = logging.getLogger(__name__)

SEED_FILE = Path(__file__).parent / "data" / "npcs.json"


def seed_npcs() -> int:
    payload = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    # Fail fast on broken content; store each NPC in the configured language.
    npcs = [NpcSource.model_validate(raw).localized(settings.game_language) for raw in payload["npcs"]]
    for npc in npcs:
        if npc.responder and npc.responder not in RESPONDERS:
            raise ValueError(f"NPC '{npc.id}' has unknown responder '{npc.responder}' (known: {', '.join(RESPONDERS)})")
    for npc in npcs:
        repository.upsert_npc(npc)
    repository.delete_npcs_except([n.id for n in npcs])
    log.info("Seeded %d NPCs from %s (language %s)", len(npcs), SEED_FILE.name, settings.game_language)
    return len(npcs)
