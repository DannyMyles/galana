import type { ActionResult } from "@/lib/actions/result"

/** The action's data, or an Error carrying the server's message (what the action would have thrown). */
export function unwrapResult<T>(result: ActionResult<T>): T {
  if (result.ok) return result.data
  throw new Error(result.error)
}

/** Wraps a server action so client code can await it and catch errors with their real message. */
export function clientAction<A extends unknown[], T>(action: (...args: A) => Promise<ActionResult<T>>) {
  return async (...args: A): Promise<T> => unwrapResult(await action(...args))
}

export function isActionResult(value: unknown): value is ActionResult<unknown> {
  return typeof value === "object" && value !== null && "ok" in value && typeof (value as { ok: unknown }).ok === "boolean"
}
