"use server"

import { requestPasswordReset } from "@/lib/integrations/fuel-card-partner"

export type ForgotState = { sent: boolean; error?: string; email?: string }

export async function sendResetLink(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const email = String(form.get("email") ?? "").trim()
  if (!email) return { sent: false, error: "Enter your email address." }
  try {
    await requestPasswordReset(email)
    return { sent: true, email }
  } catch {
    return { sent: false, error: "The reset link could not be sent. Please try again.", email }
  }
}
