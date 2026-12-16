import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { landingPath } from "@/lib/rbac/guard"

export default async function RootPage() {
  const session = await auth()
  // Each role starts on a page it can open (e.g. the OMC Approver on its tasks), not always the dashboard.
  redirect(session?.user ? landingPath(session.user.roles) : "/login")
}
