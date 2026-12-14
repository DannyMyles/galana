"use client"

import Link from "next/link"
import { useActionState } from "react"
import { CheckCircle2 } from "@/components/icons"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/shared/loading-button"
import { sendResetLink, type ForgotState } from "@/app/(auth)/forgot-password/actions"

const INPUT = "h-12 rounded-xl border-transparent bg-white text-[#0B0B33] placeholder:text-[#8B8EAA] shadow-sm"

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<ForgotState, FormData>(sendResetLink, { sent: false })

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-white">Reset your password</h2>
        <p className="mt-1 text-sm text-white/75">Enter your email address and we will send you a reset link.</p>
      </div>
      {state.sent ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/90 px-4 py-6 text-center text-[#0B0B33]" role="status">
          <CheckCircle2 className="size-10 text-emerald-600" aria-hidden />
          <p className="text-sm">If {state.email} has a portal account, a reset link is on its way. Check your inbox.</p>
        </div>
      ) : (
        <form action={action} className="flex flex-col gap-5">
          {state.error && (
            <p className="rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#87000A]" role="alert">{state.error}</p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="email" className="text-white">Email address</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={state.email} placeholder="Enter your email address" className={INPUT} />
          </div>
          <LoadingButton type="submit" disabled={pending} loading={pending} loadingText="Sending…" className="h-12 w-full rounded-xl text-sm font-semibold tracking-wide uppercase shadow-lg shadow-[#EB2239]/30">
            Send reset link
          </LoadingButton>
        </form>
      )}
      <Link href="/login" className="text-center text-sm text-white/85 underline underline-offset-2 hover:text-white">Back to sign in</Link>
    </div>
  )
}
