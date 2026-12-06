"""Loads authored NPC content from data/npcs.json into the database.

The JSON file is the source of truth for NPCs, so it is upserted on every
start (with all its translations; the language is picked when an NPC is read):
edit the file and the backend reloads. NPCs removed from the file are removed
from the database too.
"""

import json
import logging
from pathlib import Path

from . import repository
from .i18n import LANGUAGES
from .responders import RESPONDERS
from .schemas import NpcSource

log = logging.getLogger(__name__)

SEED_FILE = Path(__file__).parent / "data" / "npcs.json"


def seed_npcs() -> int:
    payload = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    # Fail fast on broken content (including a language we cannot speak).
    npcs = [NpcSource.model_validate(raw) for raw in payload["npcs"]]
    for npc in npcs:
        unknown = [lang for lang in npc.translations if lang not in LANGUAGES]
        if unknown:
            raise ValueError(f"NPC '{npc.id}' has translations for unsupported languages: {', '.join(unknown)}")
    for npc in npcs:
        if npc.responder and npc.responder not in RESPONDERS:
            raise ValueError(f"NPC '{npc.id}' has unknown responder '{npc.responder}' (known: {', '.join(RESPONDERS)})")
    for npc in npcs:
        repository.upsert_npc(npc)
    repository.delete_npcs_except([n.id for n in npcs])
    log.info("Seeded %d NPCs from %s", len(npcs), SEED_FILE.name)
    return len(npcs)
