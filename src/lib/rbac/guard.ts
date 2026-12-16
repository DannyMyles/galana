import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { hasPermission, type Permission, type Role } from "@/lib/rbac/roles"

/** Server-side page/action guard — hiding a nav item is not an access control. */
export async function requirePermission(permission: Permission | Permission[]) {
  const session = await auth()
  if (!session?.user) redirect("/login")
  // Back to a page this user can open (never a page that would turn them away again).
  if (!hasPermission(session.user.roles, permission)) redirect(landingPath(session.user.roles))
  return session.user
}

/** Where a user lands after sign-in; never points at a page they cannot open. */
export function landingPath(roles: Role[]): string {
  if (hasPermission(roles, "wallet:view")) return "/dashboard"
  if (hasPermission(roles, "pos:validate-ticket")) return "/validate-ticket"
  // OMC Approver and Dealer Director work from their workflow tasks.
  if (roles.includes("OMC_APPROVER") || roles.includes("DEALER_DIRECTOR")) return "/workflows"
  if (hasPermission(roles, ["reports:ops", "reports:jaguar", "reports:dealer", "reports:finance"])) return "/reports"
  if (hasPermission(roles, ["transactions:view-all", "transactions:view-station"])) return "/transactions"
  if (hasPermission(roles, "workflows:view")) return "/workflows"
  return "/login"
}
