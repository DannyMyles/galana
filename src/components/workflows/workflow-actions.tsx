"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { LoadingButton } from "@/components/shared/loading-button"
import { initialValues, missingRequired, toPayload, visibleFields, WorkflowFields, type FieldValues } from "@/components/workflows/workflow-fields"
import { sendWorkflowOtp, takeWorkflowAction } from "@/app/(portal)/workflows/actions"
import type { WorkflowAction, WorkflowCode } from "@/lib/integrations/fuel-card-partner"
import type { LinkOptions } from "@/lib/data/workflows"

// The ERP says which actions send a request back or stop it (red) and which move it forward (blue).
const isNegative = (a: WorkflowAction) => a.direction === "back"
const POSITIVE_CLASS = "bg-[#1226AA] text-white hover:bg-[#0E1F8C]"
const NEGATIVE_CLASS = "border-[#EB2239]/40 text-[#D01A2F] hover:bg-[#EB2239]/[0.06] hover:text-[#D01A2F]"

function ActionDialog({ code, id, action, data, links, onClose }: { code: WorkflowCode; id: string; action: WorkflowAction; data: Record<string, unknown>; links: LinkOptions; onClose: () => void }) {
  const router = useRouter()
  const [values, setValues] = useState<FieldValues>(() => initialValues(action.inputs, data))
  const [comment, setComment] = useState("")
  const [otp, setOtp] = useState("")
  const [otpInfo, setOtpInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sending, setSending] = useState(false)

  async function sendCode() {
    setSending(true)
    setError(null)
    try {
      const r = await sendWorkflowOtp(code, id, action.action)
      setOtpInfo(`Code sent${r.sms ? " by SMS and email" : " by email"}; valid for ${r.expiresInMinutes} minutes.${r.testCode ? ` Test site code: ${r.testCode}` : ""}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send the code.")
    } finally {
      setSending(false)
    }
  }

  async function submit() {
    setError(null)
    const visible = visibleFields(action.inputs, values)
    const missing = missingRequired(visible, values)
    if (missing) return setError(missing)
    if (action.commentRequired && !comment.trim()) return setError("Please give a reason.")
    if (action.otp && !otp.trim()) return setError("Enter the one-time code.")
    setBusy(true)
    try {
      const r = await takeWorkflowAction(code, id, action.action, { comment, otp, data: visible.length ? toPayload(visible, values) : undefined })
      toast.success(`${action.action}: now ${r.state}.`)
      onClose()
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not complete the action.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{action.action}</DialogTitle>
          <DialogDescription>Moves the request to “{action.nextState}”. Your name, the time and any reason are recorded on its timeline.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {action.inputs.length > 0 && <WorkflowFields fields={action.inputs} values={values} onChange={setValues} links={links} />}
          <div className="grid gap-1.5">
            <Label htmlFor="wf-comment">{action.commentRequired ? "Reason" : "Comment (optional)"}{action.commentRequired && <span className="text-[#D01A2F]"> *</span>}</Label>
            <Textarea id="wf-comment" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={action.commentRequired ? "Explain what needs to change" : "Add a note for the timeline"} />
          </div>
          {action.otp && (
            <div className="grid gap-2 rounded-xl bg-[#F6F7FB] p-4">
              <Label htmlFor="wf-otp">One-time code</Label>
              <div className="flex gap-2">
                <Input id="wf-otp" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6-digit code" className="max-w-40" />
                <LoadingButton type="button" variant="outline" loading={sending} loadingText="Sending…" onClick={sendCode}>
                  {otpInfo ? "Resend code" : "Send code"}
                </LoadingButton>
              </div>
              {otpInfo && <p className="text-xs text-[#3B3E63]">{otpInfo}</p>}
            </div>
          )}
          {error && <p className="rounded-xl bg-[#EB2239]/10 px-4 py-2.5 text-sm text-[#D01A2F]">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <LoadingButton
            variant={isNegative(action) ? "destructive" : "default"}
            className={isNegative(action) ? undefined : POSITIVE_CLASS}
            loading={busy}
            loadingText="Saving…"
            onClick={submit}
          >
            {action.action}
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function WorkflowActions({ code, id, actions, data, links }: { code: WorkflowCode; id: string; actions: WorkflowAction[]; data: Record<string, unknown>; links: LinkOptions }) {
  const [open, setOpen] = useState<WorkflowAction | null>(null)
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((a) => (
        <Button
          key={a.action}
          variant={isNegative(a) ? "outline" : "default"}
          className={isNegative(a) ? NEGATIVE_CLASS : POSITIVE_CLASS}
          disabled={Boolean(a.blockedReason)}
          title={a.blockedReason ?? undefined}
          onClick={() => setOpen(a)}
        >
          {a.action}
        </Button>
      ))}
      {actions.some((a) => a.blockedReason) && <p className="w-full text-xs text-[#6A6C8C]">{actions.find((a) => a.blockedReason)?.blockedReason}</p>}
      {open && <ActionDialog code={code} id={id} action={open} data={data} links={links} onClose={() => setOpen(null)} />}
    </div>
  )
}
