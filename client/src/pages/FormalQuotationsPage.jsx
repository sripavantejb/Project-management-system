import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  FileText,
  Plus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { api, useAuthStore } from '../lib/api'
import { formatInr } from '../lib/format'
import { FormalQuoteDocument } from '../components/billing/FormalQuoteDocument'
import { Button, Select, toast } from '../components/ui'
import { cn } from '../lib/utils'

const EMPTY_LINE = {
  product: '',
  materialFinish: '',
  length: 0,
  height: 0,
  sft: 0,
  rate: 0,
  amount: 0,
  complementary: false,
  note: '',
}

const EMPTY_ROOM = {
  name: '',
  kind: 'woodwork',
  accessoriesAmount: 0,
  items: [{ ...EMPTY_LINE }],
}

const ROOM_KINDS = [
  { value: 'woodwork', label: 'Woodwork' },
  { value: 'false_ceiling', label: 'False ceiling' },
  { value: 'electrical', label: 'Electrical' },
  { value: 'misc', label: 'Miscellaneous' },
  { value: 'other', label: 'Other' },
]

function fmtDateInput(d) {
  if (!d) return ''
  try {
    return new Date(d).toISOString().slice(0, 10)
  } catch {
    return ''
  }
}

function lineAmount(it) {
  if (it.complementary) return 0
  const length = Number(it.length) || 0
  const height = Number(it.height) || 0
  let sft = Number(it.sft) || 0
  if ((!sft || sft <= 0) && length && height) sft = length * height
  const rate = Number(it.rate) || 0
  if (sft > 0 && rate > 0) return sft * rate
  return Number(it.amount) || 0
}

function computePreview(q) {
  if (!q) return null
  const rooms = (q.rooms || []).map((room) => {
    const items = (room.items || []).map((it) => {
      const length = Number(it.length) || 0
      const height = Number(it.height) || 0
      let sft = Number(it.sft) || 0
      if ((!sft || sft <= 0) && length && height) sft = Number((length * height).toFixed(3))
      const rate = Number(it.rate) || 0
      const amount = lineAmount({ ...it, sft, rate, length, height })
      return { ...it, length, height, sft, rate, amount }
    })
    const woodWorks = items.reduce(
      (s, it) => s + (it.complementary ? 0 : Number(it.amount) || 0),
      0,
    )
    const accessoriesAmount = Number(room.accessoriesAmount) || 0
    return {
      ...room,
      items,
      woodWorks,
      accessoriesAmount,
      amount: woodWorks + accessoriesAmount,
    }
  })
  const subtotal = rooms.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const paymentSchedule = (q.paymentSchedule || []).map((p) => {
    const percent = Number(p.percent) || 0
    return {
      ...p,
      percent,
      amount: Math.round((subtotal * percent) / 100),
    }
  })
  return {
    ...q,
    rooms,
    paymentSchedule,
    subtotal,
    grandTotal: subtotal,
  }
}

function Field({ label, value, onChange, className, type = 'text', placeholder }) {
  return (
    <label className={cn('block', className)}>
      <span className="text-[10px] font-semibold uppercase tracking-wide text-secondary">
        {label}
      </span>
      <input
        type={type}
        value={value ?? ''}
        onChange={(e) =>
          onChange(type === 'number' ? e.target.value : e.target.value)
        }
        placeholder={placeholder}
        className="mt-0.5 h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-[13px] outline-none focus:border-accent"
      />
    </label>
  )
}

function TextArea({ label, value, onChange, rows = 3 }) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-secondary">
        {label}
      </span>
      <textarea
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="mt-0.5 w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-[13px] outline-none focus:border-accent"
      />
    </label>
  )
}

function SectionTitle({ children }) {
  return (
    <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-secondary">
      {children}
    </p>
  )
}

export function FormalQuotationsPage({ projectId = null } = {}) {
  const tenant = useAuthStore((s) => s.tenant)
  const qc = useQueryClient()
  const [selectedId, setSelectedId] = useState('')
  const [draft, setDraft] = useState(null)
  const scoped = !!projectId

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const open = params.get('open')
    if (open) setSelectedId(open)
  }, [])

  const { data, isLoading } = useQuery({
    queryKey: ['formal-quotations', projectId || 'all'],
    queryFn: () =>
      api(
        projectId
          ? `/formal-quotations?projectId=${encodeURIComponent(projectId)}`
          : '/formal-quotations',
      ),
  })
  const quotations = data?.quotations || []

  const { data: detail } = useQuery({
    queryKey: ['formal-quotation', selectedId],
    queryFn: () => api(`/formal-quotations/${selectedId}`),
    enabled: !!selectedId,
  })

  useEffect(() => {
    if (detail?.quotation) {
      const q = detail.quotation
      const titleBand =
        !q.titleBand || /^project summary$/i.test(String(q.titleBand).trim())
          ? 'Quotation'
          : q.titleBand
      setDraft({
        ...q,
        titleBand,
        subtitleBand: '',
        quoteDate: fmtDateInput(q.quoteDate),
        customer: q.customer || {},
        rooms: q.rooms?.length
          ? q.rooms.map((r) => ({
              ...r,
              items: r.items?.length ? r.items : [{ ...EMPTY_LINE }],
            }))
          : [{ ...EMPTY_ROOM, items: [{ ...EMPTY_LINE }] }],
        paymentSchedule: (q.paymentSchedule || []).map((p) => {
          const label = String(p.label || '').trim()
          const legacy =
            /^subtotal$/i.test(label) ||
            /^0\.00\s*%$/i.test(label) ||
            /^total$/i.test(label)
          return { ...p, label: legacy ? '' : p.label }
        }),
        specialNotes: q.specialNotes || [],
        clientScope: q.clientScope || [],
        specifications: q.specifications || [],
        termsAndConditions: q.termsAndConditions || [],
        specialNotesTitle:
          q.specialNotesTitle || 'Special Notes and Instructions',
        paymentDetailsTitle: q.paymentDetailsTitle || 'Payment details',
        clientScopeTitle:
          q.clientScopeTitle || "Client's Scope Of work Details",
        termsTitle: q.termsTitle || 'Terms & Conditions',
        roomSummaryLabel: q.roomSummaryLabel || 'Room Summary',
      })
    }
  }, [detail])

  const preview = useMemo(() => computePreview(draft), [draft])

  const createBlank = useMutation({
    mutationFn: () =>
      api('/formal-quotations', {
        method: 'POST',
        body: JSON.stringify({
          // Server assigns the next free Q-n (avoids project-scoped collisions)
          rooms: [
            {
              name: 'Kitchen',
              kind: 'woodwork',
              accessoriesAmount: 0,
              items: [{ ...EMPTY_LINE }],
            },
          ],
          ...(projectId ? { projectId } : {}),
        }),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['formal-quotations'] })
      setSelectedId(res.quotation._id)
      toast('Quotation created', { type: 'success' })
    },
    onError: (e) => toast(e.message, { type: 'error' }),
  })

  const duplicate = useMutation({
    mutationFn: (id) => api(`/formal-quotations/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['formal-quotations'] })
      setSelectedId(String(res.quotation._id))
      setDraft(null)
      toast('Quotation copied as a draft', { type: 'success' })
    },
    onError: (error) => toast(error.message, { type: 'error' }),
  })

  const save = useMutation({
    mutationFn: () =>
      api(`/formal-quotations/${selectedId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...computePreview(draft),
          ...(projectId ? { projectId } : {}),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['formal-quotations'] })
      qc.invalidateQueries({ queryKey: ['formal-quotation', selectedId] })
      toast('Quotation saved', { type: 'success' })
    },
    onError: (e) => toast(e.message, { type: 'error' }),
  })

  const remove = useMutation({
    mutationFn: () =>
      api(`/formal-quotations/${selectedId}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['formal-quotations'] })
      setSelectedId('')
      setDraft(null)
      toast('Quotation deleted', { type: 'success' })
    },
    onError: (e) => toast(e.message, { type: 'error' }),
  })

  const setCustomer = (field, value) => {
    setDraft((d) => ({
      ...d,
      customer: { ...(d.customer || {}), [field]: value },
    }))
  }

  const setRoom = (ri, patch) => {
    setDraft((d) => {
      const rooms = [...(d.rooms || [])]
      rooms[ri] = { ...rooms[ri], ...patch }
      return { ...d, rooms }
    })
  }

  const setLine = (ri, li, patch) => {
    setDraft((d) => {
      const rooms = [...(d.rooms || [])]
      const items = [...(rooms[ri].items || [])]
      const next = { ...items[li], ...patch }
      if ('length' in patch || 'height' in patch) {
        const length = Number(next.length) || 0
        const height = Number(next.height) || 0
        if (length && height) {
          next.sft = Number((length * height).toFixed(3))
        }
      }
      if (
        'length' in patch ||
        'height' in patch ||
        'sft' in patch ||
        'rate' in patch ||
        'complementary' in patch
      ) {
        next.amount = lineAmount(next)
      }
      items[li] = next
      rooms[ri] = { ...rooms[ri], items }
      return { ...d, rooms }
    })
  }

  const printQuote = () => window.print()

  return (
    <div className="min-h-full bg-[var(--bg-canvas)] print:bg-white">
      <div className="mx-auto max-w-[1800px] p-4 md:p-6 lg:p-8 print:p-0">
        <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">
          {!scoped ? (
            <Link
              to="/billing"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-secondary hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Billing
            </Link>
          ) : null}
          <div className="min-w-0 flex-1">
            <h1 className="text-[20px] font-semibold text-primary">
              Formal quotations
            </h1>
            <p className="text-[13px] text-secondary">
              {scoped
                ? 'Project quotations — customize on the left, live preview on the right'
                : 'Customize on the left — quotation generates live on the right'}
            </p>
          </div>
          <Button
            loading={createBlank.isPending}
            onClick={() => createBlank.mutate()}
          >
            <Plus className="h-4 w-4" />
            New quotation
          </Button>
        </div>

        <div className="grid gap-4 print:block xl:grid-cols-[220px_minmax(0,1fr)_minmax(420px,1.05fr)]">
          <aside className="rounded-xl border border-border bg-surface p-3 print:hidden xl:max-h-[calc(100vh-8rem)] xl:overflow-y-auto">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-secondary">
              Quotations
            </p>
            {isLoading ? (
              <p className="text-[13px] text-secondary">Loading…</p>
            ) : !quotations.length ? (
              <p className="text-[13px] text-secondary">No quotations yet.</p>
            ) : (
              <ul className="space-y-1">
                {quotations.map((q) => (
                  <button
                    key={q._id}
                    type="button"
                    onClick={() => setSelectedId(String(q._id))}
                    className={cn(
                      'w-full rounded-lg border px-3 py-2 text-left transition',
                      String(q._id) === selectedId
                        ? 'border-accent bg-accent/10'
                        : 'border-transparent hover:bg-surface-raised',
                    )}
                  >
                    <p className="text-[13px] font-semibold text-primary">
                      {q.quoteNumber}
                    </p>
                    <p className="truncate text-[11px] text-secondary">
                      {q.customer?.name || '—'} · {formatInr(q.grandTotal)}
                    </p>
                  </button>
                ))}
              </ul>
            )}
          </aside>

          {!draft ? (
            <div className="flex min-h-[400px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface p-8 text-center print:hidden xl:col-span-2">
              <FileText className="h-10 w-10 text-secondary" />
              <p className="mt-3 text-[14px] font-medium text-primary">
                Select or create a quotation
              </p>
              <p className="mt-1 max-w-sm text-[13px] text-secondary">
                Edit fields on one side and see the woodwork / false-ceiling
                quotation generate instantly on the other — same workflow as tax
                invoices.
              </p>
            </div>
          ) : (
            <>
              <div className="flex min-h-0 flex-col rounded-xl border border-border bg-surface print:hidden xl:max-h-[calc(100vh-8rem)]">
                <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-3">
                  <p className="mr-auto text-[13px] font-semibold text-primary">
                    Customize
                  </p>
                  <Button
                    size="sm"
                    loading={save.isPending}
                    onClick={() => save.mutate()}
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={duplicate.isPending || save.isPending || String(draft._id) !== selectedId}
                    onClick={() => duplicate.mutate(selectedId)}
                  >
                    Duplicate
                  </Button>
                  <Button size="sm" variant="secondary" onClick={printQuote}>
                    <Printer className="h-3.5 w-3.5" />
                    Print / PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (window.confirm('Delete this quotation?')) {
                        remove.mutate()
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="space-y-5 overflow-y-auto p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Quote number"
                      value={draft.quoteNumber}
                      onChange={(v) => setDraft({ ...draft, quoteNumber: v })}
                    />
                    <Field
                      label="Quote date"
                      type="date"
                      value={draft.quoteDate}
                      onChange={(v) => setDraft({ ...draft, quoteDate: v })}
                    />
                    <Field
                      label="Customer ID"
                      value={draft.customerId}
                      onChange={(v) => setDraft({ ...draft, customerId: v })}
                    />
                    <Field
                      label="Company name"
                      value={draft.companyName}
                      onChange={(v) => setDraft({ ...draft, companyName: v })}
                    />
                    <Field
                      label="Title heading"
                      value={draft.titleBand || 'Quotation'}
                      onChange={(v) => setDraft({ ...draft, titleBand: v })}
                      placeholder="Quotation"
                    />
                    <Field
                      label="Room summary label"
                      value={draft.roomSummaryLabel || 'Room Summary'}
                      onChange={(v) =>
                        setDraft({ ...draft, roomSummaryLabel: v })
                      }
                    />
                  </div>

                  <div>
                    <SectionTitle>Customer</SectionTitle>
                    <div className="space-y-2">
                      <Field
                        label="Name"
                        value={draft.customer?.name}
                        onChange={(v) => setCustomer('name', v)}
                      />
                      <TextArea
                        label="Address"
                        value={draft.customer?.address}
                        onChange={(v) => setCustomer('address', v)}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Field
                          label="Flat no."
                          value={draft.customer?.flatNo}
                          onChange={(v) => setCustomer('flatNo', v)}
                        />
                        <Field
                          label="Phone"
                          value={draft.customer?.phone}
                          onChange={(v) => setCustomer('phone', v)}
                        />
                      </div>
                      <Field
                        label="Email"
                        value={draft.customer?.email}
                        onChange={(v) => setCustomer('email', v)}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <SectionTitle>Rooms & line items</SectionTitle>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            rooms: [
                              ...(d.rooms || []),
                              {
                                ...EMPTY_ROOM,
                                name: `Room ${(d.rooms || []).length + 1}`,
                                items: [{ ...EMPTY_LINE }],
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add room
                      </Button>
                    </div>

                    <div className="space-y-4">
                      {(draft.rooms || []).map((room, ri) => (
                        <div
                          key={room._id || ri}
                          className="rounded-lg border border-border bg-[var(--bg-canvas)] p-3"
                        >
                          <div className="mb-2 flex flex-wrap items-start gap-2">
                            <input
                              value={room.name || ''}
                              onChange={(e) =>
                                setRoom(ri, { name: e.target.value })
                              }
                              placeholder="Room name"
                              className="h-8 min-w-0 flex-1 rounded border border-border bg-surface px-2 text-[12px] font-semibold"
                            />
                            <select
                              value={room.kind || 'woodwork'}
                              onChange={(e) =>
                                setRoom(ri, { kind: e.target.value })
                              }
                              className="h-8 rounded border border-border bg-surface px-2 text-[12px]"
                            >
                              {ROOM_KINDS.map((k) => (
                                <option key={k.value} value={k.value}>
                                  {k.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((d) => ({
                                  ...d,
                                  rooms: d.rooms.filter((_, j) => j !== ri),
                                }))
                              }
                              className="shrink-0 text-secondary hover:text-red-600"
                              aria-label="Remove room"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          <Field
                            label="Accessories amount"
                            type="number"
                            value={room.accessoriesAmount ?? 0}
                            onChange={(v) =>
                              setRoom(ri, {
                                accessoriesAmount: Number(v) || 0,
                              })
                            }
                            className="mb-2"
                          />

                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-secondary">
                              Line items
                            </p>
                            <button
                              type="button"
                              className="text-[12px] font-semibold text-accent"
                              onClick={() =>
                                setRoom(ri, {
                                  items: [
                                    ...(room.items || []),
                                    { ...EMPTY_LINE },
                                  ],
                                })
                              }
                            >
                              + Add line
                            </button>
                          </div>

                          <div className="space-y-2">
                            {(room.items || []).map((it, li) => (
                              <div
                                key={it._id || li}
                                className="rounded-md border border-border bg-surface p-2"
                              >
                                <div className="mb-1.5 flex gap-2">
                                  <input
                                    value={it.product || ''}
                                    onChange={(e) =>
                                      setLine(ri, li, {
                                        product: e.target.value,
                                      })
                                    }
                                    placeholder="Product / particulars"
                                    className="h-8 min-w-0 flex-1 rounded border border-border px-2 text-[12px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRoom(ri, {
                                        items: room.items.filter(
                                          (_, j) => j !== li,
                                        ),
                                      })
                                    }
                                    className="text-secondary hover:text-red-600"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <textarea
                                  value={it.materialFinish || ''}
                                  onChange={(e) =>
                                    setLine(ri, li, {
                                      materialFinish: e.target.value,
                                    })
                                  }
                                  placeholder="Material finish"
                                  rows={2}
                                  className="mb-1.5 w-full rounded border border-border px-2 py-1 text-[12px]"
                                />
                                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                                  <Field
                                    label="L"
                                    type="number"
                                    value={it.length ?? 0}
                                    onChange={(v) =>
                                      setLine(ri, li, {
                                        length: Number(v) || 0,
                                      })
                                    }
                                  />
                                  <Field
                                    label="H"
                                    type="number"
                                    value={it.height ?? 0}
                                    onChange={(v) =>
                                      setLine(ri, li, {
                                        height: Number(v) || 0,
                                      })
                                    }
                                  />
                                  <Field
                                    label="SFT"
                                    type="number"
                                    value={it.sft ?? 0}
                                    onChange={(v) =>
                                      setLine(ri, li, {
                                        sft: Number(v) || 0,
                                      })
                                    }
                                  />
                                  <Field
                                    label="Rate"
                                    type="number"
                                    value={it.rate ?? 0}
                                    onChange={(v) =>
                                      setLine(ri, li, {
                                        rate: Number(v) || 0,
                                      })
                                    }
                                  />
                                  <div className="flex flex-col justify-end">
                                    <span className="text-[10px] font-semibold uppercase tracking-wide text-secondary">
                                      Amount
                                    </span>
                                    <p className="flex h-9 items-center text-[12px] font-semibold tabular-nums">
                                      {it.complementary
                                        ? 'comp.'
                                        : formatInr(it.amount || 0)}
                                    </p>
                                  </div>
                                  <label className="flex items-end gap-1.5 pb-2 text-[11px]">
                                    <input
                                      type="checkbox"
                                      checked={!!it.complementary}
                                      onChange={(e) =>
                                        setLine(ri, li, {
                                          complementary: e.target.checked,
                                        })
                                      }
                                    />
                                    Free
                                  </label>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-right text-[14px] font-semibold tabular-nums text-accent">
                      Grand total: {formatInr(preview?.grandTotal || 0)}
                    </p>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <SectionTitle>Payment schedule</SectionTitle>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            paymentSchedule: [
                              ...(d.paymentSchedule || []),
                              { label: '', percent: 0, amount: 0 },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {(draft.paymentSchedule || []).map((p, i) => (
                        <div
                          key={p._id || i}
                          className="flex flex-wrap items-start gap-2 rounded-lg border border-border p-2"
                        >
                          <input
                            value={p.label || ''}
                            onChange={(e) => {
                              const paymentSchedule = [
                                ...(draft.paymentSchedule || []),
                              ]
                              paymentSchedule[i] = {
                                ...p,
                                label: e.target.value,
                              }
                              setDraft({ ...draft, paymentSchedule })
                            }}
                            placeholder="Label (optional)"
                            className="h-8 min-w-0 flex-1 rounded border border-border px-2 text-[12px]"
                          />
                          <input
                            type="number"
                            value={p.percent ?? 0}
                            onChange={(e) => {
                              const paymentSchedule = [
                                ...(draft.paymentSchedule || []),
                              ]
                              paymentSchedule[i] = {
                                ...p,
                                percent: Number(e.target.value) || 0,
                              }
                              setDraft({ ...draft, paymentSchedule })
                            }}
                            className="h-8 w-16 rounded border border-border px-2 text-[12px]"
                            title="Percent"
                            placeholder="%"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((d) => ({
                                ...d,
                                paymentSchedule: d.paymentSchedule.filter(
                                  (_, j) => j !== i,
                                ),
                              }))
                            }
                            className="text-secondary hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <SectionTitle>Special notes</SectionTitle>
                    <Field
                      label="Section heading"
                      value={
                        draft.specialNotesTitle ||
                        'Special Notes and Instructions'
                      }
                      onChange={(v) =>
                        setDraft({ ...draft, specialNotesTitle: v })
                      }
                      className="mb-2"
                    />
                    <Field
                      label="Payment section heading"
                      value={draft.paymentDetailsTitle || 'Payment details'}
                      onChange={(v) =>
                        setDraft({ ...draft, paymentDetailsTitle: v })
                      }
                      className="mb-2"
                    />
                    <TextArea
                      label="One note per line"
                      value={(draft.specialNotes || []).join('\n')}
                      onChange={(v) =>
                        setDraft({
                          ...draft,
                          specialNotes: v.split('\n'),
                        })
                      }
                      rows={6}
                    />
                    <Field
                      label="GST note"
                      value={draft.gstNote}
                      onChange={(v) => setDraft({ ...draft, gstNote: v })}
                      className="mt-2"
                    />
                  </div>

                  <div>
                    <SectionTitle>Client scope</SectionTitle>
                    <Field
                      label="Section heading"
                      value={
                        draft.clientScopeTitle ||
                        "Client's Scope Of work Details"
                      }
                      onChange={(v) =>
                        setDraft({ ...draft, clientScopeTitle: v })
                      }
                      className="mb-2"
                    />
                    <TextArea
                      label="One item per line — add or remove lines as needed"
                      value={(draft.clientScope || []).join('\n')}
                      onChange={(v) =>
                        setDraft({
                          ...draft,
                          clientScope: v.split('\n'),
                        })
                      }
                      rows={5}
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <SectionTitle>Specifications</SectionTitle>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            specifications: [
                              ...(d.specifications || []),
                              {
                                category: 'Full Modular',
                                particulars: '',
                                description: '',
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    </div>
                    <div className="space-y-2">
                      {(draft.specifications || []).map((s, i) => (
                        <div
                          key={s._id || i}
                          className="rounded-lg border border-border p-2"
                        >
                          <div className="mb-1 flex gap-2">
                            <input
                              value={s.category || ''}
                              onChange={(e) => {
                                const specifications = [
                                  ...(draft.specifications || []),
                                ]
                                specifications[i] = {
                                  ...s,
                                  category: e.target.value,
                                }
                                setDraft({ ...draft, specifications })
                              }}
                              placeholder="Category"
                              className="h-8 w-36 rounded border border-border px-2 text-[12px]"
                            />
                            <input
                              value={s.particulars || ''}
                              onChange={(e) => {
                                const specifications = [
                                  ...(draft.specifications || []),
                                ]
                                specifications[i] = {
                                  ...s,
                                  particulars: e.target.value,
                                }
                                setDraft({ ...draft, specifications })
                              }}
                              placeholder="Particulars"
                              className="h-8 min-w-0 flex-1 rounded border border-border px-2 text-[12px]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((d) => ({
                                  ...d,
                                  specifications: d.specifications.filter(
                                    (_, j) => j !== i,
                                  ),
                                }))
                              }
                              className="text-secondary hover:text-red-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <textarea
                            value={s.description || ''}
                            onChange={(e) => {
                              const specifications = [
                                ...(draft.specifications || []),
                              ]
                              specifications[i] = {
                                ...s,
                                description: e.target.value,
                              }
                              setDraft({ ...draft, specifications })
                            }}
                            placeholder="Description"
                            rows={2}
                            className="w-full rounded border border-border px-2 py-1 text-[12px]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <SectionTitle>Terms & conditions</SectionTitle>
                    <Field
                      label="Section heading"
                      value={draft.termsTitle || 'Terms & Conditions'}
                      onChange={(v) => setDraft({ ...draft, termsTitle: v })}
                      className="mb-2"
                    />
                    <TextArea
                      label="One term per line — add or remove lines as needed"
                      value={(draft.termsAndConditions || []).join('\n')}
                      onChange={(v) =>
                        setDraft({
                          ...draft,
                          termsAndConditions: v.split('\n'),
                        })
                      }
                      rows={8}
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Enquiry contact"
                      value={draft.enquiryContact}
                      onChange={(v) =>
                        setDraft({ ...draft, enquiryContact: v })
                      }
                    />
                    <Field
                      label="Enquiry phone"
                      value={draft.enquiryPhone}
                      onChange={(v) =>
                        setDraft({ ...draft, enquiryPhone: v })
                      }
                    />
                    <Field
                      label="Customer signature label"
                      value={draft.customerSignatureLabel}
                      onChange={(v) =>
                        setDraft({ ...draft, customerSignatureLabel: v })
                      }
                    />
                    <Field
                      label="Company signature label"
                      value={draft.companySignatureLabel}
                      onChange={(v) =>
                        setDraft({ ...draft, companySignatureLabel: v })
                      }
                    />
                    <Select
                      label="Status"
                      value={draft.status || 'draft'}
                      onChange={(e) =>
                        setDraft({ ...draft, status: e.target.value })
                      }
                      options={[
                        { value: 'draft', label: 'Draft' },
                        { value: 'sent', label: 'Sent' },
                        { value: 'accepted', label: 'Accepted' },
                        { value: 'rejected', label: 'Rejected' },
                      ]}
                    />
                  </div>
                </div>
              </div>

              <div className="flex min-h-0 flex-col rounded-xl border border-border bg-neutral-200/80 print:border-0 print:bg-white xl:max-h-[calc(100vh-8rem)]">
                <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-3 print:hidden">
                  <p className="mr-auto text-[13px] font-semibold text-primary">
                    Generated quotation
                  </p>
                  <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
                    Live
                  </span>
                  <Button size="sm" variant="secondary" onClick={printQuote}>
                    <Printer className="h-3.5 w-3.5" />
                    Print / PDF
                  </Button>
                </div>
                <div className="overflow-y-auto p-3 print:overflow-visible print:p-0 sm:p-4">
                  {preview ? (
                    <FormalQuoteDocument
                      quotation={preview}
                      tenant={tenant}
                    />
                  ) : null}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
