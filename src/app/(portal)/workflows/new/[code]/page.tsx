import { notFound, redirect } from "next/navigation"
import { PageHeader } from "@/components/shared/page-header"
import { StartWorkflowForm } from "@/components/workflows/start-workflow-form"
import { requirePermission } from "@/lib/rbac/guard"
import { getCreateLinks, getWorkflowLinkOptions } from "@/lib/data/workflows"
import { getWorkflowCatalog } from "@/lib/integrations/fuel-card-partner"
import { routeParam } from "@/lib/route-param"

export const dynamic = "force-dynamic"

export default async function StartWorkflowPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePermission("workflows:view")
  const code = routeParam((await params).code)
  const [catalog, links] = await Promise.all([getWorkflowCatalog(user.email as string), getWorkflowLinkOptions()])
  const definition = catalog.find((w) => w.code === code)
  if (!definition) notFound()
  if (!definition.canCreate) redirect("/workflows")

  // Prefill from the query string (e.g. ?station=SW001 from the stations list), only for fields the form has.
  const createLinks = await getCreateLinks(user.email as string, definition.createFields)
  const raw = await searchParams
  const prefill = Object.fromEntries(definition.createFields.filter((f) => raw[f.fieldname]).map((f) => [f.fieldname, raw[f.fieldname]]))

  return (
    <div>
      <PageHeader title={`New ${definition.label} request`} />
      <StartWorkflowForm definition={definition} links={links} prefill={prefill} createLinks={createLinks} />
    </div>
  )
}
