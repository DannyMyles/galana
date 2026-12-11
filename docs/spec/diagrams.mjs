const F = "font-family:Helvetica,Arial,sans-serif"
const box = (x, y, w, h, title, sub = "", fill = "#EEF1FF", stroke = "#1226AA", tc = "#000037") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>` +
  `<text x="${x + w / 2}" y="${y + (sub ? h / 2 - 3 : h / 2 + 4)}" text-anchor="middle" style="${F};font-size:11px;font-weight:700;fill:${tc}">${title}</text>` +
  (sub ? sub.split("|").map((s, i) => `<text x="${x + w / 2}" y="${y + h / 2 + 10 + i * 11}" text-anchor="middle" style="${F};font-size:9px;fill:#4a4d6b">${s}</text>`).join("") : "")
const group = (x, y, w, h, label, fill = "#F7F8FD", stroke = "#B9BEE0") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${fill}" stroke="${stroke}" stroke-dasharray="5 3"/><text x="${x + 10}" y="${y + 15}" style="${F};font-size:10px;font-weight:700;fill:#1226AA">${label}</text>`
const arrow = (x1, y1, x2, y2, label = "", dash = false, lx = 0, ly = -4) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#EB2239" stroke-width="1.4" ${dash ? 'stroke-dasharray="4 3"' : ""} marker-end="url(#ah)"/>` +
  (label ? `<text x="${(x1 + x2) / 2 + lx}" y="${(y1 + y2) / 2 + ly}" text-anchor="middle" style="${F};font-size:8.5px;fill:#333">${label}</text>` : "")
const defs = `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#EB2239"/></marker></defs>`
const wrap = (w, h, inner, cap) => `<figure><svg viewBox="0 0 ${w} ${h}" width="100%" xmlns="http://www.w3.org/2000/svg">${defs}${inner}</svg><figcaption>${cap}</figcaption></figure>`

export function architecture() {
  return wrap(760, 470,
    group(10, 10, 740, 62, "Users & devices") +
    box(25, 30, 130, 34, "Staff browsers", "Admin · Finance · Ops · Auditor", "#fff") +
    box(170, 30, 130, 34, "Station managers", "Validate & dispense", "#fff") +
    box(315, 30, 130, 34, "Jaguar customers", "Read-only fleet reports", "#fff") +
    box(560, 30, 175, 34, "POS terminals (JPL-issued)", "Device token auth", "#fff") +
    group(10, 92, 300, 92, "Galana Portal (Next.js — BFF)") +
    box(25, 112, 130, 60, "Server components", "Pages, tables, dashboards|render from API data", "#fff") +
    box(165, 112, 135, 60, "API client + session", "HttpOnly sid cookie|snake→camel mapper|CSV export proxy", "#fff") +
    group(330, 92, 420, 250, "Frappe bench — site: portal-erp.galana.co.ke") +
    box(345, 112, 190, 60, "galana_portal (custom app)", "Whitelisted API · DocTypes · Workflows|Permission hooks · Scheduler jobs", "#FFF1F3", "#EB2239") +
    box(550, 112, 185, 60, "ERPNext", "Accounts · Selling · Buying · Stock (Item)|Customer · Supplier · Company", "#fff") +
    box(345, 190, 190, 46, "Frappe framework", "Auth (sid/token) · RBAC · User Permission|Version/Activity Log · Notifications", "#fff") +
    box(550, 190, 185, 46, "Background workers", "default / short / long queues|Scheduler (cron) · frappe.enqueue", "#fff") +
    box(345, 256, 190, 62, "MariaDB", "Transactional store for all DocTypes|GL entries · Ledger · Audit", "#E9FBF6", "#0AC6A2") +
    box(550, 256, 185, 62, "Redis", "cache · queue · socketio|rate-limit counters · daily quote cache", "#E9FBF6", "#0AC6A2") +
    group(10, 360, 740, 100, "External services") +
    box(25, 384, 150, 62, "Jaguar API", "Tickets · balances · redemptions|reconciliation feed", "#fff", "#F55C00") +
    box(195, 384, 150, 62, "JPL OMC API", "Station onboarding sync|POS device management", "#fff", "#F55C00") +
    box(365, 384, 150, 62, "SMTP / SMS gateway", "Email & SMS notifications|OTP delivery (optional)", "#fff", "#F55C00") +
    box(535, 384, 200, 62, "API Ninjas (quotes)", "Dashboard quote card|server-side only, cached 24 h", "#fff", "#F55C00") +
    arrow(90, 64, 90, 112, "HTTPS", false, 20) + arrow(235, 64, 235, 112) + arrow(380, 64, 250, 112) +
    arrow(300, 142, 345, 142, "", false) +
    arrow(647, 64, 647, 92, "HTTPS + token", false, 50) +
    arrow(440, 172, 440, 190) + arrow(640, 172, 640, 190) + arrow(440, 236, 440, 256) + arrow(640, 236, 640, 256) +
    arrow(535, 142, 550, 142) +
    arrow(540, 360, 540, 342, "Integration traffic — REST out, signed webhooks in", true, 125, 6),
    "Figure 1 — Logical architecture. Solid arrows are synchronous calls; dashed arrows are integration traffic handled by the galana_portal app.")
}

export function sequence() {
  const P = [["POS terminal", 80], ["Frappe API (galana_portal)", 260], ["ERPNext / DB", 440], ["Jaguar API", 620]]
  let s = ""
  for (const [n, x] of P) s += `<rect x="${x - 78}" y="8" width="156" height="26" rx="6" fill="#1226AA"/><text x="${x}" y="25" text-anchor="middle" style="${F};font-size:10px;font-weight:700;fill:#fff">${n}</text><line x1="${x}" y1="34" x2="${x}" y2="440" stroke="#B9BEE0" stroke-dasharray="4 3"/>`
  const msgs = [
    [0, 1, "1 POST pos.validate_ticket {otp|qr}", 58],
    [1, 2, "2 lookup ticket, station, product, EPRA price", 78],
    [1, 3, "3 (live) Validate/Get ticket + balance", 98, true],
    [1, 0, "4 ticket details + limits", 118, true],
    [0, 1, "5 POST pos.authorise {ticket, qty, Idempotency-Key}", 148],
    [1, 2, "6 lock wallet FOR UPDATE, check limits, create Txn (AUTHORISED)", 168],
    [1, 0, "7 transaction id (or FAILED + reason)", 188, true],
    [0, 1, "8 POST pos.start_fuelling", 218],
    [1, 2, "9 Txn → FUELLING_IN_PROGRESS + event", 238],
    [0, 1, "10 POST pos.complete {dispensed_qty}", 268],
    [1, 2, "11 one DB txn: Txn COMPLETED, wallet ledger debit, ticket balance,", 288],
    [1, 2, "    Dealer Settlement, 2 discount Credit Notes, audit", 300],
    [1, 3, "12 enqueue Confirm redemption (retry w/ backoff)", 330, true],
    [3, 1, "13 ack → Txn.jaguar_sync_status = SYNCED", 350, true],
    [1, 0, "14 receipt payload", 378, true],
  ]
  for (const [a, b, t, y, d] of msgs) {
    const x1 = P[a][1], x2 = P[b][1]
    s += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${d ? "#888" : "#EB2239"}" stroke-width="1.3" ${d ? 'stroke-dasharray="4 3"' : ""} marker-end="url(#ah)"/><text x="${(x1 + x2) / 2}" y="${y - 4}" text-anchor="middle" style="${F};font-size:8.5px;fill:#222">${t}</text>`
  }
  return wrap(700, 450, s, "Figure 2 — Ticket redemption sequence (validate → authorise → dispense → complete). Steps 6 and 11 execute inside a single database transaction with a row lock on the wallet.")
}

export function stateMachine() {
  const node = (x, y, t, fill = "#EEF1FF", stroke = "#1226AA") => `<rect x="${x}" y="${y}" width="112" height="30" rx="15" fill="${fill}" stroke="${stroke}"/><text x="${x + 56}" y="${y + 19}" text-anchor="middle" style="${F};font-size:8.5px;font-weight:700;fill:#000037">${t}</text>`
  const a = (x1, y1, x2, y2, d) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${d ? "#888" : "#EB2239"}" stroke-width="1.2" ${d ? 'stroke-dasharray="4 3"' : ""} marker-end="url(#ah)"/>`
  const ex = "#FFF1F3", exs = "#EB2239"
  return wrap(760, 300,
    node(10, 20, "INITIATED") + node(142, 20, "TICKET_VALIDATED") + node(274, 20, "FUEL_AUTH_PENDING") + node(406, 20, "AUTHORISED") + node(538, 20, "FUELLING_IN_PROGRESS") + node(650, 20, "COMPLETED", "#E9FBF6", "#0AC6A2") +
    a(122, 35, 142, 35) + a(254, 35, 274, 35) + a(386, 35, 406, 35) + a(518, 35, 538, 35) + a(650, 35, 650, 35) + a(650, 35, 650, 35) +
    `<line x1="638" y1="35" x2="650" y2="35" stroke="#EB2239" stroke-width="1.2" marker-end="url(#ah)"/>` +
    node(10, 110, "REJECTED", ex, exs) + node(142, 110, "CANCELLED", ex, exs) + node(274, 110, "EXPIRED", ex, exs) + node(406, 110, "FAILED", ex, exs) +
    node(538, 110, "PENDING_RECONCILIATION", "#FFF8DC", "#F5C400") + node(650, 110, "REVERSED", ex, exs) +
    a(66, 50, 66, 110, true) + a(198, 50, 198, 110, true) + a(330, 50, 330, 110, true) + a(462, 50, 462, 110, true) + a(594, 50, 594, 110, true) + a(706, 50, 706, 110) +
    `<text x="10" y="180" style="${F};font-size:9.5px;fill:#333">Legal transitions (everything else is rejected with ILLEGAL_TRANSITION):</text>` +
    ["INITIATED → TICKET_VALIDATED | REJECTED | FAILED | CANCELLED | EXPIRED", "TICKET_VALIDATED → FUEL_AUTHORISATION_PENDING | REJECTED | FAILED | CANCELLED | EXPIRED", "FUEL_AUTHORISATION_PENDING → AUTHORISED | REJECTED | FAILED | CANCELLED | EXPIRED", "AUTHORISED → FUELLING_IN_PROGRESS | CANCELLED | EXPIRED | FAILED | PENDING_RECONCILIATION", "FUELLING_IN_PROGRESS → COMPLETED | CANCELLED | FAILED | PENDING_RECONCILIATION", "COMPLETED → REVERSED | PENDING_RECONCILIATION", "PENDING_RECONCILIATION → COMPLETED | FAILED | CANCELLED | REVERSED | AUTHORISED", "FAILED → AUTHORISED (retry) | PENDING_RECONCILIATION      REJECTED, CANCELLED, EXPIRED, REVERSED → terminal"].map((t, i) => `<text x="14" y="${198 + i * 12}" style="${F};font-size:8.6px;fill:#222">${t}</text>`).join(""),
    "Figure 3 — Fuel transaction state machine. Solid = happy path / approved reversal; dashed = exception exits.")
}

export function er() {
  const cols = [10, 160, 310, 460, 610], W = 135, H = 34, ry = (j) => 20 + j * 82
  const cell = (c, r) => ({ x: cols[c], y: ry(r) })
  const items = [
    [0, 0, "Company", "ERPNext", "#fff"], [1, 0, "Customer", "ERPNext + custom fields", "#fff"], [2, 0, "Item (fuel product)", "ERPNext", "#fff"], [3, 0, "Item Price (EPRA)", "ERPNext", "#fff"], [4, 0, "Supplier", "ERPNext", "#fff"],
    [0, 1, "Galana Vehicle", "custom"], [1, 1, "Galana Fuel Wallet", "1 per Customer"], [2, 1, "Galana Fuel Ticket", ""], [3, 1, "Galana Station", "+ Station Product"], [4, 1, "Galana Dealer", "→ Supplier"],
    [0, 2, "Top Up Request", "workflow"], [1, 2, "Wallet Ledger Entry", "immutable"], [2, 2, "Galana Fuel Transaction", "+ Event child"], [3, 2, "Galana POS Device", ""], [4, 2, "Approved SW Version", ""],
    [0, 3, "Wallet Adjustment", "workflow"], [1, 3, "Galana Credit Note", "workflow"], [2, 3, "Dealer Settlement", ""], [3, 3, "Transaction Reversal", "workflow"], [4, 3, "Exception Item", ""],
    [0, 4, "Payment Entry / Journal", "ERPNext", "#fff"], [1, 4, "Sales / Purchase Invoice", "ERPNext", "#fff"], [2, 4, "Reconciliation Record", ""], [3, 4, "Ticket Validation", ""], [4, 4, "Audit · Integration Log", "immutable / ops"],
  ]
  const edges = [[0,0,1,0],[1,0,1,1],[1,0,0,1],[1,0,2,1],[2,0,2,1],[2,0,3,0],[1,1,1,2],[1,1,0,2],[0,2,1,2],[0,3,1,2],[2,1,2,2],[3,1,2,2],[3,1,3,2],[3,1,4,1],[4,0,4,1],[3,2,4,2],[1,2,2,2],[2,2,2,3],[2,2,3,3],[2,2,4,3],[1,3,2,3],[0,3,0,4],[1,3,1,4],[2,3,1,4],[2,4,4,3],[2,1,3,4]]
  const c = (col, row) => ({ x: cols[col] + W / 2, y: ry(row) + H / 2 })
  const lines = edges.map(([a, b, c2, d]) => { const p1 = c(a, b), p2 = c(c2, d); return `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="#8A90C4" stroke-width="1.2"/>` }).join("")
  const boxes = items.map(([col, row, t, sub, f]) => box(cols[col], ry(row), W, H, t, sub, f || "#EEF1FF")).join("")
  return wrap(760, 400, lines + boxes, "Figure 4 — Entity overview. Lines show the principal Link relationships (exact link fields are in §4.3). White boxes are standard ERPNext DocTypes; every custom DocType also links to Company.")
}
