/**
 * The ERP (Frappe) sends Date/Datetime values without a zone ("2026-12-18 11:22:25.377804"): they are wall-clock
 * times in the ERP's own time zone (System Settings). JavaScript reads such a string in whatever zone the code
 * runs in, UTC on the portal's servers and East Africa in the browser, so the same value showed as 14:22 on the
 * server and 11:22 in the browser. These helpers read them in the ERP's zone instead, everywhere.
 */

const NAIVE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/

/** [year, month, day, hour, minute, second] of a zone-less ERP datetime, or null if it carries a zone / isn't one. */
export function naiveParts(value: string): number[] | null {
  const m = NAIVE.exec(value.trim())
  return m ? [1, 2, 3, 4, 5, 6].map((i) => Number(m[i] ?? 0)) : null
}

/** The wall-clock fields of `date` in `timeZone`, as milliseconds of the same fields read as UTC. */
function wallAsUtc(date: Date, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(date).map((x) => [x.type, x.value]),
  )
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second))
}

/** The moment an ERP value names: zone-less values are read in the ERP's time zone; ISO values with a zone as written. */
export function erpInstant(value: string | Date, timeZone: string | null): Date {
  if (value instanceof Date) return value
  const parts = naiveParts(value)
  if (!parts) return new Date(value)
  const [y, mo, d, h, mi, s] = parts
  const guess = Date.UTC(y, mo - 1, d, h, mi, s)
  if (!timeZone) return new Date(guess)
  try {
    // Shift by the zone's offset at that moment (twice, in case the offset itself changes there).
    let at = guess - (wallAsUtc(new Date(guess), timeZone) - guess)
    at = guess - (wallAsUtc(new Date(at), timeZone) - at)
    return new Date(at)
  } catch {
    return new Date(guess)
  }
}
