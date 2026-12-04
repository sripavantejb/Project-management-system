import express from 'express'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler, AppError } from '../middleware/errorHandler.js'
import { tenantFilter, withTenant, assertTenantDoc } from '../middleware/tenant.js'
import { requirePermission } from '../lib/permissions.js'
import { assertProjectAccess } from '../lib/projectScope.js'
import { notifyUser } from '../lib/notify.js'
import { budgetByProjectId } from '../lib/projectBudget.js'
import {
  collectionRows,
  collectionTotals,
  receivedByProject,
} from '../lib/collections.js'
import {
  ClientReceipt,
  Expense,
  Project,
  Quotation,
  ClientInvoice,
  User,
} from '../models/index.js'

const router = express.Router()

const METHODS = ['bank', 'upi', 'cash', 'cheque', 'card', 'other']

function inr(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

async function notifyPendingBalance(req, { project, quoted, received, pending }) {
  if (!(pending > 0)) return
  const people = await User.find(
    tenantFilter(req, {
      isActive: { $ne: false },
      role: { $nin: ['client', 'vendor'] },
    }),
  )
    .select('_id role permissions')
    .lean()

  const targets = people.filter((person) => {
    if (['admin', 'owner', 'hr'].includes(person.role)) return true
    const perms = person.permissions || {}
    return !!perms.finance
  })

  const who = project.clientName || project.name
  const title = 'Client payment still pending'
  const body = `${who} has paid ${inr(received)} of ${inr(quoted)}. ${inr(pending)} is still outstanding.`

  await Promise.all(
    targets.map((person) =>
      notifyUser(req, {
        userId: person._id,
        type: 'payment_pending',
        title,
        body,
        link: '/expenses/pending',
        projectId: project._id,
        allowSelf: true,
      }),
    ),
  )
}

router.get(
  '/finance/tracker',
  requireAuth,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    const [projects, quotations, receipts, paidInvoices, expenses] =
      await Promise.all([
        Project.find(tenantFilter(req, {}))
          .select('name clientName status budget')
          .sort({ name: 1 })
          .lean(),
        Quotation.find(tenantFilter(req, {}))
          .select(
            'projectId status grandTotal subtotal items chargesPercent gstPercent discount',
          )
          .lean(),
        ClientReceipt.find(tenantFilter(req, {}))
          .populate('projectId', 'name clientName')
          .populate('recordedBy', 'name')
          .sort({ receivedAt: -1, createdAt: -1 })
          .lean(),
        ClientInvoice.find(tenantFilter(req, { status: 'paid' }))
          .select('projectId grandTotal')
          .lean(),
        Expense.find(tenantFilter(req, {}))
          .populate('projectId', 'name clientName')
          .populate('submittedBy', 'name')
          .sort({ expenseDate: -1, createdAt: -1 })
          .lean(),
      ])

    const budgets = budgetByProjectId(projects, quotations)
    const receivedMap = receivedByProject(receipts, paidInvoices)
    const accounts = collectionRows(projects, budgets, receivedMap).map((row) => {
      const spent = expenses
        .filter(
          (expense) =>
            expense.status === 'approved' &&
            String(expense.projectId?._id || expense.projectId) === String(row.id),
        )
        .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)
      return { ...row, spent, margin: row.received - spent }
    })

    const totals = collectionTotals(accounts)
    const approvedSpend = expenses
      .filter((expense) => expense.status === 'approved')
      .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)
    const pendingSpend = expenses
      .filter((expense) => expense.status === 'pending')
      .reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)

    res.json({
      success: true,
      data: {
        totals: {
          ...totals,
          approvedSpend,
          pendingSpend,
          expenseCount: expenses.length,
          openAccounts: accounts.filter((row) => row.pending > 0).length,
        },
        accounts,
        expenses,
        receipts,
        projects: projects.map((project) => ({
          _id: project._id,
          name: project.name,
          clientName: project.clientName || '',
        })),
      },
    })
  }),
)

router.post(
  '/finance/receipts',
  requireAuth,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    const amount = Number(req.body.amount)
    if (!req.body.projectId) throw new AppError('Project is required', 400)
    await assertProjectAccess(req, req.body.projectId)
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Amount received must be greater than zero', 400)
    }
    const method = METHODS.includes(req.body.method) ? req.body.method : 'bank'
    const receipt = await ClientReceipt.create(
      withTenant(req, {
        projectId: req.body.projectId,
        amount,
        receivedAt: req.body.receivedAt ? new Date(req.body.receivedAt) : new Date(),
        method,
        reference: String(req.body.reference || '').trim(),
        note: String(req.body.note || '').trim(),
        recordedBy: req.user._id,
      }),
    )

    const project = await Project.findById(req.body.projectId)
      .select('name clientName')
      .lean()
    const [quotations, receipts, paidInvoices] = await Promise.all([
      Quotation.find(tenantFilter(req, { projectId: project._id }))
        .select('projectId status grandTotal subtotal items chargesPercent gstPercent discount')
        .lean(),
      ClientReceipt.find(tenantFilter(req, { projectId: project._id }))
        .select('projectId amount invoiceId')
        .lean(),
      ClientInvoice.find(tenantFilter(req, { projectId: project._id, status: 'paid' }))
        .select('projectId grandTotal')
        .lean(),
    ])
    const budgets = budgetByProjectId([project], quotations)
    const received = receivedByProject(receipts, paidInvoices).get(String(project._id)) || 0
    const quoted = budgets.get(String(project._id)) || 0
    const pending = quoted - received
    if (req.body.notify !== false) {
      await notifyPendingBalance(req, { project, quoted, received, pending })
    }

    res.status(201).json({
      success: true,
      receipt,
      quoted,
      received,
      pending,
    })
  }),
)

router.post(
  '/finance/collections/:projectId/notify',
  requireAuth,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.projectId)
    const project = await Project.findById(req.params.projectId)
      .select('name clientName')
      .lean()
    assertTenantDoc(project, req, 'Project')
    const [quotations, receipts, paidInvoices] = await Promise.all([
      Quotation.find(tenantFilter(req, { projectId: project._id }))
        .select('projectId status grandTotal subtotal items chargesPercent gstPercent discount')
        .lean(),
      ClientReceipt.find(tenantFilter(req, { projectId: project._id }))
        .select('projectId amount invoiceId')
        .lean(),
      ClientInvoice.find(tenantFilter(req, { projectId: project._id, status: 'paid' }))
        .select('projectId grandTotal')
        .lean(),
    ])
    const budgets = budgetByProjectId([project], quotations)
    const received = receivedByProject(receipts, paidInvoices).get(String(project._id)) || 0
    const quoted = budgets.get(String(project._id)) || 0
    const pending = quoted - received
    if (!(pending > 0)) {
      throw new AppError('This client has nothing outstanding', 400)
    }
    await notifyPendingBalance(req, { project, quoted, received, pending })
    res.json({ success: true, pending })
  }),
)

router.delete(
  '/expenses/:id',
  requireAuth,
  requirePermission('finance'),
  asyncHandler(async (req, res) => {
    const expense = await Expense.findById(req.params.id)
    assertTenantDoc(expense, req, 'Expense')
    await expense.deleteOne()
    res.json({ success: true })
  }),
)

export default router
