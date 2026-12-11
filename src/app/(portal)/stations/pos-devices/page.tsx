import { PageHeader } from "@/components/shared/page-header"
import { StationsSubNav } from "@/components/stations/stations-subnav"
import { AddPosDeviceDialog } from "@/components/stations/add-pos-device-dialog"
import { PosDevicesTable } from "@/components/stations/pos-devices-table"
import { SoftwareVersionsDialog } from "@/components/stations/software-versions-dialog"
import { getPosDevices, getStationsForSelect } from "@/lib/data/pos-devices"
import { requirePermission } from "@/lib/rbac/guard"
import { hasPermission } from "@/lib/rbac/roles"
import { listApprovedVersions } from "@/lib/integrations/fuel-card-partner"
import { toPlain } from "@/lib/serialize"

export default async function PosDevicesPage() {
  const user = await requirePermission(["stations:monitor", "pos-devices:manage"])
  const [devices, stations, versions] = await Promise.all([getPosDevices(), getStationsForSelect(), listApprovedVersions()])
  const canManage = hasPermission(user.roles, "pos-devices:manage")

  return (
    <div>
      <PageHeader
        title="POS Devices"
        actions={canManage ? <><SoftwareVersionsDialog versions={toPlain(versions)} /><AddPosDeviceDialog stations={stations} /></> : undefined}
      />
      <StationsSubNav />
      <PosDevicesTable devices={toPlain(devices)} approvedVersions={versions.map((v) => v.version)} canManage={canManage} />
    </div>
  )
}
