import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { writeAuditLog } from "@/lib/audit/log"
import { hasPermission, type Permission } from "@/lib/rbac/roles"
import { toCsv } from "@/lib/export/csv"
import { getOmcStatement, listAuditLog, listFuelings } from "@/lib/integrations/fuel-card-partner"
import { toAuditParams, type AuditFilters } from "@/lib/data/audit-log"

const PERMISSIONS: Record<string, Permission[]> = {
  "audit-log": ["audit-log:view"],
  fuelings: ["fuelings:view"],
  statement: ["statement:view"],
}

const MAX_ROWS = 10_000

export async function GET(request: Request, { params }: { params: Promise<{ dataset: string }> }) {
  const { dataset } = await params
  const session = await auth()
  const required = PERMISSIONS[dataset]
  if (!session?.user) return new NextResponse("Unauthorised", { status: 401 })
  if (!required || !hasPermission(session.user.roles, required)) return new NextResponse("Forbidden", { status: 403 })

  const q = Object.fromEntries(new URL(request.url).searchParams)
  let rows: Record<string, unknown>[]
  try {
    rows = await exportRows(dataset, session.user.email ?? "", q)
  } catch (error) {
    return new NextResponse(error instanceof Error ? error.message : "Export failed", { status: 502 })
  }

  await writeAuditLog({ userId: session.user.id, role: session.user.roles[0], action: "EXPORT", entityType: dataset, newValues: { rows: rows.length, filters: q }, result: "SUCCESS" })

  const filename = `galana-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`
  return new NextResponse("\uFEFF" + (toCsv(rows) || "no_data"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  })
}

async function exportRows(dataset: string, actor: string, q: Record<string, string>): Promise<Record<string, unknown>[]> {
  if (dataset === "fuelings") {
    const status = q.status === "open" || q.status === "completed" ? q.status : undefined
    const rows = await listFuelings(actor, { status, fromDate: q.from, toDate: q.to })
    return rows.map((f) => ({
      fueling: f.name, status: f.workflow_state, started_on: f.started_on ?? "", completed_on: f.completed_on ?? "",
      station: f.station_name ?? f.station, vehicle: f.vehicle_number ?? "", customer: f.customer ?? "", customer_kind: f.customer_kind ?? "",
      fuel_type: f.fuel_type ?? "", litres: f.dispensed_volume ?? "", unit_price: f.unit_price ?? "", amount: f.dispensed_amount ?? "",
      agreed_amount: f.agreed_amount ?? "", fms_reference: f.fms_reference ?? "", etims_reference: f.etims_reference ?? "",
      attendant: f.attendant ?? "", ticket: f.ticket ?? "",
    }))
  }
  if (dataset === "statement") {
    const s = await getOmcStatement(actor, { fromDate: q.from, toDate: q.to })
    return [
      { date: q.from ?? "", type: "Opening balance", reference: "", description: "", credit: "", debit: "", balance: s.opening },
      ...s.lines.map((l) => ({ date: l.date ?? "", type: l.type, reference: l.reference, description: l.description, credit: l.credit || "", debit: l.debit || "", balance: l.balance })),
    ]
  }
  const data = await listAuditLog({ ...toAuditParams(q as AuditFilters), page: 0, pageSize: MAX_ROWS })
  return data.rows.map((r) => ({
    timestamp: r.createdAt, user: r.user?.name ?? "System", email: r.user?.email ?? "", role: r.role ?? "", action: r.action,
    entity_type: r.entityType, entity_id: r.entityId ?? "", old_values: r.oldValues, new_values: r.newValues,
    ip_address: r.ipAddress ?? "", device: r.device ?? "", result: r.result, failure_reason: r.failureReason ?? "",
  }))
}
