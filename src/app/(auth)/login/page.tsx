import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { landingPath } from "@/lib/rbac/guard"
import { LoginForm } from "@/components/auth/login-form"

export default async function LoginPage() {
  const session = await auth()
  // Already signed in: go to this user's start page (unless they have none, which would loop back here).
  const start = session?.user ? landingPath(session.user.roles) : null
  if (start && start !== "/login") redirect(start)

  return <LoginForm />
}
