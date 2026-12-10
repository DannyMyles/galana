"use client"

import { Plus, Route, Trash } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useState } from "react"
import { uploadWorkflowFile } from "@/app/(portal)/workflows/actions"
import type { WorkflowField } from "@/lib/integrations/fuel-card-partner"
import type { LinkOptions } from "@/lib/data/workflows"

export type FieldValues = Record<string, unknown>
type Row = Record<string, unknown>

const NONE = "__none__"
const WIDE = new Set(["Small Text", "Text", "Table", "Long Text"])

/**
 * Evaluates a Frappe depends_on expression against the form values. Handles what doctypes use:
 * a bare fieldname, or "eval:" with doc.field compared (== / != / ===  / !==) to a quoted value,
 * joined by && / ||. Anything else counts as true; Frappe validates again on submit.
 * A "!=" test on a field that is still blank counts as false, so a dependent field waits until
 * the user has actually chosen (e.g. Dealer appears once ownership is CODO or DODO).
 */
export function evalDependsOn(expression: string | null | undefined, values: FieldValues): boolean {
  if (!expression) return true
  const expr = expression.trim()
  if (!expr.startsWith("eval:")) return Boolean(values[expr])
  const body = expr.slice(5).trim()
  const term = (t: string): boolean | null => {
    const m = t.trim().match(/^doc\.(\w+)\s*(===|!==|==|!=)\s*(['"])(.*)\3$/)
    if (m) {
      const current = String(values[m[1]] ?? "")
      const equal = current === m[4]
      if (m[2].startsWith("!")) return current !== "" && !equal
      return equal
    }
    const bare = t.trim().match(/^(!)?doc\.(\w+)$/)
    if (bare) return bare[1] ? !values[bare[2]] : Boolean(values[bare[2]])
    return null
  }
  const results = body.split("||").map((part) => part.split("&&").map(term))
  if (results.some((group) => group.includes(null))) return true
  return results.some((group) => group.every(Boolean))
}

/** Fields hidden by their depends_on, and the required flag including mandatory_depends_on. */
export function visibleFields(fields: WorkflowField[], values: FieldValues): WorkflowField[] {
  return fields
    .filter((f) => evalDependsOn(f.dependsOn, values))
    .map((f) => (f.mandatoryDependsOn && evalDependsOn(f.mandatoryDependsOn, values) ? { ...f, required: true } : f))
}

/** Initial values for a set of fields from an existing record (or empty). */
export function initialValues(fields: WorkflowField[], data: Record<string, unknown> = {}): FieldValues {
  const out: FieldValues = {}
  for (const f of fields) {
    const v = data[f.fieldname]
    if (f.fieldtype === "Table") out[f.fieldname] = Array.isArray(v) ? v.map((r) => ({ ...(r as Row) })) : []
    else if (f.fieldtype === "Check") out[f.fieldname] = v ? 1 : 0
    else out[f.fieldname] = v ?? ""
  }
  return out
}

/** First required field left empty, for an inline error before calling Frappe (which validates everything again). */
export function missingRequired(fields: WorkflowField[], values: FieldValues): string | null {
  for (const f of fields) {
    if (!f.required) continue
    const v = values[f.fieldname]
    if (f.fieldtype === "Table" ? !(Array.isArray(v) && v.length) : f.fieldtype === "Check" ? !v : v === "" || v === null || v === undefined) {
      return `${f.label} is required.`
    }
  }
  return null
}

/** Converts form strings to the types Frappe expects (numbers for Int/Float/Currency). */
export function toPayload(fields: WorkflowField[], values: FieldValues): FieldValues {
  const out: FieldValues = {}
  const convert = (f: WorkflowField, v: unknown) => {
    if (["Int", "Float", "Currency"].includes(f.fieldtype)) return v === "" || v === null ? null : Number(v)
    if (f.fieldtype === "Check") return v ? 1 : 0
    return v === "" ? null : v
  }
  for (const f of fields) {
    const v = values[f.fieldname]
    if (f.fieldtype === "Table") {
      out[f.fieldname] = ((v as Row[]) ?? []).map((row) => Object.fromEntries((f.fields ?? []).map((c) => [c.fieldname, convert(c, row[c.fieldname])])))
    } else {
      out[f.fieldname] = convert(f, v)
    }
  }
  return out
}

function SingleInput({ field, value, onChange, links, id }: { field: WorkflowField; value: unknown; onChange: (v: unknown) => void; links: LinkOptions; id: string }) {
  const str = value === null || value === undefined ? "" : String(value)
  switch (field.fieldtype) {
    case "Small Text":
    case "Text":
    case "Long Text":
      return <Textarea id={id} value={str} onChange={(e) => onChange(e.target.value)} />
    case "Int":
    case "Float":
    case "Currency":
      return <Input id={id} type="number" step={field.fieldtype === "Int" ? 1 : "any"} value={str} onChange={(e) => onChange(e.target.value)} />
    case "Date":
      return <Input id={id} type="date" value={str.slice(0, 10)} onChange={(e) => onChange(e.target.value)} />
    case "Check":
      return (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={Boolean(value)} onCheckedChange={(c) => onChange(c ? 1 : 0)} />
          {field.label}
        </label>
      )
    case "Select": {
      const options = (field.options ?? "").split("\n").filter(Boolean)
      const label = (o: string) => (field.optionLabels?.[o] ? `${o}: ${field.optionLabels[o]}` : o)
      return (
        <Select value={str || NONE} onValueChange={(v) => onChange(!v || v === NONE ? "" : v)}>
          <SelectTrigger id={id} className="w-full min-w-0" title={str ? label(str) : undefined}>
            <span className="min-w-0 truncate text-left"><SelectValue>{(v: string) => (v === NONE ? "Select…" : label(v))}</SelectValue></span>
          </SelectTrigger>
          <SelectContent>
            {!field.required && <SelectItem value={NONE}>—</SelectItem>}
            {options.map((o) => <SelectItem key={o} value={o}>{label(o)}</SelectItem>)}
          </SelectContent>
        </Select>
      )
    }
    case "Link": {
      const options = links[field.options ?? ""]
      if (!options) return <Input id={id} value={str} onChange={(e) => onChange(e.target.value)} />
      return (
        <Select value={str || NONE} onValueChange={(v) => onChange(!v || v === NONE ? "" : v)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue>{(v: string) => (v === NONE ? "Select…" : options.find((o) => o.value === v)?.label ?? v)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {!field.required && <SelectItem value={NONE}>—</SelectItem>}
            {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
          </SelectContent>
        </Select>
      )
    }
    case "Attach":
      return <FileInput id={id} value={str} onChange={onChange} />
    default:
      return (
        <>
          <Input
            id={id}
            type={field.options === "Email" ? "email" : "text"}
            value={str}
            onChange={(e) => onChange(e.target.value)}
            list={field.suggestions?.length ? `${id}-suggestions` : undefined}
            autoComplete={field.suggestions?.length ? "off" : undefined}
          />
          {field.suggestions?.length ? (
            <datalist id={`${id}-suggestions`}>
              {field.suggestions.map((s) => <option key={s} value={s} />)}
            </datalist>
          ) : null}
        </>
      )
  }
}

/** Uploads the chosen file to the ERP (private) and stores its URL in the field. */
function FileInput({ id, value, onChange }: { id: string; value: string; onChange: (v: unknown) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const form = new FormData()
      form.append("file", file)
      const uploaded = await uploadWorkflowFile(form)
      onChange(uploaded.fileUrl)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid gap-1">
      <Input id={id} type="file" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
      {busy && <span className="text-xs text-[#6A6C8C]">Uploading…</span>}
      {value && !busy && (
        <span className="flex items-center gap-2 text-xs text-[#3B3E63]">
          Attached: {value.split("/").pop()}
          <button type="button" className="text-[#D01A2F] hover:underline" onClick={() => onChange("")}>Remove</button>
        </span>
      )}
      {error && <span className="text-xs text-[#D01A2F]">{error}</span>}
    </div>
  )
}

function TableInput({ field, value, onChange, links, count }: { field: WorkflowField; value: Row[]; onChange: (v: Row[]) => void; links: LinkOptions; count?: number }) {
  const cols = field.fields ?? []
  const rows = value ?? []
  const intCols = cols.filter((c) => c.fieldtype === "Int")
  /** One row per unit of the related count (e.g. Number of Pumps): the first number column counts up, other numbers start at 1. */
  const fillFromCount = () => {
    const n = count ?? 0
    onChange(
      Array.from({ length: n }, (_, i) => ({
        ...blank(),
        ...(rows[i] ?? {}),
        ...(intCols[0] ? { [intCols[0].fieldname]: i + 1 } : {}),
        ...Object.fromEntries(intCols.slice(1).map((c) => [c.fieldname, rows[i]?.[c.fieldname] || 1])),
      })),
    )
  }
  const setCell = (i: number, key: string, v: unknown) => onChange(rows.map((r, idx) => (idx === i ? { ...r, [key]: v } : r)))
  const blank = () => Object.fromEntries(cols.map((c) => [c.fieldname, c.fieldtype === "Select" ? (c.options ?? "").split("\n").filter(Boolean)[0] ?? "" : ""]))
  return (
    <div className="grid gap-2">
      {rows.length === 0 && <p className="rounded-xl bg-[#F6F7FB] px-4 py-3 text-sm text-[#6A6C8C]">No rows yet.</p>}
      {rows.map((row, i) => (
        <div key={i} className="grid items-end gap-2 rounded-xl bg-[#F6F7FB] p-3" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr)) auto` }}>
          {cols.map((c) => (
            <div key={c.fieldname} className="grid gap-1">
              {i === 0 && <span className="text-xs text-[#6A6C8C]">{c.label}</span>}
              <SingleInput field={c} value={row[c.fieldname]} onChange={(v) => setCell(i, c.fieldname, v)} links={links} id={`${field.fieldname}-${i}-${c.fieldname}`} />
            </div>
          ))}
          <Button type="button" variant="ghost" size="icon" aria-label="Remove row" onClick={() => onChange(rows.filter((_, idx) => idx !== i))}>
            <Trash className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...rows, blank()])}>
          <Plus className="size-4" /> Add row
        </Button>
        {count && count > 0 && count !== rows.length ? (
          <Button type="button" variant="outline" size="sm" onClick={fillFromCount}>
            Set up {count} row{count === 1 ? "" : "s"}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/** "Use my current location" for forms with latitude and longitude fields. */
function LocationButton({ values, onChange }: { values: FieldValues; onChange: (values: FieldValues) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle")
  // Rendered the same on server and browser; location support is checked when clicked (avoids a hydration mismatch).
  return (
    <div className="sm:col-span-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={state === "busy"}
        onClick={() => {
          if (!navigator.geolocation) return setState("error")
          setState("busy")
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              onChange({ ...values, latitude: pos.coords.latitude.toFixed(6), longitude: pos.coords.longitude.toFixed(6) })
              setState("idle")
            },
            () => setState("error"),
            { enableHighAccuracy: true, timeout: 15000 },
          )
        }}
      >
        <Route className="size-4" /> {state === "busy" ? "Locating…" : "Use my current location"}
      </Button>
      {state === "error" && <span className="ml-2 text-xs text-[#D01A2F]">Location not available. Enter the coordinates.</span>}
    </div>
  )
}

function FieldBlock({ f, values, onChange, links }: { f: WorkflowField; values: FieldValues; onChange: (values: FieldValues) => void; links: LinkOptions }) {
  const id = `wf-${f.fieldname}`
  const set = (v: unknown) => onChange({ ...values, [f.fieldname]: v })
  return (
    <div className={`grid content-start gap-1.5 ${WIDE.has(f.fieldtype) ? "sm:col-span-2" : ""}`}>
      {f.fieldtype !== "Check" && (
        <Label htmlFor={id}>
          {f.label}
          {f.required && <span className="text-[#D01A2F]"> *</span>}
        </Label>
      )}
      {f.fieldtype === "Table" ? (
        <TableInput field={f} value={values[f.fieldname] as Row[]} onChange={set} links={links} count={Number(values[`number_of_${f.fieldname}`]) || undefined} />
      ) : (
        <SingleInput field={f} value={values[f.fieldname]} onChange={set} links={links} id={id} />
      )}
      {f.description && <p className="text-xs text-[#6A6C8C]">{f.description}</p>}
    </div>
  )
}

/** Fields grouped under the sections they have on the ERP form. */
export function WorkflowFields({
  fields,
  values,
  onChange,
  links,
}: {
  fields: WorkflowField[]
  values: FieldValues
  onChange: (values: FieldValues) => void
  links: LinkOptions
}) {
  const visible = visibleFields(fields, values)
  const sections: { title: string | null; fields: WorkflowField[] }[] = []
  for (const f of visible) {
    const title = f.section ?? null
    const last = sections[sections.length - 1]
    if (last && last.title === title) last.fields.push(f)
    else sections.push({ title, fields: [f] })
  }
  const hasLocation = visible.some((f) => f.fieldname === "latitude") && visible.some((f) => f.fieldname === "longitude")
  return (
    <div className="grid gap-6">
      {sections.map((section, i) => (
        <section key={`${section.title}-${i}`} className="grid gap-3">
          {section.title && sections.length > 1 && (
            <h3 className="border-b border-[#EEF0F8] pb-1.5 text-sm font-semibold text-[#0B0B33]">{section.title}</h3>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {section.fields.map((f) => <FieldBlock key={f.fieldname} f={f} values={values} onChange={onChange} links={links} />)}
            {hasLocation && section.fields.some((f) => f.fieldname === "latitude") && <LocationButton values={values} onChange={onChange} />}
          </div>
        </section>
      ))}
    </div>
  )
}
