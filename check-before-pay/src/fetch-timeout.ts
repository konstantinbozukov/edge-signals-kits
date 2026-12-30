/** Merge an optional parent abort with a wall-clock timeout (aborts in-flight fetch + body reads). */

export interface TimeoutHandle {
  signal: AbortSignal;
  dispose: () => void;
}

function abortTimeout(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  controller.signal.addEventListener(
    "abort",
    () => clearTimeout(timer),
    { once: true },
  );
  return controller.signal;
}

export function mergeTimeoutSignal(
  timeoutMs: number,
  parent?: AbortSignal,
): TimeoutHandle {
  const timeoutSig = abortTimeout(timeoutMs);
  if (!parent) {
    return { signal: timeoutSig, dispose: () => {} };
  }
  if (parent.aborted) {
    return { signal: parent, dispose: () => {} };
  }
  if (typeof AbortSignal.any === "function") {
    return {
      signal: AbortSignal.any([parent, timeoutSig]),
      dispose: () => {},
    };
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  parent.addEventListener("abort", onAbort);
  timeoutSig.addEventListener("abort", onAbort);
  return {
    signal: controller.signal,
    dispose: () => {
      parent.removeEventListener("abort", onAbort);
      timeoutSig.removeEventListener("abort", onAbort);
    },
  };
}

export function timeoutErrorMessage(timeoutMs: number, label: string): string {
  return `Timed out after ${timeoutMs}ms (${label})`;
}

export function isAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "AbortError" || /aborted|timeout/i.test(err.message);
}