/** The only network access: an injectable fetch (REQ-SNAP-003). */
export type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

export class HttpError extends Error {
  constructor(
    readonly url: string,
    readonly status: number,
  ) {
    super(`GET ${url} returned ${status}`);
  }
}

/** Turns any error into a short reason for a "not collected" fact. */
export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
