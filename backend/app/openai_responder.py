"""NPC replies from an OpenAI chat model, through LangChain.

The chain is: system prompt (built from the NPC profile) + recent conversation
history + the player's new line -> chat model -> plain text.
"""

from collections.abc import AsyncIterator

import openai
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_openai import ChatOpenAI

from .config import settings
from .openai_errors import to_responder_error
from .prompts import build_system_prompt
from .responders import ResponderError
from .schemas import Message, NpcProfile

# Enough context for a bar conversation, while keeping every request small and cheap.
HISTORY_LIMIT = 20

PROMPT = ChatPromptTemplate.from_messages(
    [
        ("system", "{system}"),
        MessagesPlaceholder("history"),
        ("human", "{input}"),
    ]
)


def to_langchain(history: list[Message]) -> list[BaseMessage]:
    recent = history[-HISTORY_LIMIT:]
    return [HumanMessage(m.text) if m.speaker == "player" else AIMessage(m.text) for m in recent]


class OpenAIResponder:
    def __init__(self, llm=None):
        if llm is None:
            if not settings.openai_api_key:
                raise ResponderError("ai_not_configured", "OPENAI_API_KEY is not set")
            extra = {"reasoning_effort": settings.openai_reasoning_effort} if settings.openai_reasoning_effort else {}
            llm = ChatOpenAI(
                model=settings.openai_model,
                api_key=settings.openai_api_key,
                timeout=settings.openai_timeout,
                max_retries=1,
                # Room for the model's reasoning; the prompt keeps the visible reply short.
                max_tokens=600,
                **extra,
            )
        self.chain = PROMPT | llm | StrOutputParser()

    @staticmethod
    def _inputs(npc: NpcProfile, history: list[Message], player_text: str) -> dict:
        return {"system": build_system_prompt(npc), "history": to_langchain(history), "input": player_text}

    def reply(self, npc: NpcProfile, history: list[Message], player_text: str) -> str:
        try:
            text = self.chain.invoke(self._inputs(npc, history, player_text))
        except openai.OpenAIError as exc:
            raise to_responder_error(exc, settings.openai_model) from exc
        text = text.strip()
        if not text:
            raise ResponderError("ai_unavailable", "The model returned an empty reply")
        return text

    async def stream(self, npc: NpcProfile, history: list[Message], player_text: str) -> AsyncIterator[str]:
        """The reply as the model writes it. The caller checks that it is not empty."""
        try:
            async for piece in self.chain.astream(self._inputs(npc, history, player_text)):
                if piece:
                    yield piece
        except openai.OpenAIError as exc:
            raise to_responder_error(exc, settings.openai_model) from exc
