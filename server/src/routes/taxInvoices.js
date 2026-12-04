import express from 'express'
import { z } from 'zod'
import { ClientInvoice } from '../models/ClientInvoice.js'
import { Quotation } from '../models/LeadQuotationFile.js'
import { Project } from '../models/Project.js'
import { Tenant } from '../models/Tenant.js'
import { asyncHandler, AppError } from '../middleware/errorHandler.js'
import { requireAuth } from '../middleware/auth.js'
import { tenantFilter, withTenant, assertTenantDoc } from '../middleware/tenant.js'
import { assertProjectAccess } from '../lib/projectScope.js'
import { budgetByProjectId } from '../lib/projectBudget.js'
import { receivedByProject } from '../lib/collections.js'
import { ClientReceipt } from '../models/ProcurementFinance.js'

const router = express.Router()

const DEFAULTS = {
  companyName: 'Company',
  companyAddress: '',
  companyGstin: '',
  companyStateName: '',
  companyStateCode: '',
  companyPhone: '',
  companyEmail: '',
  companyWebsite: '',
  declaration:
    'We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.',
  jurisdiction: 'Subject to applicable jurisdiction',
  signatoryTitle: 'Authorised Signatory',
  bank: {
    accountName: '',
    bankName: '',
    accountNo: '',
    branch: '',
    ifsc: '',
  },
}

function computeTotals(doc) {
  const items = (doc.items || []).map((it) => {
    const qty = Number(it.qty) || 0
    const rate = Number(it.rate) || 0
    const amount = Number(it.amount) || qty * rate
    return { ...it, qty, rate, amount }
  })
  const taxable = items.reduce((s, it) => s + it.amount, 0)

  let cgstAmount = 0
  let sgstAmount = 0
  let igstAmount = 0

  if (doc.gstMode === 'igst') {
    igstAmount = (taxable * (Number(doc.igstPercent) || 18)) / 100
  } else {
    cgstAmount = (taxable * (Number(doc.cgstPercent) || 9)) / 100
    sgstAmount = (taxable * (Number(doc.sgstPercent) || 9)) / 100
  }

  const grandTotal = taxable + cgstAmount + sgstAmount + igstAmount

  return {
    items,
    taxableAmount: taxable,
    cgstAmount,
    sgstAmount,
    igstAmount,
    grandTotal,
  }
}

function mergeDefaults(body, tenant) {
  const companyName = tenant?.name || DEFAULTS.companyName
  return {
    ...DEFAULTS,
    companyName,
    companyLogo: tenant?.logoUrl || '',
    ...body,
    bank: {
      ...DEFAULTS.bank,
      accountName: companyName,
      ...(body.bank || {}),
    },
    consignee: body.consignee || {},
    buyer: body.buyer || {},
  }
}

/** Grand total stays equal to the amount collected; GST is backed out of it. */
function inclusiveGst(grandTotal, gstPercent = 18) {
  const grand = Math.round((Number(grandTotal) || 0) * 100) / 100
  const taxable = Math.round((grand / (1 + gstPercent / 100)) * 100) / 100
  const tax = Math.round((grand - taxable) * 100) / 100
  const cgst = Math.round((tax / 2) * 100) / 100
  return { taxable, cgst, sgst: Math.round((tax - cgst) * 100) / 100, igst: tax, grand }
}

async function nextInvoiceNumber(req) {
  const existing = await ClientInvoice.find(tenantFilter(req, {}))
    .select('invoiceNumber')
    .lean()
  const taken = new Set(existing.map((row) => String(row.invoiceNumber)))
  let n = existing.length + 1
  let invoiceNumber = `INV-${n}`
  while (taken.has(invoiceNumber)) {
    n += 1
    invoiceNumber = `INV-${n}`
  }
  return invoiceNumber
}

const lineSchema = z.object({
  description: z.string().optional(),
  hsnSac: z.string().optional(),
  gstRate: z.number().optional(),
  qty: z.number().optional(),
  unit: z.string().optional(),
  rate: z.number().optional(),
  amount: z.number().optional(),
})

router.get(
  '/tax-invoices',
  requireAuth,
  asyncHandler(async (req, res) => {
    const filter = tenantFilter(req, {})
    if (req.query.projectId) filter.projectId = req.query.projectId
    if (req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status
    }
    const q = String(req.query.q || '').trim()
    if (q) {
      filter.$or = [
        { invoiceNumber: new RegExp(q, 'i') },
        { 'buyer.name': new RegExp(q, 'i') },
        { 'consignee.name': new RegExp(q, 'i') },
      ]
    }

    const invoices = await ClientInvoice.find(filter)
      .populate('projectId', 'name clientName')
      .sort({ invoiceDate: -1, createdAt: -1 })
      .limit(200)
      .lean()

    res.json({ success: true, invoices })
  }),
)

router.get(
  '/tax-invoices/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const inv = await ClientInvoice.findOne(
      tenantFilter(req, { _id: req.params.id }),
    )
      .populate('projectId', 'name clientName clientEmail location address')
      .populate('quotationId', 'title versionLabel grandTotal')
      .lean()
    if (!inv) throw new AppError('Tax invoice not found', 404)
    res.json({ success: true, invoice: inv })
  }),
)

router.post(
  '/tax-invoices/from-quotation/:quotationId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const quotation = await Quotation.findOne(
      tenantFilter(req, { _id: req.params.quotationId }),
    ).lean()
    if (!quotation) throw new AppError('Quotation not found', 404)

    const tenant = req.tenant || (await Tenant.findById(req.tenantId))
    const project = quotation.projectId
      ? await Project.findById(quotation.projectId).lean()
      : null

    const meta = quotation.docMeta || {}
    const items = (quotation.items || [])
      .filter((it) => it.description?.trim())
      .map((it) => {
        const qty = Number(it.qty) || 1
        const rate = Number(it.rate) || 0
        return {
          description: it.description,
          hsnSac: it.hsnSac || '',
          gstRate: Number(quotation.gstPercent) || 18,
          qty,
          unit: (it.unit || 'nos').toUpperCase(),
          rate,
          amount: Number(it.amount) || qty * rate,
        }
      })

    const buyerName = meta.customerName || project?.clientName || ''
    const buyerAddress =
      meta.clientAddress || project?.location || project?.address || ''

    const invoiceNumber = await nextInvoiceNumber(req)

    const draft = mergeDefaults(
      {
        invoiceNumber,
        invoiceDate: new Date(),
        projectId: quotation.projectId,
        quotationId: quotation._id,
        items,
        buyer: {
          name: buyerName,
          address: buyerAddress,
          gstin: meta.buyerGstin || project?.clientGstin || '',
          stateName: meta.buyerStateName || '',
          stateCode: meta.buyerStateCode || '',
        },
        consignee: {
          name: buyerName,
          address: buyerAddress,
          gstin: meta.buyerGstin || project?.clientGstin || '',
          stateName: meta.buyerStateName || '',
          stateCode: meta.buyerStateCode || '',
        },
        buyersOrderNo: meta.quoteNo || quotation.versionLabel || '',
        createdBy: req.user._id,
      },
      tenant,
    )

    const totals = computeTotals(draft)
    const invoice = await ClientInvoice.create(
      withTenant(req, { ...draft, ...totals }),
    )

    res.status(201).json({ success: true, invoice })
  }),
)

router.post(
  '/tax-invoices/from-collection/:projectId',
  requireAuth,
  asyncHandler(async (req, res) => {
    await assertProjectAccess(req, req.params.projectId)
    const project = await Project.findById(req.params.projectId)
      .select('name clientName location address clientGstin')
      .lean()
    assertTenantDoc(project, req, 'Project')

    const [quotations, receipts, paidInvoices, prior] = await Promise.all([
      Quotation.find(tenantFilter(req, { projectId: project._id }))
        .select('projectId status grandTotal subtotal items chargesPercent gstPercent discount')
        .lean(),
      ClientReceipt.find(tenantFilter(req, { projectId: project._id }))
        .select('projectId amount invoiceId')
        .lean(),
      ClientInvoice.find(tenantFilter(req, { projectId: project._id, status: 'paid' }))
        .select('projectId grandTotal')
        .lean(),
      ClientInvoice.find(
        tenantFilter(req, {
          projectId: project._id,
          referenceNo: `collection:${project._id}`,
        }),
      )
        .sort({ createdAt: 1 })
        .lean(),
    ])

    const quoted = budgetByProjectId([project], quotations).get(String(project._id)) || 0
    const received = receivedByProject(receipts, paidInvoices).get(String(project._id)) || 0
    const already = prior.reduce((sum, row) => sum + (Number(row.grandTotal) || 0), 0)
    const billable = Math.round((received - already) * 100) / 100
    if (billable <= 1) {
      if (prior.length) {
        return res.json({ success: true, invoice: prior[prior.length - 1], reused: true })
      }
      throw new AppError('Record a client payment before generating a tax invoice', 400)
    }

    const gst = inclusiveGst(billable, 18)
    const tenant = req.tenant || (await Tenant.findById(req.tenantId))
    const buyerName = project.clientName || project.name
    const buyerAddress = project.location || project.address || ''
    const portion =
      quoted > 0 ? `${Math.round((received / quoted) * 100)}% collected` : 'Payment received'

    const draft = mergeDefaults(
      {
        invoiceNumber: await nextInvoiceNumber(req),
        invoiceDate: new Date(),
        status: 'issued',
        projectId: project._id,
        referenceNo: `collection:${project._id}`,
        modeOfPayment: 'As received',
        notes: `${portion}. This invoice covers ${billable.toLocaleString('en-IN')} of the amount received, not the full contract.`,
        items: [
          {
            description: `Part payment received for ${project.name}`,
            hsnSac: '',
            gstRate: 18,
            qty: 1,
            unit: 'LS',
            rate: gst.taxable,
            amount: gst.taxable,
          },
        ],
        gstMode: 'cgst_sgst',
        cgstPercent: 9,
        sgstPercent: 9,
        buyer: {
          name: buyerName,
          address: buyerAddress,
          gstin: project.clientGstin || '',
          stateName: '',
          stateCode: '',
        },
        consignee: {
          name: buyerName,
          address: buyerAddress,
          gstin: project.clientGstin || '',
          stateName: '',
          stateCode: '',
        },
        createdBy: req.user._id,
      },
      tenant,
    )

    const invoice = await ClientInvoice.create(
      withTenant(req, {
        ...draft,
        taxableAmount: gst.taxable,
        cgstAmount: gst.cgst,
        sgstAmount: gst.sgst,
        igstAmount: 0,
        grandTotal: gst.grand,
      }),
    )

    res.status(201).json({ success: true, invoice, quoted, received, billed: gst.grand })
  }),
)

router.post(
  '/tax-invoices',
  requireAuth,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      invoiceNumber: z.string().min(1),
      invoiceDate: z.string().optional(),
      invoiceType: z.enum(['tax', 'proforma']).optional(),
      status: z.enum(['draft', 'issued', 'paid', 'cancelled']).optional(),
      projectId: z.string().optional(),
      quotationId: z.string().optional(),
      companyName: z.string().optional(),
      companyAddress: z.string().optional(),
      companyGstin: z.string().optional(),
      companyStateName: z.string().optional(),
      companyStateCode: z.string().optional(),
      companyPhone: z.string().optional(),
      companyEmail: z.string().optional(),
      companyWebsite: z.string().optional(),
      companyLogo: z.string().optional(),
      buyersOrderNo: z.string().optional(),
      buyersOrderDate: z.string().optional(),
      deliveryNote: z.string().optional(),
      modeOfPayment: z.string().optional(),
      referenceNo: z.string().optional(),
      dispatchDocNo: z.string().optional(),
      dispatchedThrough: z.string().optional(),
      destination: z.string().optional(),
      consignee: z.record(z.string()).optional(),
      buyer: z.record(z.string()).optional(),
      items: z.array(lineSchema).optional(),
      gstMode: z.enum(['cgst_sgst', 'igst']).optional(),
      cgstPercent: z.number().optional(),
      sgstPercent: z.number().optional(),
      igstPercent: z.number().optional(),
      bank: z.record(z.string()).optional(),
      signatoryName: z.string().optional(),
      signatoryTitle: z.string().optional(),
      declaration: z.string().optional(),
      jurisdiction: z.string().optional(),
      notes: z.string().optional(),
    })

    const data = schema.parse(req.body)
    const tenant = req.tenant || (await Tenant.findById(req.tenantId))
    const merged = mergeDefaults(
      { ...data, createdBy: req.user._id, invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : new Date() },
      tenant,
    )
    const totals = computeTotals(merged)

    const exists = await ClientInvoice.findOne(
      tenantFilter(req, { invoiceNumber: merged.invoiceNumber }),
    )
    if (exists) throw new AppError('Invoice number already in use', 409)

    const invoice = await ClientInvoice.create(
      withTenant(req, { ...merged, ...totals }),
    )
    res.status(201).json({ success: true, invoice })
  }),
)

router.post(
  '/tax-invoices/:id/duplicate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const source = await ClientInvoice.findOne(
      tenantFilter(req, { _id: req.params.id }),
    ).lean()
    if (!source) throw new AppError('Tax invoice not found', 404)
    const { _id, __v, createdAt, updatedAt, ...details } = source
    if (details.referenceNo?.startsWith('collection:')) details.referenceNo = ''

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const invoice = await ClientInvoice.create(withTenant(req, {
          ...details,
          invoiceNumber: await nextInvoiceNumber(req),
          invoiceDate: new Date(),
          status: 'draft',
          createdBy: req.user._id,
        }))
        return res.status(201).json({ success: true, invoice })
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.invoiceNumber) throw error
      }
    }
    throw new AppError('Could not assign a document number. Try again.', 409)
  }),
)

router.patch(
  '/tax-invoices/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const invoice = await ClientInvoice.findOne(
      tenantFilter(req, { _id: req.params.id }),
    )
    if (!invoice) throw new AppError('Tax invoice not found', 404)

    const allowed = [
      'invoiceNumber',
      'invoiceDate',
      'invoiceType',
      'status',
      'projectId',
      'companyName',
      'companyAddress',
      'companyGstin',
      'companyStateName',
      'companyStateCode',
      'companyPhone',
      'companyEmail',
      'companyWebsite',
      'companyLogo',
      'buyersOrderNo',
      'buyersOrderDate',
      'deliveryNote',
      'modeOfPayment',
      'referenceNo',
      'dispatchDocNo',
      'dispatchedThrough',
      'destination',
      'consignee',
      'buyer',
      'items',
      'gstMode',
      'cgstPercent',
      'sgstPercent',
      'igstPercent',
      'bank',
      'signatoryName',
      'signatoryTitle',
      'declaration',
      'jurisdiction',
      'notes',
    ]

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        if (key === 'invoiceDate') {
          invoice.invoiceDate = new Date(req.body.invoiceDate)
        } else if (key === 'consignee' || key === 'buyer' || key === 'bank') {
          invoice[key] = { ...invoice[key]?.toObject?.() || invoice[key], ...req.body[key] }
          invoice.markModified(key)
        } else if (key === 'items') {
          invoice.items = req.body.items
          invoice.markModified('items')
        } else {
          invoice[key] = req.body[key]
        }
      }
    }

    const totals = computeTotals(invoice)
    Object.assign(invoice, totals)
    await invoice.save()

    res.json({ success: true, invoice })
  }),
)

router.delete(
  '/tax-invoices/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const invoice = await ClientInvoice.findOne(
      tenantFilter(req, { _id: req.params.id }),
    )
    if (!invoice) throw new AppError('Tax invoice not found', 404)
    await ClientInvoice.deleteOne({ _id: invoice._id })
    res.json({ success: true })
  }),
)

export default router
