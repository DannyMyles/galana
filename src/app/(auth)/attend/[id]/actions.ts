"use server"

import { confirmTrainingAttendance } from "@/lib/integrations/fuel-card-partner"

export type AttendState = { ok: boolean; error?: string; phone?: string; attendee?: string; via?: "QR" | "OTP"; confirmed?: number; total?: number }

/** Public: Frappe checks the room token, the phone number against the attendance list, and the code (wrong codes are limited). */
export async function confirmAttendance(_prev: AttendState, form: FormData): Promise<AttendState> {
  const requestId = String(form.get("request") ?? "")
  const phone = String(form.get("phone") ?? "").trim()
  const otp = String(form.get("otp") ?? "").trim() || undefined
  const token = String(form.get("token") ?? "") || undefined
  if (!phone) return { ok: false, error: "Enter your phone number.", phone }
  try {
    const r = await confirmTrainingAttendance(requestId, { token, phone, otp })
    return { ok: true, attendee: r.attendee, via: r.confirmedVia, confirmed: r.confirmed, total: r.total }
  } catch (error) {
    // Keep the phone number: React resets the form after an action, so a wrong code would otherwise clear it.
    return { ok: false, error: error instanceof Error && error.message ? error.message : "Could not confirm attendance.", phone }
  }
}
