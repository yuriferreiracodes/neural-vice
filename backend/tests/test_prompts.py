"""Prompt building: every AI NPC gets the shared rules plus its own story and personality."""

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.i18n import LANGUAGES
from app.prompts import build_system_prompt
from app.schemas import NpcProfile, NpcSource, Personality, Trait

NPCS_FILE = Path(__file__).parents[1] / "app" / "data" / "npcs.json"


def authored_npcs() -> list[NpcSource]:
    return [NpcSource.model_validate(raw) for raw in json.loads(NPCS_FILE.read_text(encoding="utf-8"))["npcs"]]


def make_npc(**overrides) -> NpcProfile:
    base = {"id": "tester", "name": "Sam Tester", "role": "a regular", "persona": "You test things.", "scripted_replies": ["Hi."]}
    return NpcProfile(**{**base, **overrides})


def section(prompt: str, title: str, next_title: str) -> str:
    return prompt.split(f"\n{title}\n", 1)[1].split(f"\n{next_title}\n", 1)[0]


@pytest.mark.parametrize("language", LANGUAGES)
def test_every_authored_npc_builds_a_prompt_with_its_personality(language):
    for source in authored_npcs():
        npc = source.localized(language)
        prompt = build_system_prompt(npc)
        assert prompt.startswith(f"You are {npc.name}, {npc.role}.")
        for trait in npc.personality.traits if npc.personality else []:
            assert f"- {trait.name}: {trait.behavior}\n" in section(prompt, "WHO YOU ARE", "THE SCENE")
        for rule in npc.personality.speaking_style if npc.personality else []:
            assert f"- {rule}\n" in section(prompt, "HOW YOU TALK", "STAY IN CHARACTER")


def test_npcs_the_ai_can_play_have_a_personality():
    # Only an NPC pinned to scripted lines can do without one.
    for source in authored_npcs():
        if source.responder != "scripted":
            assert source.personality is not None, source.id


def test_daisy_has_the_traits_from_her_brief():
    daisy = next(n for n in authored_npcs() if n.id == "daisy")
    assert daisy.responder is None  # played by the AI, no longer pinned to "Hey."
    assert [t.name for t in daisy.personality.traits] == [
        "Determined", "Ambitious", "Rebellious", "Confident", "Cunning", "Brave", "Resilient",
    ]


def test_shared_rules_belong_to_no_character():
    prompt = build_system_prompt(make_npc())
    assert "detective" not in prompt.lower()
    assert "Answer it the way Sam Tester would" in prompt


def test_without_a_personality_there_is_no_empty_section():
    prompt = build_system_prompt(make_npc())
    assert "YOUR PERSONALITY" not in prompt
    assert "\n\n\n" not in prompt


def test_personality_needs_at_least_one_trait():
    with pytest.raises(ValidationError):
        Personality(traits=[])
    with pytest.raises(ValidationError):
        Trait(name="Brave", behavior="")


def test_personality_survives_the_database_round_trip():
    # repository.upsert_npc stores everything but id/name/role as JSON; _profile reads it back.
    source = next(n for n in authored_npcs() if n.personality)
    stored = json.loads(json.dumps(source.model_dump(exclude={"id", "name", "role", "language"})))
    loaded = NpcSource(id=source.id, name=source.name, role=source.role, **stored).localized("en")
    assert loaded.personality == source.personality
