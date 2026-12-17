import { ErrorState } from "@/components/shared/error-state"
import { PageHeader } from "@/components/shared/page-header"

/** A detail page whose record exists but could not be loaded: says why, instead of a misleading 404. */
export function RecordUnavailable({ title, message }: { title: string; message: string }) {
  return (
    <div>
      <PageHeader title={title} />
      <ErrorState title="This record can't be shown right now" description={message} />
    </div>
  )
}
