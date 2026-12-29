export const MAX_RESPONSE_BYTES = 64 * 1024;

export class ResponseTooLargeError extends Error {
  constructor(maxBytes: number) {
    super(`Response body exceeds ${maxBytes} bytes`);
    this.name = "ResponseTooLargeError";
  }
}

async function readTextLimited(
  res: Response,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<string> {
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException("Aborted", "AbortError");
  }

  if (!res.body) {
    const text = await res.text();
    if (text.length > maxBytes) {
      throw new ResponseTooLargeError(maxBytes);
    }
    return text;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  const onAbort = () => {
    void reader.cancel();
  };
  signal?.addEventListener("abort", onAbort);

  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel();
        throw signal.reason ?? new DOMException("Aborted", "AbortError");
      }
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ResponseTooLargeError(maxBytes);
      }
      chunks.push(value);
    }
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    throw err;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export async function readResponseTextLimited(
  res: Response,
  maxBytes = MAX_RESPONSE_BYTES,
  signal?: AbortSignal,
): Promise<string> {
  return readTextLimited(res, maxBytes, signal);
}

export async function readResponseJsonLimited<T = unknown>(
  res: Response,
  maxBytes = MAX_RESPONSE_BYTES,
  signal?: AbortSignal,
): Promise<T> {
  const text = await readTextLimited(res, maxBytes, signal);
  return JSON.parse(text) as T;
}