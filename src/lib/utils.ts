export { cn } from "cn"

/** "PARTIALLY_REDEEMED" → "Partially redeemed" (for status codes shown to people). */
export function humanize(code: string): string {
  const words = code.replace(/_/g, " ").toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}
