const MAX_BYTES = 512_000;

export async function readResponseJsonLimited<T>(res: Response): Promise<T> {
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) {
    throw new Error(`Response body exceeds ${MAX_BYTES} bytes.`);
  }
  return JSON.parse(new TextDecoder().decode(buf)) as T;
}