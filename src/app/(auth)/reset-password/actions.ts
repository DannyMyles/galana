"use server"

import { resetPasswordWithKey } from "@/lib/integrations/fuel-card-partner"

export type ResetState = { done: boolean; error?: string }

export async function setNewPassword(_prev: ResetState, form: FormData): Promise<ResetState> {
  const key = String(form.get("key") ?? "")
  const password = String(form.get("password") ?? "")
  const confirm = String(form.get("confirm") ?? "")
  if (!password) return { done: false, error: "Enter a new password." }
  if (password !== confirm) return { done: false, error: "The two passwords do not match." }
  try {
    await resetPasswordWithKey(key, password)
    return { done: true }
  } catch (error) {
    // Frappe explains what is wrong: link expired or used, or the password is too weak.
    return { done: false, error: error instanceof Error && error.message ? error.message : "The password could not be changed." }
  }
}
