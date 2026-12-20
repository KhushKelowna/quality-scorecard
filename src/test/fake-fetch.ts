/** A fetch that answers from a map of URL to body, and records what was asked. Never touches the network. */
import type { Fetch } from "../collect/http.ts";

export interface FakeFetch extends Fetch {
  calls: { url: string; headers: Record<string, string> }[];
}

export function fakeFetch(routes: Record<string, unknown>, failing: Record<string, number> = {}): FakeFetch {
  const calls: FakeFetch["calls"] = [];
  const fn = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, headers: init?.headers ?? {} });
    const status = failing[url];
    if (status !== undefined) return { ok: false, status, text: async () => "" };
    if (!(url in routes)) return { ok: false, status: 404, text: async () => "" };
    const body = routes[url];
    return { ok: true, status: 200, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) };
  };
  return Object.assign(fn, { calls });
}

/** A copy of the routes without one URL, so that URL answers 404. */
export function without(routes: Record<string, unknown>, url: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(routes).filter(([key]) => key !== url));
}
