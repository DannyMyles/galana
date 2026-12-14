"use client"

import Link from "next/link"
import { useActionState } from "react"
import { CheckCircle2 } from "@/components/icons"
import { Label } from "@/components/ui/label"
import { LoadingButton } from "@/components/shared/loading-button"
import { PasswordInput } from "@/components/auth/password-input"
import { setNewPassword, type ResetState } from "@/app/(auth)/reset-password/actions"

const INPUT = "h-12 rounded-xl border-transparent bg-white text-[#0B0B33] placeholder:text-[#8B8EAA] shadow-sm"

export function ResetPasswordForm({ resetKey }: { resetKey: string }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(setNewPassword, { done: false })

  if (state.done) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/90 px-4 py-6 text-center text-[#0B0B33]" role="status">
          <CheckCircle2 className="size-10 text-emerald-600" aria-hidden />
          <p className="text-sm font-medium">Your password has been changed.</p>
        </div>
        <Link href="/login" className="flex h-12 items-center justify-center rounded-xl bg-[#EB2239] text-sm font-semibold tracking-wide text-white uppercase shadow-lg shadow-[#EB2239]/30">
          Sign in
        </Link>
      </div>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-5">
      <div>
        <h2 className="text-2xl font-bold text-white">Set a new password</h2>
      </div>
      <input type="hidden" name="key" value={resetKey} />
      {state.error && (
        <p className="rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#87000A]" role="alert">{state.error}</p>
      )}
      <div className="grid gap-2">
        <Label htmlFor="password" className="text-white">New password</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required placeholder="Enter a new password" className={INPUT} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm" className="text-white">Confirm new password</Label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required placeholder="Enter it again" className={INPUT} />
      </div>
      <LoadingButton type="submit" disabled={pending} loading={pending} loadingText="Saving…" className="h-12 w-full rounded-xl text-sm font-semibold tracking-wide uppercase shadow-lg shadow-[#EB2239]/30">
        Set password
      </LoadingButton>
      <Link href="/forgot-password" className="text-center text-sm text-white/85 underline underline-offset-2 hover:text-white">Link expired? Send a new one</Link>
    </form>
  )
}
