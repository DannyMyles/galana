"use server"

import { runAction } from "@/lib/actions/result"
import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { parseCsv } from "@/lib/export/csv"
import { createEpraPriceSchema, type CreateEpraPriceInput } from "@/lib/validations/epra-price"
import { addEpraPrice, createWorkflowRequest, listFuelProducts } from "@/lib/integrations/fuel-card-partner"
import { getWorkflowForDoctype, WORKFLOW_DOCTYPES } from "@/lib/data/workflows"

class ActionError extends Error {}

/** Whoever may start Frappe's EPRA Prices Update workflow (its start roles) may submit prices. */
async function requireEpraManager() {
  const session = await auth()
  if (!session?.user?.email) throw new ActionError("Please sign in again.")
  const workflow = await getWorkflowForDoctype(session.user.email, WORKFLOW_DOCTYPES.epraUpdate)
  if (!workflow?.canCreate) throw new ActionError("You do not have permission to update EPRA prices.")
  return session.user
}

/** Submits a national price to the OMC Approver (EPRA Prices Update workflow); it applies once approved. */
async function createEpraPriceImpl(input: CreateEpraPriceInput) {
  const user = await requireEpraManager()
  const parsed = createEpraPriceSchema.safeParse(input)
  if (!parsed.success) throw new ActionError(parsed.error.issues[0]?.message ?? "Invalid price details.")

  try {
    await addEpraPrice(user.email as string, parsed.data.productId, parsed.data.pricePerLitre, parsed.data.effectiveFrom)
  } catch (error) {
    throw new ActionError(error instanceof Error && error.message ? error.message : "Could not save the price.")
  }
  revalidatePath("/stations/epra-prices")
}

/**
 * Rows sharing an effective date become one EPRA Prices Update request (regional prices), submitted
 * to the OMC Approver. `region` is optional; blank means National.
 */
async function bulkUploadEpraPricesImpl(csv: string) {
  const user = await requireEpraManager()
  const rows = parseCsv(csv)
  const header = (rows[0] ?? []).map((h) => h.trim())
  if (rows.length < 2 || !["product", "price", "effectiveFrom"].every((c) => header.includes(c))) {
    return { created: 0, errors: [{ line: 1, message: "Expected columns: region (optional), product, price, effectiveFrom (product is the fuel item name or code)." }] }
  }

  const products = await listFuelProducts()
  const errors: { line: number; message: string }[] = []
  const byDate = new Map<string, { lines: number[]; prices: { region: string; product: string; price_per_litre: number }[] }>()

  for (let i = 1; i < rows.length; i++) {
    const cells = Object.fromEntries(header.map((h, idx) => [h, rows[i][idx] ?? ""]))
    const line = i + 1
    const product = products.find((p) => p.code.toLowerCase() === cells.product.trim().toLowerCase() || p.name.toLowerCase() === cells.product.trim().toLowerCase())
    const price = Number(cells.price)
    const date = cells.effectiveFrom.trim()
    if (!product) { errors.push({ line, message: `Unknown product "${cells.product}"` }); continue }
    if (!(price > 0)) { errors.push({ line, message: `Invalid price "${cells.price}"` }); continue }
    if (Number.isNaN(new Date(date).getTime())) { errors.push({ line, message: `Invalid date "${cells.effectiveFrom}" (use YYYY-MM-DD)` }); continue }
    const group = byDate.get(date) ?? { lines: [], prices: [] }
    group.lines.push(line)
    // A blank region is a national price (the ERP's configured national label).
    group.prices.push({ region: (cells.region ?? "").trim(), product: product.id, price_per_litre: price })
    byDate.set(date, group)
  }

  const workflow = await getWorkflowForDoctype(user.email as string, WORKFLOW_DOCTYPES.epraUpdate)
  if (!workflow) return { created: 0, errors: [{ line: 1, message: "No EPRA price workflow is configured in the ERP." }] }
  let created = 0
  for (const [date, group] of byDate) {
    try {
      await createWorkflowRequest(user.email as string, workflow.code, { cycle: `From ${date}`, effective_from: date, prices: group.prices })
      created += group.prices.length
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not submit the prices"
      for (const line of group.lines) errors.push({ line, message })
    }
  }
  revalidatePath("/stations/epra-prices")
  revalidatePath("/workflows")
  return { created, errors }
}

// Exported actions return their error instead of throwing it (see src/lib/actions/result.ts).
export async function createEpraPrice(...args: Parameters<typeof createEpraPriceImpl>) {
  return runAction(() => createEpraPriceImpl(...args))
}

export async function bulkUploadEpraPrices(...args: Parameters<typeof bulkUploadEpraPricesImpl>) {
  return runAction(() => bulkUploadEpraPricesImpl(...args))
}
