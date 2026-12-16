"use client"

import { createContext, useContext } from "react"

/**
 * The ERP's time zone (e.g. Africa/Nairobi), set once in the portal layout. Times are shown in it on the server
 * and in the browser alike, so they match what JPL sees in Desk and React never sees two different texts.
 */
const TimeZoneContext = createContext<string | null>(null)

export function TimeZoneProvider({ value, children }: { value: string | null; children: React.ReactNode }) {
  return <TimeZoneContext value={value}>{children}</TimeZoneContext>
}

export function useTimeZone() {
  return useContext(TimeZoneContext)
}
