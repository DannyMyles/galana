"use server"

import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { hasPermission } from "@/lib/rbac/roles"
import {
  applyWorkflowAction,
  createWorkflowRequest,
  markWorkflowNotificationsRead,
  getWorkflowCatalog,
  requestWorkflowOtp,
  uploadPrivateFile,
} from "@/lib/integrations/fuel-card-partner"

class ActionError extends Error {}

/** Frappe decides who may do what (role per step, no self-approval, director/station scoping). This only checks there is a portal user. */
async function actor(permission: "workflows:view" | "workflows:start" = "workflows:view") {
  const session = await auth()
  if (!session?.user?.email) throw new ActionError("Please sign in again.")
  if (!hasPermission(session.user.roles, permission)) throw new ActionError("You do not have access to workflows.")
  return session.user.email
}

/** The workflow must exist in Frappe and be visible to this user. */
async function checkCode(user: string, code: string) {
  const catalog = await getWorkflowCatalog(user)
  if (!catalog.some((w) => w.code === code)) throw new ActionError("Unknown workflow.")
  return code
}

function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback
}

/** A step can change stations, dealers, prices or the wallet, so refresh every portal page. */
function refresh() {
  revalidatePath("/", "layout")
}

export async function startWorkflowRequest(code: string, data: Record<string, unknown>) {
  const user = await actor()
  const c = await checkCode(user, code)
  try {
    const request = await createWorkflowRequest(user, c, data)
    refresh()
    return { id: request.id, state: request.state }
  } catch (error) {
    throw new ActionError(message(error, "Could not start the request."))
  }
}

export async function takeWorkflowAction(code: string, id: string, action: string, input: { comment?: string; data?: Record<string, unknown>; otp?: string }) {
  const user = await actor()
  const c = await checkCode(user, code)
  try {
    const request = await applyWorkflowAction(user, c, id, action, {
      comment: input.comment?.trim() || undefined,
      data: input.data && Object.keys(input.data).length ? input.data : undefined,
      otp: input.otp?.trim() || undefined,
    })
    refresh()
    return { state: request.state }
  } catch (error) {
    throw new ActionError(message(error, `Could not ${action.toLowerCase()} the request.`))
  }
}

export async function sendWorkflowOtp(code: string, id: string, action: string) {
  const user = await actor()
  try {
    return await requestWorkflowOtp(user, await checkCode(user, code), id, action)
  } catch (error) {
    throw new ActionError(message(error, "Could not send the one-time code."))
  }
}

export async function markNotificationRead(id?: string) {
  const user = await actor()
  await markWorkflowNotificationsRead(user, id).catch(() => null)
  revalidatePath("/", "layout")
}

/** Uploads a document (proof of payment, receipt, EPRA list...) for an Attach field. Frappe enforces its own size and type limits. */
export async function uploadWorkflowFile(formData: FormData) {
  await actor()
  const file = formData.get("file")
  if (!(file instanceof Blob) || !file.size) throw new ActionError("Choose a file to upload.")
  try {
    return await uploadPrivateFile(file, (file as File).name || "upload")
  } catch (error) {
    throw new ActionError(message(error, "The file could not be uploaded."))
  }
}
