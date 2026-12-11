"use client"

import { Printer } from "@/components/icons"
import { Button } from "@/components/ui/button"

export function PrintButton({ label = "Print receipt" }: { label?: string }) {
  return (
    <Button variant="outline" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" />
      {label}
    </Button>
  )
}
