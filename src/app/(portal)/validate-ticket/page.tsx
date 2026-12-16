import { landingPath } from "@/lib/rbac/guard"
import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { hasPermission } from "@/lib/rbac/roles"
import { PageHeader } from "@/components/shared/page-header"
import { JaguarTicketCheck } from "@/components/pos/jaguar-ticket-check"

export default async function ValidateTicketPage() {
  const session = await auth()
  if (!session?.user || !hasPermission(session.user.roles, "pos:validate-ticket")) {
    redirect(session?.user ? landingPath(session.user.roles) : "/login")
  }

  return (
    <div>
      <PageHeader
        title="Validate Ticket"
      />
      <JaguarTicketCheck />
    </div>
  )
}
