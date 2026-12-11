import { formatDistanceToNowStrict, parseISO } from "date-fns"
import { AlertTriangle } from "@/components/icons"
import type { FuelCardStatus } from "@/lib/integrations/fuel-card-partner"

/** Shown across the portal while JPL has taken the fuel card offline (wallet balance too low to authorise fuelings). */
export function FuelCardOfflineBanner({ status }: { status: FuelCardStatus }) {
  if (!status.offline) return null
  return (
    <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-[#EB2239]/30 bg-[#EB2239]/5 px-4 py-3 text-sm text-[#8F1020]">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-semibold">Fuel card is offline{status.since ? ` (${formatDistanceToNowStrict(parseISO(status.since), { addSuffix: true })})` : ""}</p>
        <p className="mt-0.5">
          {status.reason || "The wallet balance is too low to authorise fuelings."} Stations cannot dispense on the fuel card until JPL
          deposits funds and the wallet is credited; it comes back online by itself.
        </p>
      </div>
    </div>
  )
}
