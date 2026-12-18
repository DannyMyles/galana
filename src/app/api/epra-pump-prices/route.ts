// Relay for EPRA's public pump-prices page.
//
// The ERP's EPRA price sync (jpl_fuel_card.tasks.sync_epra_pump_prices) fetches
// www.epra.go.ke directly, and falls back to this route when its own network cannot
// reach EPRA. It only ever fetches that one public page, and the answer is cached at
// the edge for an hour, so it cannot be used to fetch anything else or to hammer EPRA.
//
// EPRA's page lists every pricing period ever published (several MB, and slow to
// download), so the relay sends back only the newest period's rows, in the same
// table markup (#datatable, from / to / town / petrol / diesel / kerosene) the ERP
// already reads.

const EPRA_PUMP_PRICES_URL = "https://www.epra.go.ke/pump-prices"

// Downloading EPRA's full page can take close to two minutes.
export const maxDuration = 300

type Row = { cells: string[]; from: number }

function cellText(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim()
}

// "15-12-2026" -> sortable number, or NaN.
function dayNumber(value: string): number {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value)
  return match ? Number(match[3] + match[2] + match[1]) : NaN
}

function latestRows(page: string): Row[] {
  const start = page.indexOf('id="datatable"')
  if (start < 0) return []
  const body = page.slice(page.indexOf("<tbody", start), page.indexOf("</tbody>", start))
  const rows: Row[] = []
  for (const tr of body.split(/<tr[\s>]/).slice(1)) {
    const cells = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => cellText(m[1]))
    const from = dayNumber(cells[0] ?? "")
    if (cells.length >= 6 && !Number.isNaN(from)) rows.push({ cells: cells.slice(0, 6), from })
  }
  const newest = Math.max(...rows.map((row) => row.from))
  return rows.filter((row) => row.from === newest)
}

function asTable(rows: Row[]): string {
  const body = rows
    .map((row) => `<tr>${row.cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
    .join("\n")
  return `<!DOCTYPE html><html><body><table id="datatable"><thead><tr><th>From</th><th>To</th><th>Town</th><th>Super</th><th>Diesel</th><th>Kerosene</th></tr></thead><tbody>\n${body}\n</tbody></table></body></html>`
}

export async function GET() {
  try {
    const response = await fetch(EPRA_PUMP_PRICES_URL, {
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Galana portal EPRA relay)" },
      signal: AbortSignal.timeout(280_000),
    })
    if (!response.ok) throw new Error(`EPRA answered ${response.status}`)
    const rows = latestRows(await response.text())
    if (!rows.length) throw new Error("EPRA's page has no readable price table")
    return new Response(asTable(rows), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return new Response(`Could not fetch EPRA pump prices: ${reason}`, {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    })
  }
}
