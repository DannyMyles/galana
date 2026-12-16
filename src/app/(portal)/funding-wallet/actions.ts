"use server"

import { runAction } from "@/lib/actions/result"
import { revalidatePath } from "next/cache"
import { auth } from "@/auth"
import { createTopUp } from "@/lib/integrations/fuel-card-partner"

class ActionError extends Error {}

async function signedIn() {
  const session = await auth()
  if (!session?.user?.email) throw new ActionError("You must be signed in.")
  return session.user as { email: string; roles: string[] }
}

/** Finance Maker creates a top-up request. Approval only; nothing is posted to the ledger. */
async function requestTopUpImpl(input: { customer: string; amount: number; fundingAccount: string; reference?: string; remarks?: string }) {
  const user = await signedIn()
  try {
    await createTopUp(user.email, input)
  } catch (error) {
    throw new ActionError(error instanceof Error && error.message ? error.message : "Could not create the request.")
  }
  revalidatePath("/funding-wallet")
}

/** Finance Checker approves or rejects a request made by someone else. */

// Exported actions return their error instead of throwing it (see src/lib/actions/result.ts).
export async function requestTopUp(...args: Parameters<typeof requestTopUpImpl>) {
  return runAction(() => requestTopUpImpl(...args))
}
