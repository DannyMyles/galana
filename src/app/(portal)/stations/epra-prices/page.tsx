import { PageHeader } from "@/components/shared/page-header"
import { StationsSubNav } from "@/components/stations/stations-subnav"
import { AddEpraPriceDialog } from "@/components/stations/add-epra-price-dialog"
import { BulkUploadDialog } from "@/components/shared/bulk-upload-dialog"
import { bulkUploadEpraPrices } from "@/app/(portal)/stations/epra-prices/actions"
import { requirePermission } from "@/lib/rbac/guard"
import { EpraPricesTable } from "@/components/stations/epra-prices-table"
import { getEpraPrices } from "@/lib/data/epra-prices"
import { getFuelProductsForSelect } from "@/lib/data/stations"
import { getWorkflowForDoctype, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"

export default async function EpraPricesPage() {
  const user = await requirePermission(["stations:monitor", "epra-prices:manage"])
  const [prices, products, epraWorkflow] = await Promise.all([
    getEpraPrices(),
    getFuelProductsForSelect(),
    getWorkflowForDoctype(user.email as string, WORKFLOW_DOCTYPES.epraUpdate),
  ])
  // Sample rows from the real product list; a blank region means a national price.
  const template = ["region,product,price,effectiveFrom", ...products.slice(0, 2).map((p) => `,${p.name},,`)].join("\n") + "\n"

  return (
    <div>
      <PageHeader
        title="EPRA Prices"
        actions={
          // Submitting prices starts Frappe's EPRA Prices Update: its start roles decide who sees these.
          epraWorkflow?.canCreate ? (
            <>
              <BulkUploadDialog
                title="Bulk upload EPRA prices"
                templateName="epra-prices-template.csv"
                template={template}
                onUpload={bulkUploadEpraPrices}
              />
              <AddEpraPriceDialog products={products} />
            </>
          ) : undefined
        }
      />
      <StationsSubNav />
      <EpraPricesTable prices={prices} workflowCode={epraWorkflow?.code ?? null} />
    </div>
  )
}
