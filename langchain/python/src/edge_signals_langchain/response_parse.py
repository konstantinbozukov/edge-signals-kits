from __future__ import annotations

from typing import Any, TypeVar

from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)


class ResponseParseError(Exception):
    """Paid JSON parsed from HTTP 200 but did not match the expected model."""

    def __init__(self, raw: Any, validation_errors: Any):
        self.raw = raw
        self.validation_errors = validation_errors
        super().__init__(f"Response validation failed: {validation_errors}")


def model_from_payload(model_cls: type[T], payload: Any) -> T:
    try:
        return model_cls.model_validate(payload)
    except ValidationError as exc:
        raise ResponseParseError(payload, exc.errors()) from exc