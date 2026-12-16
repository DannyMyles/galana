import { unstable_rethrow } from "next/navigation"

/**
 * What a server action returns instead of throwing. In a production build Next.js replaces the message of an
 * error thrown by a server action with a generic one (React error #441), so users would never see why the
 * ERP refused something. Returning the message keeps it; clientAction() (./client) turns it back into an error.
 */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** Runs a server action's body; Next.js redirect()/notFound() still work. */
export async function runAction<T>(body: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await body() }
  } catch (error) {
    unstable_rethrow(error)
    // Also in the server logs (e.g. Vercel), with the stack.
    console.error(error)
    return { ok: false, error: error instanceof Error && error.message ? error.message : "Something went wrong. Please try again." }
  }
}
