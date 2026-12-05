"""Turns OpenAI SDK exceptions into ResponderError codes the client understands."""

import logging

import openai

from .responders import ResponderError

log = logging.getLogger(__name__)


def to_responder_error(exc: Exception, model: str) -> ResponderError:
    if isinstance(exc, openai.AuthenticationError):
        log.error("OpenAI rejected the API key: %s", exc)
        return ResponderError("ai_auth", "OpenAI rejected the API key")
    if isinstance(exc, openai.RateLimitError):
        log.warning("OpenAI rate limit / quota: %s", exc)
        return ResponderError("ai_rate_limited", "OpenAI rate limit or quota reached")
    if isinstance(exc, openai.APITimeoutError):
        return ResponderError("ai_timeout", "OpenAI took too long to answer")
    if isinstance(exc, (openai.BadRequestError, openai.NotFoundError, openai.PermissionDeniedError)):
        log.error("OpenAI refused the request (model %s): %s", model, exc)
        return ResponderError("ai_config", f"OpenAI refused the request; check the model ({model})")
    log.warning("OpenAI request failed: %s", exc)
    return ResponderError("ai_unavailable", "OpenAI is not reachable right now")
