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
      {customers.length ? (
        <TopUpRequestForm customers={customers} />
      ) : (
        // Top-ups are for the customers Galana serves (Galana Settings › Galana Customers in the JPL ERP).
        <p className="rounded-xl border border-[#E4E7F2] bg-white p-5 text-sm text-[#3B3E63] sm:max-w-xl">
          No customers are set up for Galana yet, so a top-up cannot be requested. JPL adds them in the ERP under Galana Settings › Galana Customers.
        </p>
      )}
    </div>
  )
}
