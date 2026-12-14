import Link from "next/link"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ key?: string }> }) {
  const { key } = await searchParams
  if (!key) {
    return (
      <div className="flex flex-col gap-5">
        <h2 className="text-2xl font-bold text-white">This reset link is incomplete</h2>
        <Link href="/forgot-password" className="text-sm text-white/85 underline underline-offset-2 hover:text-white">Send a new reset link</Link>
      </div>
    )
  }
  return <ResetPasswordForm resetKey={key} />
}
