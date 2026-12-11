"use client"

import { useActionState } from "react"
import { CheckCircle2 } from "@/components/icons"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/shared/loading-button"
import { confirmAttendance, type AttendState } from "@/app/(auth)/attend/[id]/actions"

const INPUT = "h-12 rounded-xl border-transparent bg-white text-[#0B0B33] placeholder:text-[#8B8EAA] shadow-sm"

/** QR link (room token): the phone number confirms. SMS link: the phone number and the code sent to it. */
export function AttendForm({ requestId, token, confirmed, total }: { requestId: string; token?: string; confirmed: number; total: number }) {
  const [state, action, pending] = useActionState<AttendState, FormData>(confirmAttendance, { ok: false })

  if (state.ok) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/90 px-4 py-6 text-center text-[#0B0B33]" role="status">
        <CheckCircle2 className="size-10 text-emerald-600" aria-hidden />
        <p className="text-lg font-semibold">Thank you, {state.attendee}.</p>
        <p className="text-sm">
          Your attendance is confirmed ({state.via === "QR" ? "QR code" : "one-time code"}). {state.confirmed} of {state.total} attendees have confirmed.
        </p>
      </div>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="request" value={requestId} />
      {token && <input type="hidden" name="token" value={token} />}
      <p className="text-sm text-white/85">
        {token
          ? "You scanned the training QR code. Enter the phone number your trainer listed for you."
          : "Enter your phone number and the code sent to it by SMS."}{" "}
        <span className="text-white/65">({confirmed} of {total} confirmed so far.)</span>
      </p>
      {state.error && (
        <p className="rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#87000A]" role="alert">
          {state.error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="phone" className="text-white">Phone number</Label>
        <Input id="phone" name="phone" type="tel" defaultValue={state.phone} autoComplete="tel" inputMode="tel" required placeholder="e.g. 0712 345 678" className={INPUT} />
      </div>
      {!token && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="otp" className="text-white">Code from SMS</Label>
          <Input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} placeholder="6-digit code" className={INPUT} />
        </div>
      )}
      <LoadingButton type="submit" loading={pending} loadingText="Confirming…" className="h-12 w-full rounded-xl text-sm font-semibold tracking-wide uppercase shadow-lg shadow-[#EB2239]/30">
        Confirm attendance
      </LoadingButton>
    </form>
  )
}
