from typing import Annotated

from fastapi import APIRouter, Depends

from ..schemas import NpcSummary
from ..services.npcs import NpcService

router = APIRouter(prefix="/api")
Npcs = Annotated[NpcService, Depends()]


@router.get("/npcs", response_model=list[NpcSummary])
def list_npcs(npcs: Npcs):
    return npcs.all()


@router.get("/npcs/{npc_id}", response_model=NpcSummary)
def get_npc(npc_id: str, npcs: Npcs):
    return npcs.get(npc_id)
