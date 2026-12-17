import { notFound, redirect } from "next/navigation"
import { requirePermission } from "@/lib/rbac/guard"
import { getWorkflowForDoctype, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"
import { routeParam } from "@/lib/route-param"

/** A top-up is a wallet-deposit workflow request; its page shows the JPL confirmation, timeline and actions. */
export default async function TopUpDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission(["wallet:view"])
  const id = routeParam((await params).id)
  const workflow = await getWorkflowForDoctype(user.email as string, WORKFLOW_DOCTYPES.walletDeposit)
  if (!workflow) notFound()
  redirect(`/workflows/${workflow.code}/${encodeURIComponent(id)}`)
}
