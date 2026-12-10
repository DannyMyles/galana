import { PageHeader } from "@/components/shared/page-header"
import { WorkflowList } from "@/components/workflows/workflow-list"
import { requirePermission } from "@/lib/rbac/guard"
import { listWorkflowRequests } from "@/lib/integrations/fuel-card-partner"
import { getWorkflowForDoctype, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"

export const dynamic = "force-dynamic"

/** Wallet top-ups waiting on you, from the wallet-deposit workflow in Frappe. Decisions are taken on each request's page. */
export default async function ApprovalsPage() {
  const user = await requirePermission(["wallet:view"])
  const actor = user.email as string
  const workflow = await getWorkflowForDoctype(actor, WORKFLOW_DOCTYPES.walletDeposit)
  const rows = workflow ? await listWorkflowRequests(actor, { code: workflow.code, scope: "tasks" }) : []
  return (
    <div>
      <PageHeader title="Top-up tasks" description="Wallet top-ups waiting for your step. You cannot decide a request you made yourself." />
      <WorkflowList rows={rows} emptyTitle="Nothing waiting for you" emptyDescription="Top-ups appear here when they reach a step your role acts on." />
    </div>
  )
}
