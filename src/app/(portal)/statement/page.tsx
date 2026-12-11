import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { FilterBar, DateFilter } from "@/components/shared/filters"
import { ExportButton } from "@/components/shared/export-button"
import { ErrorState } from "@/components/shared/error-state"
import { KpiCard } from "@/components/shared/kpi-card"
import { MiniTable } from "@/components/shared/mini-table"
import { MoneyDisplay } from "@/components/shared/money-display"
import { DateTimeDisplay } from "@/components/shared/date-time-display"
import { requirePermission } from "@/lib/rbac/guard"
import { getOmcStatement, type OmcStatement, type StatementLine } from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

function documentHref(line: StatementLine) {
  return line.type === "Fueling"
    ? `/workflows/STATION_FUELING/${encodeURIComponent(line.document)}`
    : `/workflows/OMC_WALLET_DEPOSIT/${encodeURIComponent(line.document)}`
}

export default async function StatementPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("statement:view")
  const raw = await searchParams
  let s: OmcStatement
  try {
    s = await getOmcStatement(user.email as string, { fromDate: raw.from, toDate: raw.to })
  } catch (error) {
    return (
      <div>
        <PageHeader title="Statement of Account" />
        <ErrorState title="Statement unavailable" description={error instanceof Error ? error.message : "The JPL ERP could not be reached."} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="Statement of Account"
        description="The OMC's account with JPL: confirmed wallet top-ups (credits) against completed fuelings at the agreed price (debits)."
        actions={<ExportButton dataset="statement" />}
      />
      <FilterBar>
        <DateFilter />
      </FilterBar>
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Opening balance" value={<MoneyDisplay amount={s.opening} />} />
        <KpiCard label="Top-ups" value={<MoneyDisplay amount={s.credits} />} iconTint="emerald" />
        <KpiCard label="Fuelings" value={<MoneyDisplay amount={s.debits} />} iconTint="red" />
        <KpiCard label="Closing balance" value={<MoneyDisplay amount={s.closing} />} />
      </div>
      <div className="rounded-xl border border-[#E4E7F2] bg-white p-4">
        <MiniTable<StatementLine>
          rows={s.lines}
          empty="No movements in this period."
          columns={[
            { header: "Date", cell: (l) => (l.date ? <DateTimeDisplay value={l.date} /> : "—") },
            { header: "Type", cell: (l) => l.type },
            {
              header: "Reference",
              cell: (l) => <Link href={documentHref(l)} className="font-semibold text-[#1226AA] hover:underline">{l.reference}</Link>,
            },
            { header: "Description", cell: (l) => l.description },
            { header: "Credit", cell: (l) => (l.credit ? <MoneyDisplay amount={l.credit} /> : ""), className: "text-right" },
            { header: "Debit", cell: (l) => (l.debit ? <MoneyDisplay amount={l.debit} /> : ""), className: "text-right" },
            { header: "Balance", cell: (l) => <MoneyDisplay amount={l.balance} />, className: "text-right" },
          ]}
        />
      </div>
    </div>
  )
}
