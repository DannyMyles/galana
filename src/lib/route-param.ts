/**
 * A dynamic route segment as the record's real id. Next passes segments still URL-encoded, so a name with a
 * space ("E2E Dealer Ltd" → "E2E%20Dealer%20Ltd") would otherwise not be found. A malformed one is kept as is.
 */
export function routeParam(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
