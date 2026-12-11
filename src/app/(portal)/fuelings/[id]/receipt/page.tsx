import Link from "next/link"
import { PageHeader } from "@/components/shared/page-header"
import { ErrorState } from "@/components/shared/error-state"
import { MoneyDisplay, LitresDisplay } from "@/components/shared/money-display"
import { DateTimeDisplay } from "@/components/shared/date-time-display"
import { PrintButton } from "@/components/fuelings/print-button"
import { requirePermission } from "@/lib/rbac/guard"
import { getFuelingReceipt, type FuelingRow } from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-6 py-1.5">
      <dt className="text-[#6A6C8C]">{label}</dt>
      <dd className="text-right font-medium text-[#0B0B33]">{children}</dd>
    </div>
  )
}

export default async function FuelingReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("fuelings:view")
  const { id } = await params
  const fuelingId = decodeURIComponent(id)
  let f: FuelingRow
  try {
    f = await getFuelingReceipt(user.email as string, fuelingId)
  } catch (error) {
    return (
      <div>
        <PageHeader title="Fueling receipt" />
        <ErrorState title="Receipt unavailable" description={error instanceof Error ? error.message : "The JPL ERP could not be reached."} />
      </div>
    )
  }

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title="Fueling receipt"
          description="The station's ETR reference for this fueling. The tax invoice itself is issued by the station's ETR (eTIMS)."
          actions={
            <>
              <Link href={`/workflows/STATION_FUELING/${encodeURIComponent(f.name)}`} className="text-sm font-medium text-[#1226AA] hover:underline">
                View steps
              </Link>
              <PrintButton />
            </>
          }
        />
      </div>
      <article className="mx-auto max-w-md rounded-2xl border border-[#E4E7F2] bg-white p-6 text-sm print:max-w-none print:border-0 print:p-0">
        <header className="border-b border-dashed border-[#D5D9EA] pb-4 text-center">
          <p className="text-lg font-semibold text-[#0B0B33]">{f.station_name ?? f.station}</p>
          <p className="text-[#6A6C8C]">Fuel card fueling</p>
          <p className="mt-2 font-mono text-xs text-[#6A6C8C]">{f.name}</p>
        </header>
        <dl className="divide-y divide-[#EEF0F8] py-3">
          <Line label="Date">{f.completed_on ? <DateTimeDisplay value={f.completed_on} /> : "—"}</Line>
          <Line label="Vehicle">{f.vehicle_number ?? "—"}</Line>
          <Line label="Customer">{f.customer ?? "—"}</Line>
          <Line label="Product">{f.fuel_type ?? "—"}</Line>
          <Line label="Litres">{f.dispensed_volume ? <LitresDisplay litres={f.dispensed_volume} /> : "—"}</Line>
          <Line label="Unit price">{f.unit_price ? <MoneyDisplay amount={f.unit_price} /> : "—"}</Line>
          <Line label="Amount">{f.dispensed_amount ? <MoneyDisplay amount={f.dispensed_amount} /> : "—"}</Line>
          <Line label="Attendant">{f.attendant ?? "—"}</Line>
          <Line label="Fuel card ticket">{f.ticket ?? "—"}</Line>
        </dl>
        <footer className="border-t border-dashed border-[#D5D9EA] pt-3">
          <dl>
            <Line label="FMS reference">{f.fms_reference ?? "—"}</Line>
            <Line label="eTIMS / ETR reference">{f.etims_reference ?? "—"}</Line>
            <Line label="Scanned ETR copy">{f.etr_copy ? "Attached" : "Not attached"}</Line>
          </dl>
        </footer>
      </article>
    </div>
  )
}
