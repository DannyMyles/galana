import fs from "node:fs"
// Single source of truth: the dashboard's own RBAC map.
const src = fs.readFileSync(new URL("../../src/lib/rbac/roles.ts", import.meta.url), "utf8")
const block = src.slice(src.indexOf("export const ROLE_PERMISSIONS"), src.indexOf("export function roleHasPermission"))
export const ROLE_PERMISSIONS = new Function(`${block.replace(/export const ROLE_PERMISSIONS: Record<Role, Permission\[\]> =/, "return ")}`)()
export const ROLES = Object.keys(ROLE_PERMISSIONS)
export const ROLE_LABEL = { SYSTEM_ADMIN: "Galana System Admin", FINANCE_MAKER: "Galana Finance Maker", FINANCE_CHECKER: "Galana Finance Checker", OPS_FUEL_CARD: "Galana Ops Fuel Card", STATION_DEALER_MANAGER: "Galana Station Manager", JAGUAR_CUSTOMER: "Galana Jaguar Customer", INTERNAL_AUDITOR: "Galana Internal Auditor" }
export const ALL_PERMS = new Set(Object.values(ROLE_PERMISSIONS).flat())
export const rolesFor = (perms) => ROLES.filter((r) => perms.some((p) => ROLE_PERMISSIONS[r].includes(p))).map((r) => ROLE_LABEL[r])
