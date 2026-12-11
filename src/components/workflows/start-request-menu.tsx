"use client"

import { useRouter } from "next/navigation"
import { ChevronDownIcon, Plus } from "@/components/icons"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

/** "New request" menu: the workflows this user can start, from the ERP's catalog. */
export function StartRequestMenu({ workflows }: { workflows: { code: string; label: string; description: string }[] }) {
  const router = useRouter()
  if (!workflows.length) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1226AA] px-4 text-sm font-medium text-white shadow-sm outline-none transition-colors hover:bg-[#0E1F8C] focus-visible:ring-[3px] focus-visible:ring-[#1226AA]/40">
        <Plus className="size-4" /> New request <ChevronDownIcon className="size-4 opacity-80" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Start a request</DropdownMenuLabel>
          {workflows.map((w) => (
            <DropdownMenuItem key={w.code} onClick={() => router.push(`/workflows/new/${w.code}`)} className="flex-col items-start gap-0.5 py-2.5">
              <span className="text-sm font-medium">{w.label}</span>
              <span className="line-clamp-2 text-xs text-muted-foreground">{w.description}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
