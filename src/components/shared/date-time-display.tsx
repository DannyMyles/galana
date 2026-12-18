"use client"

import { format } from "date-fns"
import { useTimeZone } from "@/components/shared/time-zone"
import { erpInstant, naiveParts } from "@/lib/erp-time"

/** The wall-clock time of `date` in `timeZone`, as a Date whose local fields hold it (for date-fns to format). */
function inZone(date: Date, timeZone: string | null): Date {
  if (!timeZone) return date
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", {
        timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
      }).formatToParts(date).map((p) => [p.type, p.value]),
    )
    return new Date(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
  } catch {
    return date
  }
}

export function DateTimeDisplay({
  value,
  formatStr = "dd MMM yyyy HH:mm",
}: {
  value: Date | string
  formatStr?: string
}) {
  const timeZone = useTimeZone()
  // A zone-less ERP value is already the ERP's wall-clock time: show its fields as written, so the server (UTC)
  // and the browser render the same text.
  const parts = typeof value === "string" ? naiveParts(value) : null
  if (parts) {
    const [y, mo, d, h, mi, s] = parts
    return <time dateTime={erpInstant(value as string, timeZone).toISOString()}>{format(new Date(y, mo - 1, d, h, mi, s), formatStr)}</time>
  }
  const date = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return <span>{String(value)}</span>
  return <time dateTime={date.toISOString()}>{format(inZone(date, timeZone), formatStr)}</time>
}

export function DateDisplay({ value }: { value: Date | string }) {
  // A plain date (2026-12-17) is a calendar day, not a moment: show it as written.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number)
    return <time dateTime={value}>{format(new Date(y, m - 1, d), "dd MMM yyyy")}</time>
  }
  return <DateTimeDisplay value={value} formatStr="dd MMM yyyy" />
}
