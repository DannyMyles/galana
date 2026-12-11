import { AttendForm } from "@/components/attendance/attend-form"
import { getTrainingAttendance, type TrainingAttendance } from "@/lib/integrations/fuel-card-partner"

export const dynamic = "force-dynamic"

export default async function AttendPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ t?: string | string[] }>
}) {
  const { id } = await params
  const t = (await searchParams).t
  const token = Array.isArray(t) ? t[0] : t

  let training: TrainingAttendance | null = null
  let error: string | null = null
  try {
    training = await getTrainingAttendance(id, token)
  } catch (e) {
    error = e instanceof Error && e.message ? e.message : "This attendance link is not valid."
  }

  return (
    <div className="flex flex-col gap-5 text-white">
      <div>
        <h2 className="text-2xl font-bold">POS training attendance</h2>
        {training?.open && (
          <p className="mt-1 text-sm text-white/75">
            {training.station} · POS {training.pos}
          </p>
        )}
      </div>
      {error || !training ? (
        <p className="rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#87000A]">{error}</p>
      ) : !training.open ? (
        <p className="rounded-xl bg-white/90 px-3 py-2 text-sm font-medium text-[#0B0B33]">
          Attendance for this training is closed. Ask your trainer if you still need to confirm.
        </p>
      ) : (
        <AttendForm
          requestId={training.request}
          token={training.qr ? token : undefined}
          confirmed={training.confirmed ?? 0}
          total={training.total ?? 0}
        />
      )}
    </div>
  )
}
