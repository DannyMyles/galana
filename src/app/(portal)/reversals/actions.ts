"use server"

import { runAction } from "@/lib/actions/result"
import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { createReversal, decideReversal } from "@/lib/integrations/fuel-card-partner"

class ActionError extends Error {}

async function signedIn() {
  const session = await auth()
  if (!session?.user?.email) throw new ActionError("You must be signed in.")
  return session.user as { email: string }
}

async function requestReversalImpl(input: { transaction: string; reason: string }) {
  const user = await signedIn()
  try {
    await createReversal(user.email, input)
  } catch (error) {
    throw new ActionError(error instanceof Error && error.message ? error.message : "Could not create the reversal.")
  }
  revalidatePath("/reversals")
}

async function decideReversalRequestImpl(requestId: string, decision: "Approved" | "Rejected", comment?: string) {
  const user = await signedIn()
  try {
    await decideReversal(user.email, requestId, decision, comment)
  } catch (error) {
    throw new ActionError(error instanceof Error && error.message ? error.message : "Could not record the decision.")
  }
  revalidatePath("/reversals")
}

// Exported actions return their error instead of throwing it (see src/lib/actions/result.ts).
export async function requestReversal(...args: Parameters<typeof requestReversalImpl>) {
  return runAction(() => requestReversalImpl(...args))
}

export async function decideReversalRequest(...args: Parameters<typeof decideReversalRequestImpl>) {
  return runAction(() => decideReversalRequestImpl(...args))
}
