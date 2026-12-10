"use client"

import Link from "next/link"
import type { ColumnDef } from "@tanstack/react-table"
import { DataTable } from "@/components/shared/data-table"
import { MoneyDisplay } from "@/components/shared/money-display"
import { DateDisplay } from "@/components/shared/date-time-display"
import { StatusBadge } from "@/components/shared/status-badge"
import type { EpraPriceListRow } from "@/lib/data/epra-prices"

const columns = (workflowCode: string | null): ColumnDef<EpraPriceListRow>[] => [
  { header: "Product", cell: ({ row }) => row.original.product.name },
  { header: "Region", cell: ({ row }) => row.original.region },
  {
    header: "Price per Litre",
    cell: ({ row }) => <MoneyDisplay amount={String(row.original.pricePerLitre)} />,
  },
  { header: "Effective From", cell: ({ row }) => <DateDisplay value={row.original.effectiveFrom} /> },
  {
    header: "Effective To",
    cell: ({ row }) =>
      row.original.effectiveTo ? <DateDisplay value={row.original.effectiveTo} /> : <StatusBadge status="ACTIVE" />,
  },
  {
    header: "Approved in",
    cell: ({ row }) =>
      row.original.priceUpdate && workflowCode ? (
        <Link href={`/workflows/${workflowCode}/${encodeURIComponent(row.original.priceUpdate)}`} className="text-[#1226AA] hover:underline">{row.original.priceUpdate}</Link>
      ) : (row.original.priceUpdate ?? "—"),
  },
]

export function EpraPricesTable({ prices, workflowCode = null }: { prices: EpraPriceListRow[]; workflowCode?: string | null }) {
  return (
    <DataTable
      columns={columns(workflowCode)}
      data={prices}
      emptyTitle="No prices configured"
      emptyDescription="Add the current EPRA price for each fuel product."
    />
  )
}
