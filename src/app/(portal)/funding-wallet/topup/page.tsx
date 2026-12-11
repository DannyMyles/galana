import { PageHeader } from "@/components/shared/page-header"
import { TopUpRequestForm } from "@/components/wallet/topup-request-form"
import { requirePermission } from "@/lib/rbac/guard"
import { listGalanaCustomerNames } from "@/lib/integrations/fuel-card-partner"

export default async function NewTopUpPage() {
  await requirePermission(["wallet:view"])
  const customers = await listGalanaCustomerNames()
  return (
    <div>
      <PageHeader title="New top-up request" />
      <TopUpRequestForm customers={customers} />
    </div>
  )
}
