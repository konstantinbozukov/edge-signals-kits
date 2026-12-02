"""Cap paid JSON response bodies for Python buyer clients."""

from __future__ import annotations

import json
from typing import Any

MAX_RESPONSE_BYTES = 64 * 1024


class ResponseTooLargeError(ValueError):
    def __init__(self, max_bytes: int = MAX_RESPONSE_BYTES) -> None:
        super().__init__(f"Response body exceeds {max_bytes} bytes")


async def read_response_json_limited_async(
    response: Any,
    max_bytes: int = MAX_RESPONSE_BYTES,
) -> Any:
    if hasattr(response, "aiter_bytes"):

        async def _read() -> bytes:
            total = 0
            chunks: list[bytes] = []
            async for chunk in response.aiter_bytes():
                total += len(chunk)
                if total > max_bytes:
                    raise ResponseTooLargeError(max_bytes)
                chunks.append(chunk)
            return b"".join(chunks)

        return json.loads((await _read()).decode())

    return read_response_json_limited(response, max_bytes=max_bytes)


def read_response_json_limited(
    response: Any,
    max_bytes: int = MAX_RESPONSE_BYTES,
) -> Any:
    if hasattr(response, "iter_bytes"):
        total = 0
        chunks: list[bytes] = []
        for chunk in response.iter_bytes():
            total += len(chunk)
            if total > max_bytes:
                raise ResponseTooLargeError(max_bytes)
            chunks.append(chunk)
        return json.loads(b"".join(chunks).decode())

    content = getattr(response, "content", None)
    if content is not None:
        if len(content) > max_bytes:
            raise ResponseTooLargeError(max_bytes)
        if isinstance(content, (bytes, bytearray)):
            return json.loads(content.decode())
        return json.loads(content)

    if hasattr(response, "json"):
        data = response.json()
        encoded = json.dumps(data).encode()
        if len(encoded) > max_bytes:
            raise ResponseTooLargeError(max_bytes)
        return data

    raise TypeError("response must support iter_bytes, .content, or .json()")