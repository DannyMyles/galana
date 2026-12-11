import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { landingPath } from "@/lib/rbac/guard"
import { HIDDEN_PAGES } from "@/lib/nav/portal-nav"

/**
 * Layout for a page that is switched off (HIDDEN_PAGES): sends the user to their start page instead.
 * Pages not in HIDDEN_PAGES render normally, so taking a path out of the list brings the page back.
 */
export function hiddenPageLayout(path: (typeof HIDDEN_PAGES)[number] | string) {
  return async function HiddenPageLayout({ children }: { children: React.ReactNode }) {
    if ((HIDDEN_PAGES as readonly string[]).includes(path)) {
      const session = await auth()
      redirect(session?.user ? landingPath(session.user.roles) : "/login")
    }
    return children
  }
}
