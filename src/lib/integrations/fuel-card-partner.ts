/**
 * Client for the Jaguar fuel card partner API in the jpl_fuel_card Frappe app
 * (/api/method/jpl_fuel_card.api.partner.v1.*). Server-side only: the partner
 * credentials never reach the browser.
 *
 * Configuration (environment):
 *   FUEL_CARD_API_URL          base URL of the Frappe site, e.g. https://crm.example.co.ke
 *                              Falls back to DEFAULT_FUEL_CARD_API_URL below when unset — most
 *                              useful for deployments (e.g. Vercel Preview) that don't have this
 *                              variable scoped to them. A deployment that DOES set it, correctly,
 *                              to an environment whose backend isn't deployed yet still fails the
 *                              same way the explicit value would — this fallback doesn't change that.
 *   FUEL_CARD_PARTNER_USERNAME partner API user (holds the "Galana Partner API" role)
 *   FUEL_CARD_PARTNER_PASSWORD its password
 */

const METHOD_PREFIX = "/api/method/jpl_fuel_card.api.partner.v1."
const DEFAULT_FUEL_CARD_API_URL = "https://erpstaging.jaguar-petroleum.com"

export class FuelCardPartnerError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
    this.name = "FuelCardPartnerError"
  }
}

/** The portal's own service login to Frappe failed. This is a configuration problem, not a user's wrong password. */
export class FuelCardServiceAuthError extends FuelCardPartnerError {
  constructor(message: string, status: number) {
    super(message, status)
    this.name = "FuelCardServiceAuthError"
  }
}

export function isFuelCardPartnerConfigured() {
  // FUEL_CARD_API_URL always resolves (falls back to DEFAULT_FUEL_CARD_API_URL), so only the
  // credentials actually gate whether a call can be attempted.
  return Boolean(process.env.FUEL_CARD_PARTNER_USERNAME && process.env.FUEL_CARD_PARTNER_PASSWORD)
}

type Tokens = { accessToken: string; expiresAt: number }
let cached: Tokens | null = null

function baseUrl() {
  const url = process.env.FUEL_CARD_API_URL || DEFAULT_FUEL_CARD_API_URL
  return url.replace(/\/$/, "")
}

async function login(): Promise<Tokens> {
  const res = await fetch(`${baseUrl()}${METHOD_PREFIX}login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      usr: process.env.FUEL_CARD_PARTNER_USERNAME,
      pwd: process.env.FUEL_CARD_PARTNER_PASSWORD,
    }),
    cache: "no-store",
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.tokens?.access_token) {
    throw new FuelCardServiceAuthError(
      "The fuel card service login failed. Check FUEL_CARD_PARTNER_USERNAME and FUEL_CARD_PARTNER_PASSWORD in .env.local.",
      res.status || 502,
    )
  }
  // Refresh a minute early so a token never expires mid-request.
  const expiresAt = Date.now() + (Number(body.tokens.expires_in) - 60) * 1000
  return { accessToken: body.tokens.access_token, expiresAt }
}

async function getAccessToken(forceNew = false): Promise<string> {
  if (forceNew || !cached || cached.expiresAt <= Date.now()) {
    cached = await login()
  }
  return cached.accessToken
}

async function request<T>(
  httpMethod: "GET" | "POST",
  method: string,
  params: Record<string, unknown>,
  retried = false,
): Promise<T> {
  const query = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [k, String(v)] as [string, string]),
  )
  const url = `${baseUrl()}${METHOD_PREFIX}${method}${httpMethod === "GET" && query.size ? `?${query}` : ""}`
  const res = await fetch(url, {
    method: httpMethod,
    headers: {
      Authorization: `Bearer ${await getAccessToken()}`,
      ...(httpMethod === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    body: httpMethod === "POST" ? JSON.stringify(params) : undefined,
    cache: "no-store",
  })

  // Token revoked or expired early: log in again once.
  if (res.status === 401 && !retried) {
    cached = null
    await getAccessToken(true)
    return request<T>(httpMethod, method, params, true)
  }

  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new FuelCardPartnerError(frappeErrorMessage(body) ?? `Partner API ${method} failed`, res.status)
  }
  return body.message as T
}

function get<T>(method: string, params: Record<string, unknown>) {
  return request<T>("GET", method, params)
}

function post<T>(method: string, params: Record<string, unknown>) {
  return request<T>("POST", method, params)
}

/** Frappe puts the user-facing message in _server_messages (a JSON list of JSON strings). */
function frappeErrorMessage(body: Record<string, unknown>): string | null {
  try {
    const messages = JSON.parse(String(body._server_messages ?? "[]")) as string[]
    const first = messages.length ? JSON.parse(messages[0]) : null
    if (first?.message) return String(first.message)
  } catch {
    // fall through to the plain fields
  }
  const plain = body.error ?? body.exception
  return plain ? String(plain) : null
}

// ── Response types (mirror jpl_fuel_card/api/partner/ops.py and service.py) ──

export type CustomerSummary = {
  customer: string
  as_of: string
  currency: string
  payment_type: "Prepaid" | "Credit"
  float: number
  available: number
  active_tickets: number
  consumption: { transactions: number; litres: number; amount: number }
  from_date: string | null
  to_date: string | null
}

export type TicketStatus =
  | "Reserved"
  | "Dispensing"
  | "Consumed"
  | "Expired"
  | "Refunded"

export type ReconciliationTicket = {
  ticket_reference: string
  authorization_code: string | null
  vehicle: string | null
  authorised_amount: number
  status: TicketStatus
  portal_status: string
  pts_id: string | null
  transaction_number: string | null
  consumed_amount: number | null
  dispensed_litres: number | null
  created_on: string
}

export type TicketReconciliation = {
  customer: string
  from_date: string
  to_date: string
  count: number
  status_counts: Partial<Record<TicketStatus, number>>
  tickets: ReconciliationTicket[]
}

export function getCustomerSummary(customer: string, fromDate?: string, toDate?: string) {
  return get<CustomerSummary>("customer_summary", { customer, from_date: fromDate, to_date: toDate })
}

export function getTicketReconciliation(customer: string, fromDate: string, toDate: string) {
  return get<TicketReconciliation>("ticket_reconciliation", { customer, from_date: fromDate, to_date: toDate })
}

export type EpraPrice = {
  product: string
  price_per_litre: number
  currency: string
  effective_from: string
  effective_to: string | null
}

export type PosDeviceCheck = {
  serial_number: string
  status: "Active" | "Deactivated"
  stations: string[]
  software_version: string
  make: string | null
  model: string | null
}

export type TicketValidation = {
  valid: boolean
  reason: string | null
  ticket_reference: string
  status: TicketStatus
  portal_status: string
  customer: string | null
  vehicle_number: string | null
  fuel_type: string | null
  authorised_amount: number
  remaining_amount: number
  expires_on: string | null
}

export type VehicleDetails = {
  vehicle_number: string
  customer: string
  fuel_type: string | null
  approval_status: string
  vehicle_status: string
  limit: { type: string | null; value: number; unit: string | null }
  drivers: { id: string; name: string }[]
}

export function getVehicleDetails(vehicleNumber: string) {
  return get<VehicleDetails>("vehicle_details", { vehicle_number: vehicleNumber })
}

export type AuditTrail = {
  customer: string
  count: number
  changes: { version: string; doctype: string; document: string; changed_by: string; changed_on: string; data: unknown }[]
}

export function getEpraPrices() {
  return get<{ as_of: string; prices: EpraPrice[] }>("epra_prices", {})
}

export function checkPosDevice(serialNumber: string, softwareVersion: string) {
  return get<PosDeviceCheck>("pos_device", { serial_number: serialNumber, software_version: softwareVersion })
}

export function validateTicket(ticketReference?: string, authorizationCode?: string) {
  return get<TicketValidation>("validate_ticket", { ticket_reference: ticketReference, authorization_code: authorizationCode })
}

export function getAuditTrail(customer: string, fromDate?: string, toDate?: string, limit = 20) {
  return get<AuditTrail>("audit_trail", { customer, from_date: fromDate, to_date: toDate, limit: String(limit) })
}

export type TicketStatusInfo = {
  ticket_reference: string
  authorization_code: string | null
  customer: string | null
  vehicle: string | null
  status: TicketStatus
  portal_status: string
  authorised_amount: number
  remaining_amount: number
  expires_on: string | null
  dispensed_litres: number | null
  consumed_amount: number | null
  unit_price: number | null
  station: string | null
  completed_on: string | null
  failure_reason: string | null
  transaction_number: string | null
}

export function getTicketStatus(ticketReference?: string, authorizationCode?: string) {
  return get<TicketStatusInfo>("ticket_status", { ticket_reference: ticketReference, authorization_code: authorizationCode })
}

/** The partner API raises "Ticket not found" (404) when a reference matches nothing. */
export function isTicketNotFound(error: unknown) {
  return error instanceof FuelCardPartnerError && error.status === 404 && /not found/i.test(error.message)
}

// ── Galana portal login (Frappe is the user store) ──────────────────────────

export type PortalProfile = {
  user: string
  full_name: string
  enabled: boolean
  roles: string[]
}

/** Checks a portal user's password in Frappe. Throws FuelCardPartnerError (401) on a wrong password. */
export function portalLogin(usr: string, pwd: string) {
  return post<PortalProfile>("portal_login", { usr, pwd })
}

/** Current enabled flag and portal roles for a user, read on every session check. */
export function portalProfile(usr: string) {
  return get<PortalProfile>("portal_profile", { usr })
}

export type TicketListRow = {
  ticket_reference: string
  authorization_code: string | null
  customer: string | null
  vehicle: string | null
  authorised_amount: number
  status: TicketStatus
  portal_status: string
  expires_on: string | null
  dispensed_litres: number | null
  consumed_amount: number | null
  transaction_number: string | null
  failure_reason: string | null
  created_on: string
}

export type TicketList = { tickets: TicketListRow[]; total: number; page: number; page_size: number }

/** Galana ticket statuses accepted by the list filter. */
export type GalanaTicketStatus = "ISSUED" | "PARTIALLY_REDEEMED" | "REDEEMED" | "EXPIRED" | "CANCELLED"

export function listTickets(params: { search?: string; status?: GalanaTicketStatus; page?: number; pageSize?: number }) {
  return get<TicketList>("tickets", {
    search: params.search,
    status: params.status,
    page: params.page !== undefined ? String(params.page) : undefined,
    page_size: params.pageSize !== undefined ? String(params.pageSize) : undefined,
  })
}

/** Customers Galana serves, from Galana Settings in Frappe. Nothing is hardcoded on the portal side. */
export async function getGalanaCustomers(): Promise<string[]> {
  const res = await get<{ customers: string[] }>("galana_customers", {})
  return res.customers
}


// ── Galana portal: stations, POS devices, dealers, approved software ─────────
// Every write takes `actor`: the Galana user who made the change, recorded in Activity Log.

/** ONBOARDING: approved through Station Creation, live once its POS is handed over (POS Creation). */
export type StationStatusCode = "ONBOARDING" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED"
export type PosDeviceStatusCode = "ACTIVE" | "INACTIVE" | "DECOMMISSIONED"

export type PortalStation = {
  id: string
  name: string
  code: string
  region: string | null
  county: string | null
  address: string | null
  latitude: number | null
  longitude: number | null
  contactName: string | null
  contactPhone: string | null
  contactEmail: string | null
  status: StationStatusCode
  dealer: string | null
  jplSyncStatus: "NOT_SYNCED" | "PENDING" | "SYNCED" | "FAILED"
  jplStationRef: string | null
  productIds: string[]
}

export type StationInput = {
  dealer?: string
  name: string
  code: string
  region: string
  county: string
  address?: string | null
  latitude?: number | null
  longitude?: number | null
  contactName?: string | null
  contactPhone?: string | null
  contactEmail?: string | null
  status?: StationStatusCode
  jplStationRef?: string | null
  productIds: string[]
}

export type PortalDevice = {
  id: string
  deviceId: string
  make: string | null
  model: string | null
  softwareVersion: string | null
  status: PosDeviceStatusCode
  lastSeenAt: string | null
  station: { id: string; name: string; code: string } | null
}

export type PortalDealer = {
  id: string
  name: string
  contactName: string | null
  contactPhone: string | null
  contactEmail: string | null
  settlementAccount: string | null
  workflowState: string
  stationCount: number
}

export type PortalProduct = { id: string; code: string; name: string }
export type ApprovedVersion = { id: string; version: string; notes: string | null }

export function listStations(params: { search?: string; region?: string; status?: StationStatusCode; page?: number; pageSize?: number }) {
  return get<{ rows: PortalStation[]; totalRows: number; pageSize: number; regions: string[] }>("stations", {
    search: params.search,
    region: params.region,
    status: params.status,
    page: params.page,
    page_size: params.pageSize,
  })
}

export function getStation(stationId: string) {
  return get<PortalStation>("station", { station_id: stationId })
}

export function saveStation(actor: string, stationId: string | null, data: StationInput) {
  return post<PortalStation>("save_station", { actor, station_id: stationId ?? undefined, data })
}

export function setStationStatus(actor: string, stationId: string, status: StationStatusCode) {
  return post<PortalStation>("set_station_status", { actor, station_id: stationId, status })
}

export function listPosDevices() {
  return get<{ rows: PortalDevice[] }>("pos_devices", {}).then((r) => r.rows)
}

export function getPosDeviceRecord(deviceId: string) {
  return get<PortalDevice>("pos_device_record", { device_id: deviceId })
}

export function createPosDevice(actor: string, input: { deviceId: string; stationId: string; softwareVersion?: string; make?: string; model?: string }) {
  return post<PortalDevice>("create_pos_device", {
    actor,
    device_id: input.deviceId,
    station_id: input.stationId,
    software_version: input.softwareVersion,
    make: input.make,
    model: input.model,
  })
}

export function setPosDeviceStatus(actor: string, deviceId: string, status: PosDeviceStatusCode) {
  return post<PortalDevice>("set_pos_device_status", { actor, device_id: deviceId, status })
}

export function listApprovedVersions() {
  return get<ApprovedVersion[]>("approved_versions", {})
}

export function addApprovedVersion(actor: string, version: string, notes?: string) {
  return post<ApprovedVersion[]>("add_approved_version", { actor, version, notes })
}

export function removeApprovedVersion(actor: string, rowName: string) {
  return post<ApprovedVersion[]>("remove_approved_version", { actor, row_name: rowName })
}

export function listDealers() {
  return get<{ rows: PortalDealer[] }>("dealers", {}).then((r) => r.rows)
}

export function getDealer(dealerId: string) {
  return get<PortalDealer>("dealer", { dealer_id: dealerId })
}

export function updateDealer(actor: string, dealerId: string, data: { contactName?: string | null; contactPhone?: string | null; contactEmail?: string | null; settlementAccount?: string | null }) {
  return post<PortalDealer>("update_dealer", { actor, dealer_id: dealerId, data })
}

export function createDealer(actor: string, data: { name: string; contactName?: string | null; contactPhone?: string | null; contactEmail?: string | null; settlementAccount?: string | null }) {
  return post<PortalDealer>("create_dealer", {
    actor, dealer_name: data.name, contact_name: data.contactName,
    contact_phone: data.contactPhone, contact_email: data.contactEmail, settlement_account: data.settlementAccount,
  })
}

export function listFuelProducts() {
  return get<PortalProduct[]>("fuel_products", {})
}

export function writePortalAudit(input: {
  actor: string
  action: string
  entityType: string
  entityId?: string
  oldValues?: unknown
  newValues?: unknown
  result: "SUCCESS" | "FAILURE"
  failureReason?: string
}) {
  return post<{ ok: boolean }>("audit", {
    actor: input.actor,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    old: input.oldValues,
    new: input.newValues,
    result: input.result,
    reason: input.failureReason,
  })
}

export type EpraPriceRow = {
  id: string
  productId: string
  /** Region, or the ERP's national label for a price that applies everywhere. */
  region: string | null
  priceUpdate: string | null
  product: { id: string; name: string }
  pricePerLitre: number
  currency: string
  effectiveFrom: string
  effectiveTo: string | null
  isActive: boolean
}

export function listEpraPriceHistory() {
  return get<EpraPriceRow[]>("epra_price_history", {})
}

/**
 * Raises an EPRA Prices Update (national price) for the OMC Approver. The price applies once
 * approved, or automatically 24 hours after submission.
 */
export function addEpraPrice(actor: string, product: string, price: number, effectiveFrom: string) {
  return post<WorkflowRequestDetail>("add_epra_price", { actor, product, price, effective_from: effectiveFrom })
}

export type RecordAuditEntry = {
  id: string
  action: string
  by: string
  when: string
  result: "SUCCESS" | "FAILURE"
  failureReason: string | null
}

export function listRecordAudit(entityId: string, limit = 10) {
  return get<RecordAuditEntry[]>("record_audit", { entity_id: entityId, limit: String(limit) })
}

export type AuditLogEntry = {
  id: string
  createdAt: string
  user: { name: string; email: string } | null
  role: string | null
  action: string
  entityType: string
  entityId: string | null
  oldValues: Record<string, unknown> | null
  newValues: Record<string, unknown> | null
  ipAddress: string | null
  device: string | null
  result: "SUCCESS" | "FAILURE"
  failureReason: string | null
}

export type AuditLogParams = {
  searchUser?: string
  action?: string
  entityType?: string
  result?: "SUCCESS" | "FAILURE"
  preset?: "financial" | "adjustments" | "exceptions"
  fromDate?: string
  toDate?: string
  page?: number
  pageSize?: number
}

export function listAuditLog(params: AuditLogParams) {
  return get<{ rows: AuditLogEntry[]; totalRows: number; pageSize: number; entityTypes: string[] }>("audit_log", {
    search_user: params.searchUser,
    action: params.action,
    entity_type: params.entityType,
    result: params.result,
    preset: params.preset,
    from_date: params.fromDate,
    to_date: params.toDate,
    page: params.page,
    page_size: params.pageSize,
  })
}

// ── Galana portal users (Frappe users with Galana roles) ────────────────────

export type PortalUserStatus = "ACTIVE" | "INACTIVE"
export type PortalUserRow = {
  id: string
  name: string
  email: string
  phone: string | null
  status: PortalUserStatus
  roles: { role: { name: string } }[]
  stationId: string | null
  station: { id: string; name: string } | null
}

export function listPortalUsers() {
  return get<{ rows: PortalUserRow[] }>("portal_users", {}).then((r) => r.rows)
}

export function getPortalUser(email: string) {
  return get<PortalUserRow>("portal_user", { email })
}

export function createPortalUser(actor: string, input: { email: string; name: string; phone?: string; roleNames: string[]; status: PortalUserStatus; stationId?: string }) {
  return post<PortalUserRow>("create_portal_user", {
    actor, email: input.email, name: input.name, phone: input.phone, role_names: input.roleNames,
    status: input.status, station_id: input.stationId,
  })
}

export function updatePortalUser(actor: string, input: { email: string; name: string; phone?: string; roleNames: string[]; status: PortalUserStatus; stationId?: string }) {
  return post<PortalUserRow>("update_portal_user", {
    actor, email: input.email, name: input.name, phone: input.phone, role_names: input.roleNames,
    status: input.status, station_id: input.stationId,
  })
}

export function setPortalUserStatus(actor: string, email: string, status: PortalUserStatus) {
  return post<PortalUserRow>("set_portal_user_status", { actor, email, status })
}

/** Frappe emails the user a link to set a new password. The portal never sees or shows a password. */
export function resetPortalUserPassword(actor: string, email: string) {
  return post<{ emailed: boolean }>("reset_portal_user_password", { actor, email })
}

// ── Galana portal settings (limits and discounts, on Galana Settings) ───────

export function getPortalSettings() {
  return get<{
    maxQuantityPerTxnL: number
    maxValuePerTxn: number
    underCanopyDiscountPerL: number
    jaguarDiscountPerL: number
    staleTransactionMinutes: number
  }>("portal_settings", {})
}

export function savePortalSettings(actor: string, data: Partial<Record<string, number>> | object) {
  return post<Record<string, number>>("save_portal_settings", { actor, data })
}

// ── Galana portal: fuelling transactions (Fuel Card Transaction Log) ────────

export type TransactionStatusCode = "COMPLETED" | "FAILED" | "PENDING"

export type PortalTransaction = {
  id: string
  reference: string
  ticketReference: string | null
  customer: string | null
  vehicle: string | null
  driver: string | null
  station: string | null
  status: TransactionStatusCode
  litres: number | null
  unitPrice: number | null
  amount: number | null
  fuelAmount: number | null
  failureReason: string | null
  ptsId: string | null
  happenedAt: string
}

export function listTransactions(params: { search?: string; status?: "COMPLETED" | "FAILED"; station?: string; fromDate?: string; toDate?: string; page?: number; pageSize?: number }) {
  return get<{ rows: PortalTransaction[]; totalRows: number; pageSize: number }>("transactions", {
    search: params.search,
    status: params.status,
    station: params.station,
    from_date: params.fromDate,
    to_date: params.toDate,
    page: params.page,
    page_size: params.pageSize,
  })
}

export function getTransaction(transactionId: string) {
  return get<PortalTransaction>("transaction", { transaction_id: transactionId })
}

// ── Galana portal: customers, dashboard and reports (scope is applied in Frappe, by the signed-in user) ──

export type PortalCustomerSummary = {
  customer: string
  accountType: "Prepaid" | "Credit" | null
  accountStatus: string | null
  float: number | null
  available: number
  sufficient: boolean
  activeTickets: number
  vehicles: number
}

export function listPortalCustomers(actor: string) {
  return get<{ rows: PortalCustomerSummary[] }>("portal_customers", { actor }).then((r) => r.rows)
}

export type PortalCustomerDetail = PortalCustomerSummary & {
  vehicleList: { vehicle_number: string; fuel_type: string | null; approval_status: string; vehicle_status: string; limit_value: number; limit_unit: string | null; limit_type: string | null }[]
  recentTickets: { ticketReference: string; vehicle: string | null; authorisedAmount: number; status: string; expiresOn: string | null; createdOn: string }[]
}

export function getPortalCustomer(actor: string, name: string) {
  return get<PortalCustomerDetail>("portal_customer", { actor, name })
}

export type PortalDashboard = {
  scope: "all" | "station"
  station: string | null
  sections: ("ops" | "finance" | "jaguar" | "dealer")[]
  as_of: string
  trend?: { date: string; litres: number; amount: number }[]
  outcomes?: { completed: number; failed: number }
  ticketStatus?: Record<string, number>
  operations?: {
    activeStations: number
    activePosDevices: number
    today: { transactions: number; litres: number; amount: number }
    failedTransactions: { count: number; recent: { reference: string; date: string; reason: string | null }[] }
    topStations: { station: string; litres: number; amount: number; transactions: number }[]
    ticketsNearingExpiry: { ticketReference: string; vehicle: string | null; authorisedAmount: number; expiresOn: string }[]
  }
  finance?: {
    totalConsumption: { transactions: number; litres: number; amount: number }
    fuelWalletBalance: number
    /** All-time approved top-ups, across every Galana customer. */
    totalJaguarFunding: number
    /** Running total of net payable to dealers across every settlement (all PENDING — nothing is posted). */
    dealerSettlementLiability: number
  }
  jaguar?: {
    prepaidBalance: number
    consumption: { transactions: number; litres: number; amount: number }
    activeTickets: number
    byVehicle: { vehicle: string; litres: number; amount: number }[]
    byStation: { station: string; litres: number; amount: number }[]
  }
  dealer?: {
    stationName: string
    consumption: { transactions: number; litres: number; amount: number }
    failedTransactions: number
    transactionHistory: { reference: string; date: string; vehicle: string | null; litres: number; amount: number }[]
    currentDealerCredits: Unavailable
    settlementStatus: Unavailable
  }
}

export type Unavailable = { label: string; available: false; reason: string }

export function getPortalDashboard(actor: string, days = 30) {
  return get<PortalDashboard>("portal_dashboard", { actor, days: String(days) })
}

export type PortalReport = {
  from: string
  to: string
  scope: "all" | "station"
  station: string | null
  totals: { transactions: number; litres: number; amount: number; ticketsIssued: number; failedTransactions: number }
  byStation: { station: string; transactions: number; litres: number; amount: number }[]
  byCustomer: { customer: string; transactions: number; litres: number; amount: number }[]
  byDay: { date: string; transactions: number; litres: number; amount: number }[]
  unavailable: Unavailable[]
}

export function getPortalReport(actor: string, fromDate: string, toDate: string) {
  return get<PortalReport>("portal_report", { actor, from_date: fromDate, to_date: toDate })
}

// ── Galana portal: wallet top-up requests (maker-checker; approval credits the fuel wallet) ──

/**
 * OMC Wallet Deposit workflow: Approve sends the SOA to JPL AP ("Awaiting JPL Confirmation");
 * the wallet is credited only when AP confirms the match ("Approved").
 */
export type TopUpStatus = "Pending OMC Review" | "Pending Approval" | "Returned" | "Awaiting JPL Confirmation" | "Approved" | "Rejected"
export type TopUpRow = {
  id: string
  customer: string
  amount: number
  fundingAccount: string
  reference: string
  remarks: string | null
  status: TopUpStatus
  requestedBy: string
  requestedAt: string
  decidedBy: string | null
  decidedAt: string | null
  checkerComment: string | null
  walletCredited: boolean
  jplDeposit: string | null
  proofOfPayment: string | null
  soaSentOn: string | null
  confirmedBy: string | null
  confirmedOn: string | null
}

export function listTopUps(actor: string, status?: TopUpStatus) {
  return get<{ rows: TopUpRow[] }>("topups", { actor, status }).then((r) => r.rows)
}

/** reference is optional — the backend generates one (TOPUP-YYYYMMDD-XXXX) when omitted. */
export function createTopUp(actor: string, input: { customer: string; amount: number; fundingAccount: string; reference?: string; remarks?: string }) {
  return post<TopUpRow>("create_topup", {
    actor, customer: input.customer, amount: input.amount, funding_account: input.fundingAccount,
    reference: input.reference, remarks: input.remarks,
  })
}

export function decideTopUp(actor: string, requestId: string, decision: "Approved" | "Rejected", comment?: string) {
  return post<TopUpRow>("decide_topup", { actor, request_id: requestId, decision, comment })
}

export function listGalanaCustomerNames() {
  return getGalanaCustomers()
}

// ── Galana portal: manual adjustments (maker-checker; approved credits and debits change the fuel wallet) ──

export type AdjustmentRow = {
  id: string
  customer: string
  direction: "Credit" | "Debit"
  amount: number
  reason: string
  status: "Pending Approval" | "Approved" | "Rejected"
  requestedBy: string
  requestedAt: string
  decidedBy: string | null
  decidedAt: string | null
  checkerComment: string | null
  walletChanged: boolean
}

export function listAdjustments(actor: string, status?: AdjustmentRow["status"]) {
  return get<{ rows: AdjustmentRow[] }>("adjustments", { actor, status }).then((r) => r.rows)
}

export function createAdjustment(actor: string, input: { customer: string; direction: "Credit" | "Debit"; amount: number; reason: string }) {
  return post<AdjustmentRow>("create_adjustment", { actor, ...input })
}

export function decideAdjustment(actor: string, requestId: string, decision: "Approved" | "Rejected", comment?: string) {
  return post<AdjustmentRow>("decide_adjustment", { actor, request_id: requestId, decision, comment })
}

// ── Galana portal: reversals of completed fuellings (maker-checker; approval recorded, wallet not changed yet) ──

export type ReversalRow = {
  id: string
  transaction: string
  customer: string
  amount: number
  reason: string
  status: "Pending Approval" | "Approved" | "Rejected"
  requestedBy: string
  requestedAt: string
  decidedBy: string | null
  decidedAt: string | null
  checkerComment: string | null
  walletChanged: boolean
}

export function listReversals(actor: string, status?: ReversalRow["status"]) {
  return get<{ rows: ReversalRow[] }>("reversals", { actor, status }).then((r) => r.rows)
}

export function createReversal(actor: string, input: { transaction: string; reason: string }) {
  return post<ReversalRow>("create_reversal", { actor, ...input })
}

export function decideReversal(actor: string, requestId: string, decision: "Approved" | "Rejected", comment?: string) {
  return post<ReversalRow>("decide_reversal", { actor, request_id: requestId, decision, comment })
}

// ── Galana portal: dealer settlements (provisional discount model) ──

export type CreditNoteSummary = { type: "UNDER_CANOPY" | "CONTRACTUAL"; amount: number; status: "PENDING" }

export type SettlementRow = {
  id: string
  reference: string
  date: string
  station: string
  vehicle: string | null
  litres: number
  gross: number
  underCanopyDiscount: number
  jaguarDiscount: number
  netPayableToDealer: number
  creditNotes: CreditNoteSummary[]
  status: "PENDING"
}

export function listSettlements(params: { search?: string; station?: string; fromDate?: string; toDate?: string; page?: number }) {
  return get<{ rows: SettlementRow[]; totalRows: number; pageSize: number; rates: { under_canopy: number; jaguar: number } | null; provisional?: boolean }>("settlements", {
    search: params.search,
    station: params.station,
    from_date: params.fromDate,
    to_date: params.toDate,
    page: params.page,
  })
}

/** One settlement (one completed fuelling), by its id. */
export function getSettlement(settlementId: string) {
  return get<SettlementRow>("settlement", { settlement_id: settlementId })
}

export type CreditNoteLine = {
  id: string
  settlement: string
  settlementId: string
  date: string
  station: string
  type: "UNDER_CANOPY" | "CONTRACTUAL"
  amount: number
  status: "PENDING"
}

export function listCreditNotes(params: { fromDate?: string; toDate?: string; page?: number }) {
  return get<{ rows: CreditNoteLine[]; totalRows: number; pageSize: number; totals: Record<string, number>; rates: { under_canopy: number; jaguar: number } }>("credit_notes", {
    from_date: params.fromDate,
    to_date: params.toDate,
    page: params.page,
  })
}

/** One credit note line, by `<settlement id>:<UNDER_CANOPY|CONTRACTUAL>`. */
export function getCreditNote(creditNoteId: string) {
  return get<CreditNoteLine & { vehicle: string | null; litres: number }>("credit_note", { credit_note_id: creditNoteId })
}


// ── Galana portal: OMC Portal Workflows (jpl_fuel_card/api/partner/portal_workflows.py) ──
// Each call runs in Frappe as `actor`, so Frappe's workflow rules decide what the user may do.

/** A workflow's Portal Code. Workflows are Frappe Workflow records; the portal learns them from the catalog. */
export type WorkflowCode = string

export type WorkflowField = {
  fieldname: string
  label: string
  fieldtype: string
  options: string | null
  required: boolean
  description: string | null
  /** Frappe depends_on / mandatory_depends_on, e.g. "eval:doc.ownership_type!='COCO'". */
  dependsOn: string | null
  mandatoryDependsOn: string | null
  /** Form section the field sits in on the doctype. */
  section?: string | null
  /** Existing values to suggest (categorical fields such as region). */
  suggestions?: string[] | null
  /** Readable labels for Select codes. */
  optionLabels?: Record<string, string> | null
  /** A phone number field (the doctype's `phone_fields`): checked before sending, stored as +2547... by the ERP. */
  phone?: boolean
  /** Hint for the empty input: the field's Placeholder (Customize Form), else the expected phone / email format. */
  placeholder?: string | null
  /** Choices set in Galana Settings (`<fieldname>_options`): shown as a list, the only values accepted. */
  choices?: string[] | null
  /** Link fields with Frappe link_filters: the records they may point to (null/absent = any record). */
  allowedValues?: string[] | null
  fields?: WorkflowField[]
}

export type WorkflowStateInfo = {
  state: string
  lane: string | null
  terminal: boolean
  style: string
  note: string | null
  /** Whose move it is: the OMC (in this portal), JPL (in the JPL ERP), or either. null when finished. */
  waitingOn: "OMC" | "JPL" | "OMC or JPL" | null
  /** A side path such as Returned or Escalated (reached only by a send-back). */
  branch: boolean
}

/** When the current state's automatic action is due, if it has one. */
export type WorkflowDue = { dueAt: string | null; dueAction: string | null }

export type WorkflowDefinition = {
  code: WorkflowCode
  label: string
  description: string
  doctype: string
  /** Portal section listing this workflow's requests (Workflow field "Portal Area"); null = Tasks only. */
  portalArea: string | null
  lanes: string[]
  states: WorkflowStateInfo[]
  transitions: { state: string; action: string; nextState: string; byOMC: boolean; system: boolean; commentRequired: boolean }[]
  canCreate: boolean
  createFields: WorkflowField[]
}

export type WorkflowRequestRow = WorkflowStateInfo & WorkflowDue & {
  id: string
  code: WorkflowCode
  workflow: string
  title: string
  canAct: boolean
  startedBy: string
  startedByName: string
  createdAt: string
  updatedAt: string
}

export type WorkflowAction = {
  action: string
  nextState: string
  inputs: WorkflowField[]
  commentRequired: boolean
  otp: boolean
  blockedReason: string | null
  /** "back": sends the request back or stops it; "forward": moves it on. */
  direction: "forward" | "back"
}

export type WorkflowTimelineEntry = { type: string; text: string; by: string; byName: string; at: string }

export type WorkflowRequestDetail = WorkflowStateInfo & WorkflowDue & {
  id: string
  code: WorkflowCode
  workflow: string
  title: string
  startedBy: string
  startedByName: string
  createdAt: string
  updatedAt: string
  data: Record<string, unknown>
  fields: Record<string, { label: string; fieldtype: string; options: string | null; optionLabels?: Record<string, string> | null }>
  /** Column labels and types of the request's child tables. */
  tables: Record<string, { fieldname: string; label: string; fieldtype: string; optionLabels?: Record<string, string> | null }[]>
  actions: WorkflowAction[]
  timeline: WorkflowTimelineEntry[]
}

export type WorkflowNotification = {
  id: string
  title: string
  body: string
  code: WorkflowCode | null
  requestId: string | null
  read: boolean
  createdAt: string
}

export function getWorkflowCatalog(actor: string) {
  return get<WorkflowDefinition[]>("workflow_catalog", { actor })
}

export function listWorkflowRequests(actor: string, params: { code?: WorkflowCode; scope?: "tasks" | "mine" | "all"; status?: "open" | "closed"; search?: string } = {}) {
  return get<{ rows: WorkflowRequestRow[] }>("workflow_requests", { actor, ...params }).then((r) => r.rows)
}

export function getWorkflowRequest(actor: string, code: WorkflowCode, requestId: string) {
  return get<WorkflowRequestDetail>("workflow_request", { actor, code, request_id: requestId })
}

export function getWorkflowTaskCounts(actor: string) {
  return get<{ total: number; byCode: Partial<Record<WorkflowCode, number>> }>("workflow_task_counts", { actor })
}

export function createWorkflowRequest(actor: string, code: WorkflowCode, data: Record<string, unknown>, submit = true) {
  return post<WorkflowRequestDetail>("workflow_create", { actor, code, data, submit })
}

export function applyWorkflowAction(
  actor: string,
  code: WorkflowCode,
  requestId: string,
  action: string,
  input: { comment?: string; data?: Record<string, unknown>; otp?: string } = {},
) {
  return post<WorkflowRequestDetail>("workflow_action", { actor, code, request_id: requestId, action, ...input })
}

export function requestWorkflowOtp(actor: string, code: WorkflowCode, requestId: string, action: string) {
  return post<{ sentTo: string; sms: boolean; expiresInMinutes: number; testCode?: string }>("workflow_request_otp", {
    actor, code, request_id: requestId, action,
  })
}

export function listWorkflowNotifications(actor: string) {
  return get<{ unread: number; rows: WorkflowNotification[] }>("workflow_notifications", { actor })
}

export function markWorkflowNotificationsRead(actor: string, notificationId?: string) {
  return post<{ ok: boolean }>("workflow_notifications_read", { actor, notification_id: notificationId })
}


/**
 * Uploads a file to Frappe as a private file and returns its URL for an Attach field. Frappe attaches
 * it to the request when the request is saved, so the people who can open the request can open it.
 */
export async function uploadPrivateFile(file: Blob, filename: string): Promise<{ fileUrl: string; fileName: string }> {
  const form = new FormData()
  form.append("file", file, filename)
  form.append("is_private", "1")
  const res = await fetch(`${baseUrl()}/api/method/upload_file`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getAccessToken()}` },
    body: form,
    cache: "no-store",
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.message?.file_url) {
    throw new FuelCardPartnerError(frappeErrorMessage(body) ?? "The file could not be uploaded", res.status || 502)
  }
  return { fileUrl: body.message.file_url, fileName: body.message.file_name ?? filename }
}

// ── OMC Portal part 2: station fueling (Frappe jpl_fuel_card: omc_workflows/fueling.py) ─────────────

export interface FuelingRow {
  name: string
  workflow_state: string
  station: string
  station_name: string | null
  vehicle_number: string | null
  fuel_type: string | null
  customer: string | null
  customer_kind: "Retail" | "Commercial" | null
  dispensed_amount: number | null
  dispensed_volume: number | null
  unit_price: number | null
  agreed_amount: number | null
  fms_reference: string | null
  etims_reference: string | null
  /** Private file URL of the scanned ETR copy, when the attendant attached one. */
  etr_copy: string | null
  started_on: string | null
  completed_on: string | null
  attendant: string | null
  ticket: string | null
}

export interface StatementLine {
  date: string | null
  type: "Top-up" | "Fueling"
  reference: string
  document: string
  description: string
  credit: number
  debit: number
  balance: number
}

export interface OmcStatement {
  opening: number
  closing: number
  credits: number
  debits: number
  lines: StatementLine[]
}

export interface FuelCardStatus {
  offline: boolean
  since: string | null
  reason: string | null
}

export function listFuelings(actor: string, params: { station?: string; status?: "open" | "completed"; fromDate?: string; toDate?: string } = {}) {
  return get<{ rows: FuelingRow[] }>("fuelings", {
    actor, station: params.station, status: params.status, from_date: params.fromDate, to_date: params.toDate,
  }).then((r) => r.rows)
}

export function getFuelingReceipt(actor: string, fueling: string) {
  return get<FuelingRow>("fueling_receipt", { actor, fueling })
}

export function getOmcStatement(actor: string, params: { fromDate?: string; toDate?: string } = {}) {
  return get<OmcStatement>("omc_statement", { actor, from_date: params.fromDate, to_date: params.toDate })
}

export function getFuelCardStatus() {
  return get<FuelCardStatus>("fuel_card_status", {})
}

// ── POS Creation: station users confirm training attendance (jpl_fuel_card/api/partner/v1.py pos_training_*) ──
// Public page /attend/[id]: the attendance QR code carries the room token `t`; an SMS link has none, so a code is needed.

export type TrainingAttendance = {
  request: string
  open: boolean
  station?: string
  pos?: string
  total?: number
  confirmed?: number
  /** The link carries the QR code's room token: the phone number alone confirms. */
  qr?: boolean
}

export type TrainingAttendanceConfirmed = TrainingAttendance & {
  attendee: string
  confirmedVia: "QR" | "OTP"
  confirmedOn: string
}

export function getTrainingAttendance(requestId: string, token?: string) {
  return get<TrainingAttendance>("pos_training_attendance", { request: requestId, token })
}

let erpTimeZone: { value: string | null; until: number } | null = null

/** The ERP's time zone (System Settings), so the portal shows times as the ERP does. Cached for 10 minutes. */
export async function getErpTimeZone(): Promise<string | null> {
  if (erpTimeZone && erpTimeZone.until > Date.now()) return erpTimeZone.value
  const value = await get<{ timeZone: string | null }>("display_settings", {}).then((r) => r.timeZone || null).catch(() => null)
  // Only an answer is cached: after a failure (ERP restarting, unreachable) the next page asks again.
  if (value) erpTimeZone = { value, until: Date.now() + 10 * 60 * 1000 }
  return value
}

/** Login page "Forgot password?": Frappe emails a reset link to the portal (same answer whether or not the email exists). */
export function requestPasswordReset(email: string) {
  return post<{ ok: true }>("request_password_reset", { email })
}

/** Reset page: Frappe checks the key (valid, unused, not expired) and its password policy. */
export function resetPasswordWithKey(key: string, newPassword: string) {
  return post<{ ok: true }>("reset_password_with_key", { key, new_password: newPassword })
}

export function confirmTrainingAttendance(requestId: string, input: { token?: string; phone: string; otp?: string }) {
  return post<TrainingAttendanceConfirmed>("pos_training_attend", { request: requestId, ...input })
}
