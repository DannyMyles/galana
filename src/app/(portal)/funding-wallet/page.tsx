import Link from "next/link"
import { auth } from "@/auth"
import { PageHeader } from "@/components/shared/page-header"
import { MiniTable } from "@/components/shared/mini-table"
import { MoneyDisplay } from "@/components/shared/money-display"
import { WaitingOnChip, WorkflowStateBadge } from "@/components/workflows/workflow-state-badge"
import { requirePermission } from "@/lib/rbac/guard"
import { listTopUps, listWorkflowRequests, type TopUpRow } from "@/lib/integrations/fuel-card-partner"
import { getWorkflowForDoctype, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"
import { toPlain } from "@/lib/serialize"

export const dynamic = "force-dynamic"

export default async function FundingWalletPage() {
  await requirePermission(["wallet:view"])
  const session = await auth()
  const actor = session!.user!.email as string
  const roles = (session?.user?.roles ?? []) as string[]
  const isMaker = roles.includes("FINANCE_MAKER") || roles.includes("SYSTEM_ADMIN")

  // A top-up is the wallet-deposit workflow in Frappe: states, lanes and who can act come from there.
  const workflow = await getWorkflowForDoctype(actor, WORKFLOW_DOCTYPES.walletDeposit)
  const [rows, tasks] = await Promise.all([
    listTopUps(actor).then(toPlain),
    workflow ? listWorkflowRequests(actor, { code: workflow.code, scope: "tasks" }).catch(() => []) : Promise.resolve([]),
  ])
  const yourTurn = new Set(tasks.map((t) => t.id))
  const stateOf = (status: string) => workflow?.states.find((s) => s.state === status)
  const href = (id: string) => (workflow ? `/workflows/${workflow.code}/${encodeURIComponent(id)}` : null)

  return (
    <div>
      <PageHeader
        title="Funding Wallet"
        description={workflow?.description ?? "Top-up requests for the prepaid fuel wallet."}
        actions={
          <div className="flex gap-2">
            {isMaker && <Link href="/funding-wallet/topup" className="rounded-lg bg-[#1226AA] px-4 py-2 text-sm font-medium text-white">New request</Link>}
            {yourTurn.size > 0 && <Link href="/funding-wallet/approvals" className="rounded-lg border px-4 py-2 text-sm font-medium">Your tasks ({yourTurn.size})</Link>}
          </div>
        }
      />
      <div className="rounded-xl border border-[#E4E7F2] bg-white p-4">
        <MiniTable<TopUpRow>
          rows={rows}
          empty="No top-up requests yet."
          columns={[
            {
              header: "Reference",
              cell: (r) => {
                const link = href(r.id)
                return link ? <Link href={link} className="font-semibold text-[#1226AA] hover:underline">{r.reference}</Link> : <span className="font-semibold">{r.reference}</span>
              },
            },
            { header: "Customer", cell: (r) => r.customer },
            { header: "Amount", cell: (r) => <MoneyDisplay amount={r.amount} /> },
            { header: "Requested by", cell: (r) => r.requestedBy ?? "—" },
            { header: "Requested", cell: (r) => (r.requestedAt ? r.requestedAt.slice(0, 16) : "—") },
            { header: "Status", cell: (r) => <WorkflowStateBadge state={r.status} style={stateOf(r.status)?.style} /> },
            {
              header: "Next",
              cell: (r) => {
                const link = href(r.id)
                if (yourTurn.has(r.id) && link) return <Link href={link} className="text-xs font-medium text-[#1226AA] hover:underline">Your turn: open</Link>
                const s = stateOf(r.status)
                return s ? <WaitingOnChip waitingOn={s.waitingOn} lane={s.lane} /> : <span className="text-xs text-muted-foreground">—</span>
              },
            },
          ]}
        />
      </div>
    </div>
  )
}
