"use client"

import { SubNav } from "@/components/shared/sub-nav"
import { STATIONS_TABS } from "@/lib/nav/portal-nav"

export function StationsSubNav() {
  return <SubNav tabs={STATIONS_TABS} />
}
