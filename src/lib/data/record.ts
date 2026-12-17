import { unstable_rethrow } from "next/navigation"

/**
 * Detail pages show "page not found" only when the record really does not exist (the ERP answers 404).
 * Any other failure (ERP unreachable, a permission or data problem) is shown with the ERP's reason, so a
 * problem is never disguised as a missing page.
 */
export function isMissing(error: unknown): boolean {
  const status = (error as { status?: number })?.status
  return status === 404
}

/** For `.catch(...)` on a record load: null (→ notFound) when missing, otherwise the error is passed on. */
export function missingOrThrow(error: unknown): null {
  if (isMissing(error)) return null
  throw error
}

/** Loads a page's record; a failure other than "not found" comes back as a message for the page to show. */
export async function loadRecord<T>(load: () => Promise<T>): Promise<{ data: T; error?: undefined } | { data?: undefined; error: string }> {
  try {
    return { data: await load() }
  } catch (error) {
    unstable_rethrow(error) // notFound() and redirects keep working
    console.error(error)
    return { error: error instanceof Error && error.message ? error.message : "The JPL ERP could not be reached." }
  }
}
