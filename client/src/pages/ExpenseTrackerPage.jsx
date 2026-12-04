import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import {
  Bell,
  CircleDollarSign,
  FileText,
  Plus,
  Receipt,
  Trash2,
  Wallet,
} from 'lucide-react'
import { api } from '../lib/api'
import { formatInr } from '../lib/format'
import { cn } from '../lib/utils'
import { PageToolbar, ToolbarLink } from '../components/layout/PageToolbar'
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonCard,
  StatusChip,
  toast,
} from '../components/ui'

const CATEGORIES = [
  { value: 'Materials', label: 'Materials' },
  { value: 'Labour', label: 'Labour' },
  { value: 'Transport', label: 'Transport' },
  { value: 'Site', label: 'Site' },
  { value: 'Professional', label: 'Professional fees' },
  { value: 'Other', label: 'Other' },
]

const METHODS = [
  { value: 'bank', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
]

function methodLabel(value) {
  return METHODS.find((item) => item.value === value)?.label || 'Bank transfer'
}

function when(value) {
  if (!value) return '—'
  try {
    return format(new Date(value), 'd MMM yyyy')
  } catch {
    return '—'
  }
}

function Stat({ label, value, hint, tone = 'ink' }) {
  const tones = {
    ink: 'text-primary',
    green: 'text-emerald-700',
    amber: 'text-amber-700',
    red: 'text-red-600',
  }
  return (
    <div className="rounded-[16px] border border-border bg-surface px-4 py-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary">
        {label}
      </p>
      <p className={cn('mt-1 text-[22px] font-semibold tabular-nums leading-none', tones[tone])}>
        {value}
      </p>
      {hint ? <p className="mt-1.5 truncate text-[11px] text-secondary">{hint}</p> : null}
    </div>
  )
}

export function ExpenseTrackerPage() {
  const pendingPage = useLocation().pathname.endsWith('/pending')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [projectId, setProjectId] = useState('all')
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')
  const [search, setSearch] = useState('')
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [expenseForm, setExpenseForm] = useState({
    projectId: '',
    amount: '',
    category: 'Materials',
    expenseDate: '',
    payee: '',
    method: 'bank',
    reference: '',
    note: '',
  })
  const [receiptForm, setReceiptForm] = useState({
    projectId: '',
    amount: '',
    receivedAt: '',
    method: 'bank',
    reference: '',
    note: '',
  })

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['finance-tracker'],
    queryFn: () => api('/finance/tracker'),
  })

  const tracker = data?.data
  const accounts = tracker?.accounts || []
  const expenses = tracker?.expenses || []
  const receipts = tracker?.receipts || []
  const projects = tracker?.projects || []
  const totals = tracker?.totals || {}

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['finance-tracker'] })
    qc.invalidateQueries({ queryKey: ['finance'] })
    qc.invalidateQueries({ queryKey: ['expenses'] })
    qc.invalidateQueries({ queryKey: ['company-admin-dashboard'] })
  }

  const createExpense = useMutation({
    mutationFn: (body) => api('/expenses', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      refresh()
      setExpenseOpen(false)
      toast('Expense recorded', { type: 'success' })
    },
    onError: (err) => toast(err.message, { type: 'error' }),
  })

  const removeExpense = useMutation({
    mutationFn: (id) => api(`/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh()
      toast('Expense removed', { type: 'success' })
    },
    onError: (err) => toast(err.message, { type: 'error' }),
  })

  const recordReceipt = useMutation({
    mutationFn: (body) =>
      api('/finance/receipts', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (res) => {
      refresh()
      setReceiptOpen(false)
      const pending = Number(res?.pending) || 0
      toast(
        pending > 0
          ? `${formatInr(pending)} is still pending. The studio has been notified.`
          : 'Payment recorded. This client is fully collected.',
        { type: 'success' },
      )
    },
    onError: (err) => toast(err.message, { type: 'error' }),
  })

  const taxInvoice = useMutation({
    mutationFn: (id) =>
      api(`/tax-invoices/from-collection/${id}`, { method: 'POST', body: '{}' }),
    onSuccess: (res) => {
      const id = res?.invoice?._id
      toast(
        res?.reused
          ? 'A tax invoice already covers the amount received'
          : `Tax invoice created for ${formatInr(res?.billed || res?.invoice?.grandTotal || 0)}`,
        { type: 'success' },
      )
      if (id) navigate(`/billing/tax-invoices?open=${id}`)
    },
    onError: (err) => toast(err.message, { type: 'error' }),
  })

  const remind = useMutation({
    mutationFn: (id) =>
      api(`/finance/collections/${id}/notify`, { method: 'POST', body: '{}' }),
    onSuccess: () => toast('Pending balance notification sent', { type: 'success' }),
    onError: (err) => toast(err.message, { type: 'error' }),
  })

  const visibleExpenses = useMemo(() => {
    const q = search.trim().toLowerCase()
    return expenses.filter((expense) => {
      const pid = String(expense.projectId?._id || expense.projectId || '')
      if (projectId !== 'all' && pid !== projectId) return false
      if (status !== 'all' && expense.status !== status) return false
      if (category !== 'all' && expense.category !== category) return false
      if (!q) return true
      return `${expense.note || ''} ${expense.payee || ''} ${expense.reference || ''} ${expense.projectId?.name || ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [expenses, projectId, status, category, search])

  const pendingAccounts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return accounts
      .filter((row) => row.quoted > 0 || row.received > 0)
      .filter((row) => (pendingPage ? row.pending > 0 : true))
      .filter((row) => (projectId === 'all' ? true : String(row.id) === projectId))
      .filter((row) =>
        !q
          ? true
          : `${row.name} ${row.clientName}`.toLowerCase().includes(q),
      )
      .sort((a, b) => b.pending - a.pending)
  }, [accounts, pendingPage, projectId, search])

  const openReceipt = (id = '') => {
    setReceiptForm({
      projectId: id,
      amount: '',
      receivedAt: new Date().toISOString().slice(0, 10),
      method: 'bank',
      reference: '',
      note: '',
    })
    setReceiptOpen(true)
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1500px] space-y-4">
        <SkeletonCard className="h-12" />
        <div className="grid gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} className="h-24" />
          ))}
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <EmptyState
        icon={Receipt}
        title="Could not load expenses"
        description={error?.message || 'Try again in a moment.'}
        actionLabel="Retry"
        onAction={() => refetch()}
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-4 pb-10">
      <PageToolbar
        left={
          <>
            <ToolbarLink to="/expenses">
              <Receipt className="h-3.5 w-3.5" />
              Expenses
            </ToolbarLink>
            <ToolbarLink to="/expenses/pending">
              <CircleDollarSign className="h-3.5 w-3.5" />
              Pending collections
            </ToolbarLink>
            <ToolbarLink to="/finance">
              <Wallet className="h-3.5 w-3.5" />
              Revenue
            </ToolbarLink>
            <ToolbarLink to="/billing">Billing</ToolbarLink>
            <ToolbarLink to="/billing/tax-invoices">Tax invoices</ToolbarLink>
            <ToolbarLink to="/company-admin">Company</ToolbarLink>
          </>
        }
        right={
          pendingPage ? (
            <Button type="button" onClick={() => openReceipt()}>
              <Plus className="h-3.5 w-3.5" />
              Record payment
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => {
                setExpenseForm({
                  projectId: projectId === 'all' ? '' : projectId,
                  amount: '',
                  category: 'Materials',
                  expenseDate: new Date().toISOString().slice(0, 10),
                  payee: '',
                  method: 'bank',
                  reference: '',
                  note: '',
                })
                setExpenseOpen(true)
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add expense
            </Button>
          )
        }
      />

      {pendingPage ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Approved contracts" value={formatInr(totals.quoted)} hint="From okayed quotations" />
            <Stat label="Collected" value={formatInr(totals.received)} hint="Receipts and paid invoices" tone="green" />
            <Stat
              label="Still pending"
              value={formatInr(totals.pending)}
              hint={`${totals.openAccounts || 0} clients with a balance`}
              tone="amber"
            />
            <Stat label="Approved spend" value={formatInr(totals.approvedSpend)} hint="Money already spent" />
          </div>

          <Card variant="light" padding={false} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-border-light px-4 py-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search client or project"
                className="h-9 w-56 rounded-full bg-[#f5f5f7] px-3 text-[12px] outline-none"
              />
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-9 rounded-full bg-[#f5f5f7] px-3 text-[12px]"
              >
                <option value="all">All projects</option>
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
            {pendingAccounts.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-secondary">
                No outstanding client balances.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-[13px]">
                  <thead className="text-[11px] uppercase tracking-wide text-secondary">
                    <tr className="border-b border-border-light">
                      <th className="px-4 py-2.5 font-semibold">Client / project</th>
                      <th className="px-4 py-2.5 font-semibold">Contract</th>
                      <th className="px-4 py-2.5 font-semibold">Received</th>
                      <th className="px-4 py-2.5 font-semibold">Pending</th>
                      <th className="px-4 py-2.5 font-semibold">Collected</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {pendingAccounts.map((row) => {
                      const pct =
                        row.quoted > 0
                          ? Math.max(0, Math.min(100, Math.round((row.received / row.quoted) * 100)))
                          : 0
                      return (
                        <tr key={row.id} className="border-b border-border-light last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-primary">{row.clientName || row.name}</p>
                            <p className="text-[11px] text-secondary">{row.name}</p>
                          </td>
                          <td className="px-4 py-3 tabular-nums">{formatInr(row.quoted)}</td>
                          <td className="px-4 py-3 tabular-nums text-emerald-700">{formatInr(row.received)}</td>
                          <td className="px-4 py-3 tabular-nums font-semibold text-amber-700">
                            {formatInr(Math.max(0, row.pending))}
                          </td>
                          <td className="px-4 py-3">
                            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-raised">
                              <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                            </div>
                            <p className="mt-1 text-[11px] text-secondary">{pct}%</p>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openReceipt(String(row.id))}
                                className="rounded-full bg-[var(--create-bg)] px-3 py-1.5 text-[12px] font-semibold text-[var(--create-fg)]"
                              >
                                Record
                              </button>
                              {row.received > 0 ? (
                                <button
                                  type="button"
                                  disabled={taxInvoice.isPending}
                                  onClick={() => taxInvoice.mutate(row.id)}
                                  className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-3 py-1.5 text-[12px] font-semibold text-primary"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  Tax invoice
                                </button>
                              ) : null}
                              <button
                                type="button"
                                disabled={remind.isPending}
                                onClick={() => remind.mutate(row.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-surface-raised px-3 py-1.5 text-[12px] font-semibold text-primary"
                              >
                                <Bell className="h-3.5 w-3.5" />
                                Notify
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card variant="light" padding={false} className="overflow-hidden">
            <div className="border-b border-border-light px-4 py-3">
              <p className="text-sm font-semibold">Recent receipts</p>
            </div>
            {receipts.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-secondary">No client receipts yet.</p>
            ) : (
              <ul className="divide-y divide-border-light">
                {receipts.slice(0, 8).map((receipt) => (
                  <li key={receipt._id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                    <div>
                      <p className="font-medium text-primary">
                        {receipt.projectId?.clientName || receipt.projectId?.name || 'Project'}
                      </p>
                      <p className="text-[11px] text-secondary">
                        {when(receipt.receivedAt)} · {methodLabel(receipt.method)}
                        {receipt.reference ? ` · ${receipt.reference}` : ''}
                      </p>
                    </div>
                    <p className="font-semibold tabular-nums text-emerald-700">{formatInr(receipt.amount)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Approved spend" value={formatInr(totals.approvedSpend)} hint="Cleared expenses" />
            <Stat
              label="Waiting approval"
              value={formatInr(totals.pendingSpend)}
              hint="Not counted as spend yet"
              tone="amber"
            />
            <Stat label="Entries" value={String(totals.expenseCount || 0)} hint="Every expense in the ledger" />
            <Stat
              label="Client pending"
              value={formatInr(totals.pending)}
              hint="Open the collections page"
              tone="amber"
            />
          </div>

          <Card variant="light" padding={false} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-border-light px-4 py-3">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search payee, note, project"
                className="h-9 w-56 rounded-full bg-[#f5f5f7] px-3 text-[12px] outline-none"
              />
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-9 rounded-full bg-[#f5f5f7] px-3 text-[12px]"
              >
                <option value="all">All projects</option>
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>
                    {project.name}
                  </option>
                ))}
              </select>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 rounded-full bg-[#f5f5f7] px-3 text-[12px]"
              >
                <option value="all">All categories</option>
                {CATEGORIES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-9 rounded-full bg-[#f5f5f7] px-3 text-[12px]"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
              <Link to="/expenses/pending" className="ml-auto text-[12px] font-semibold text-accent">
                {formatInr(totals.pending)} still to collect
              </Link>
            </div>
            {visibleExpenses.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-secondary">No expenses match these filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left text-[13px]">
                  <thead className="text-[11px] uppercase tracking-wide text-secondary">
                    <tr className="border-b border-border-light">
                      <th className="px-4 py-2.5 font-semibold">Date</th>
                      <th className="px-4 py-2.5 font-semibold">Project</th>
                      <th className="px-4 py-2.5 font-semibold">Category</th>
                      <th className="px-4 py-2.5 font-semibold">Payee</th>
                      <th className="px-4 py-2.5 font-semibold">Method</th>
                      <th className="px-4 py-2.5 font-semibold">Amount</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {visibleExpenses.map((expense) => (
                      <tr key={expense._id} className="border-b border-border-light last:border-0">
                        <td className="px-4 py-3 text-secondary">
                          {when(expense.expenseDate || expense.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-primary">{expense.projectId?.name || '—'}</p>
                          <p className="max-w-[240px] truncate text-[11px] text-secondary">
                            {expense.note || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3">{expense.category || 'Other'}</td>
                        <td className="px-4 py-3">{expense.payee || '—'}</td>
                        <td className="px-4 py-3">{methodLabel(expense.method)}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums">{formatInr(expense.amount)}</td>
                        <td className="px-4 py-3">
                          <StatusChip status={expense.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => removeExpense.mutate(expense._id)}
                            className="rounded-md p-1.5 text-secondary hover:bg-red-50 hover:text-red-600"
                            title="Remove expense"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

            <Modal open={expenseOpen} onClose={() => setExpenseOpen(false)} title="Add expense" size="lg">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            const amount = Number(expenseForm.amount)
            if (!expenseForm.projectId || !Number.isFinite(amount) || amount <= 0) {
              toast('Choose a project and enter an amount', { type: 'error' })
              return
            }
            createExpense.mutate({
              ...expenseForm,
              amount,
            })
          }}
        >
          <Select
            label="Project"
            value={expenseForm.projectId}
            onChange={(e) => setExpenseForm((s) => ({ ...s, projectId: e.target.value }))}
            options={[{ value: '', label: 'Select project' }, ...projects.map((p) => ({ value: p._id, label: p.name }))]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Amount"
              type="number"
              min="1"
              value={expenseForm.amount}
              onChange={(e) => setExpenseForm((s) => ({ ...s, amount: e.target.value }))}
            />
            <Input
              label="Date"
              type="date"
              value={expenseForm.expenseDate}
              onChange={(e) => setExpenseForm((s) => ({ ...s, expenseDate: e.target.value }))}
            />
            <Select
              label="Category"
              value={expenseForm.category}
              onChange={(e) => setExpenseForm((s) => ({ ...s, category: e.target.value }))}
              options={CATEGORIES}
            />
            <Select
              label="Paid by"
              value={expenseForm.method}
              onChange={(e) => setExpenseForm((s) => ({ ...s, method: e.target.value }))}
              options={METHODS}
            />
            <Input
              label="Payee"
              value={expenseForm.payee}
              onChange={(e) => setExpenseForm((s) => ({ ...s, payee: e.target.value }))}
            />
            <Input
              label="Reference"
              value={expenseForm.reference}
              onChange={(e) => setExpenseForm((s) => ({ ...s, reference: e.target.value }))}
            />
          </div>
          <Input
            label="Note"
            value={expenseForm.note}
            onChange={(e) => setExpenseForm((s) => ({ ...s, note: e.target.value }))}
          />
          <div className="flex justify-end">
            <Button type="submit" disabled={createExpense.isPending}>
              Save expense
            </Button>
          </div>
        </form>
      </Modal>

            <Modal open={receiptOpen} onClose={() => setReceiptOpen(false)} title="Record client payment" size="lg">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            const amount = Number(receiptForm.amount)
            if (!receiptForm.projectId || !Number.isFinite(amount) || amount <= 0) {
              toast('Choose a project and enter the amount received', { type: 'error' })
              return
            }
            recordReceipt.mutate({ ...receiptForm, amount, notify: true })
          }}
        >
          <Select
            label="Project"
            value={receiptForm.projectId}
            onChange={(e) => setReceiptForm((s) => ({ ...s, projectId: e.target.value }))}
            options={[{ value: '', label: 'Select project' }, ...projects.map((p) => ({ value: p._id, label: p.clientName ? `${p.clientName} · ${p.name}` : p.name }))]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Amount received"
              type="number"
              min="1"
              value={receiptForm.amount}
              onChange={(e) => setReceiptForm((s) => ({ ...s, amount: e.target.value }))}
            />
            <Input
              label="Date"
              type="date"
              value={receiptForm.receivedAt}
              onChange={(e) => setReceiptForm((s) => ({ ...s, receivedAt: e.target.value }))}
            />
            <Select
              label="Method"
              value={receiptForm.method}
              onChange={(e) => setReceiptForm((s) => ({ ...s, method: e.target.value }))}
              options={METHODS}
            />
            <Input
              label="Reference"
              value={receiptForm.reference}
              onChange={(e) => setReceiptForm((s) => ({ ...s, reference: e.target.value }))}
            />
          </div>
          <Input
            label="Note"
            value={receiptForm.note}
            onChange={(e) => setReceiptForm((s) => ({ ...s, note: e.target.value }))}
          />
          <p className="text-[12px] text-secondary">
            If a balance remains, owners and finance are notified.
          </p>
          <div className="flex justify-end">
            <Button type="submit" disabled={recordReceipt.isPending}>
              Save payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
