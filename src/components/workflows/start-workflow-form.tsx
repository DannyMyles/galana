"use client"

import { clientAction } from "@/lib/actions/client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { LoadingButton } from "@/components/shared/loading-button"
import { CreateLinksContext, initialValues, missingRequired, toPayload, visibleFields, WorkflowFields, type FieldValues } from "@/components/workflows/workflow-fields"
import { startWorkflowRequest as startWorkflowRequestServer } from "@/app/(portal)/workflows/actions"
import type { WorkflowDefinition } from "@/lib/integrations/fuel-card-partner"
import type { CreateLinks, LinkOptions } from "@/lib/data/workflows"

// Server actions return their error (production hides thrown messages); these throw it again here.
const startWorkflowRequest = clientAction(startWorkflowRequestServer)

export function StartWorkflowForm({ definition, links, prefill, createLinks = {} }: { definition: WorkflowDefinition; links: LinkOptions; prefill: Record<string, unknown>; createLinks?: CreateLinks }) {
  const router = useRouter()
  const fields = definition.createFields
  const [values, setValues] = useState<FieldValues>(() => initialValues(fields, prefill))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    setError(null)
    const visible = visibleFields(fields, values)
    const missing = missingRequired(visible, values)
    if (missing) return setError(missing)
    setBusy(true)
    try {
      const r = await startWorkflowRequest(definition.code, toPayload(visible, values))
      toast.success(`${definition.label} ${r.id} submitted: ${r.state}.`)
      router.push(`/workflows/${definition.code}/${encodeURIComponent(r.id)}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit the request.")
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-[#EEF0F8] bg-white p-6 shadow-[0_2px_12px_rgba(18,38,170,0.04)]">
      <CreateLinksContext value={createLinks}>
        <WorkflowFields fields={fields} values={values} onChange={setValues} links={links} />
      </CreateLinksContext>
      {error && <p className="mt-4 rounded-xl bg-[#EB2239]/10 px-4 py-2.5 text-sm text-[#D01A2F]">{error}</p>}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.back()}>Cancel</Button>
        <LoadingButton loading={busy} loadingText="Submitting…" onClick={submit}>Submit for approval</LoadingButton>
      </div>
    </div>
  )
}
