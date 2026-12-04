import express from 'express'
import { z } from 'zod'
import { FormalQuotation } from '../models/FormalQuotation.js'
import { Tenant } from '../models/Tenant.js'
import { asyncHandler, AppError } from '../middleware/errorHandler.js'
import { requireAuth } from '../middleware/auth.js'
import { tenantFilter, withTenant } from '../middleware/tenant.js'

const router = express.Router()

const DEFAULT_PAYMENT = [
  { label: '', percent: 10 },
  { label: '', percent: 40 },
  { label: '', percent: 45 },
  { label: '', percent: 5 },
]

const DEFAULT_NOTES = [
  'This quotation is an initial estimate and is valid till 60 days.',
  'To move forward with development of measurement based for 3D Designs+2D Working designs, you will have to pay (5%+5%)= 10% of this estimate as a non-refundable advance.',
  '10% of the interior work amount to be paid at the time of the Order Rising.',
  '40% of the interior work after finalising all designs/before going for production.',
  '45% of the interior work amount to be paid On date of Box work completion.',
  '5% of the interior work amount to be paid after all work completed.',
  'NOTE: if any deviations in the description of the work rate and final amount to be changed at the time of final payment.',
  'After 3D designing Renders 2nd Output Completed any changes on designs. one time Changes free. Then (basic extra charges applicable).',
  'Once carpentry boxing work and false ceiling work completed without any complete Final finishing, any changes in works (extra charges applicable).',
  'The exact price of your project will depend on measurements, scope of work and change in designs/ material / finishes. Based on these revisions, you can expect the quote to raise or drop by approximately 10-15%.',
]

const DEFAULT_CLIENT_SCOPE = [
  'Kitchen appliances (Chimney, HOB, Refrigerator, OTG microwave, Dishwasher, Water purifier, Washing machine, etc.)',
  'Washroom fixtures',
  'Sink bowl, faucets, vanity bowl, etc.',
  'Kitchen & other areas counter tops, tiles',
  'Wall painting & wall papers',
  'Electrical chippings, and boards shiftings',
]

const DEFAULT_SPECS = [
  { category: 'Full Modular', particulars: 'Carcass', description: 'Imported 710 Gurjan grade Plywood BWP (Boiling Water Proof) with 0.8mm Laminate.' },
  { category: 'Full Modular', particulars: 'Shutters Base Material', description: '710 Gurjan grade HDHMR.' },
  { category: 'Full Modular', particulars: 'Outer Laminate', description: '1mm thickness, upto Rs1,800/Laminate. Glossy or Matt Finish.' },
  { category: 'Full Modular', particulars: 'Inner Laminate', description: '0.8mm thickness colour Fabric laminate.' },
  { category: 'Full Modular', particulars: 'Shutter Edge Finish', description: '2mm PVC edge binding. All internal shelves are edge banded with 0.8mm without sharp edges.' },
  { category: 'Full Modular', particulars: 'Hardware', description: 'Hettich, Ebco, sleek soft close.' },
  { category: 'Full Modular', particulars: 'Locks', description: '2 locks/bedroom Europa/Godrej make.' },
  { category: 'Full Modular', particulars: 'Handles', description: 'SS finish (4-10 inches). Max. Rs. 200/handle. Max budget for handles will be of Rs10,000/- (including push opens for lofts).' },
  { category: 'Full Modular', particulars: 'Glass', description: 'Modi - Guard/Saint Gobain.' },
  { category: 'Full Modular', particulars: 'Drawers', description: '2 draws / Wardrobe. Extra draws, each will be charged 2,500/- per draw.' },
  { category: 'Full Modular', particulars: 'Inner Shelves', description: '0.8mm Edge taping will be used for internal shelves.' },
  { category: 'FALSE CEILING', particulars: 'False ceiling Boards', description: 'Saint gobain gypsum Gyproc 12mm boards with Ultra channels will be used.' },
  { category: 'FALSE CEILING', particulars: 'False ceiling Channels', description: '0.4mm and 0.5mm Ultra channels will be used.' },
  { category: 'FALSE CEILING', particulars: 'Paints', description: 'Asian Paints will be used. 2 Coats Putty+1 Coat Primary+2 Coats Asian Tractor Emulsion paint.' },
  { category: 'FALSE CEILING', particulars: 'Electrical Wires', description: 'client scope' },
  { category: 'FALSE CEILING', particulars: 'Electrical pipes', description: 'client scope' },
]

const DEFAULT_TERMS = [
  'Payment will be collected in prior to provision of services/goods described in this quote.',
  'Please confirm your acceptance of this quote by signing this document.',
  'Above information is not an invoice and only an estimate of services/goods described above.',
  'Providing main power supply will be under customer scope of work.',
  'Any other additional works will be charged extra.',
  'The exact price of the project will depend on final measurements based on which the final amount may vary +/- 5 to 10% of the above quote.',
  'If there is any revision in the scope of work like change in designs, materials or finishes there will be corresponding raise or drop of the estimated quote.',
  'To move forward to design phase, you will have to pay 10% of this estimate as a non-refundable advance.',
  'Payment: 10% advance, 40% after designs completed, 45% after installation of Carcass at the site, 5% after handover.',
  'Flat deep cleaning will be done before handing over the flat.',
  'Curtain Rods and bathroom fittings will be charged as per actuals, has to be paid directly to carpenter.',
  'Customer should be physically available while installing bathroom fittings. If there is any tile or internal pipe damage, customer has to take the responsibility.',
  'Electrical fittings can be taken care, but charged as per actuals.',
  '2D & 3D designs will be provided.',
  'Warranty: The warranty provides you with free repairs of the product including parts (Comprehensive), for upto 10 years and free labour upto one year. The warranty does not apply to cosmetic damage, such as scratches, cracks or general wear & tear.',
  'Warranty is applicable only after full & final payment is made.',
  '***Any changes in scope of work or delay in selection (like handles, veneer, granite/quartz) may delay the work progress.***',
  'Estimated work duration: 45 Working days after starting work on site.',
  'Please ensure that payments are made as per the scheduled timelines mentioned above, so as not to impact the deliverable timelines.',
  'Please note that there may be minor snags/alignments which may remain and we assure of time bound service to close the same. However final payment should not be held for it.',
  'If service lift which can accommodate 8x4 plywood sheets is not there, material lifting charges will be added extra as per actuals. (Appx cost may range from 10,000-15,000)',
  'When civil work is done at site (including false ceiling, electrical, plumbing, gas piping, wall demolition, wall partition etc.), hand marks and scratches are bound to occur and cannot be avoided. It\'s recommended to have a final coat of paint for walls after completion of all interiors.',
  'Wallpapers and other artifacts shown in the 3D are for creative presentation purpose only.',
]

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
  name: 'Kitchen',
  kind: 'woodwork',
  accessoriesAmount: 0,
  items: [{ ...EMPTY_LINE }],
}

function lineAmount(it) {
  if (it.complementary) return 0
  const sft = Number(it.sft)
  const rate = Number(it.rate) || 0
  const length = Number(it.length) || 0
  const height = Number(it.height) || 0
  const computedSft =
    Number.isFinite(sft) && sft > 0 ? sft : length && height ? length * height : 0
  const explicit = Number(it.amount)
  if (explicit > 0 && !(computedSft > 0 && rate > 0)) return explicit
  if (computedSft > 0 && rate > 0) return computedSft * rate
  return explicit || 0
}

export function computeFormalTotals(doc) {
  const rooms = (doc.rooms || []).map((room) => {
    const items = (room.items || []).map((it) => {
      const length = Number(it.length) || 0
      const height = Number(it.height) || 0
      let sft = Number(it.sft) || 0
      if ((!sft || sft <= 0) && length && height) sft = length * height
      const rate = Number(it.rate) || 0
      const amount = lineAmount({ ...it, sft, rate, length, height })
      return {
        ...it,
        length,
        height,
        sft,
        rate,
        amount,
        complementary: !!it.complementary,
      }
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
  const paymentSchedule = (doc.paymentSchedule || []).map((p) => {
    const percent = Number(p.percent) || 0
    return {
      ...p,
      percent,
      amount: Math.round((subtotal * percent) / 100),
    }
  })

  return {
    rooms,
    paymentSchedule,
    subtotal,
    grandTotal: subtotal,
  }
}

function seedDefaults(body, tenant) {
  return {
    companyName: tenant?.name || 'Company',
    companyLogo: tenant?.logoUrl || '',
    enquiryContact: '',
    enquiryPhone: '',
    titleBand: 'Quotation',
    subtitleBand: '',
    specialNotesTitle: 'Special Notes and Instructions',
    paymentDetailsTitle: 'Payment details',
    clientScopeTitle: "Client's Scope Of work Details",
    termsTitle: 'Terms & Conditions',
    roomSummaryLabel: 'Room Summary',
    customer: {},
    rooms: [{ ...EMPTY_ROOM, items: [{ ...EMPTY_LINE }] }],
    paymentSchedule: DEFAULT_PAYMENT.map((p) => ({ ...p, amount: 0 })),
    specialNotes: [...DEFAULT_NOTES],
    gstNote: '18% GST Is Applicable As Per The Govt Norms.',
    validityDays: 60,
    clientScope: [...DEFAULT_CLIENT_SCOPE],
    specifications: DEFAULT_SPECS.map((s) => ({ ...s })),
    termsAndConditions: [...DEFAULT_TERMS],
    signatoryTitle: 'Founder And CEO',
    customerSignatureLabel: 'Customer Signature:',
    companySignatureLabel: 'Founder And CEO Signature:',
    footerConfidential: 'Confidential',
    ...body,
    customer: { ...(body.customer || {}) },
  }
}

const lineZod = z.object({
  _id: z.any().optional(),
  product: z.string().optional(),
  materialFinish: z.string().optional(),
  length: z.number().optional(),
  height: z.number().optional(),
  sft: z.number().optional(),
  rate: z.number().optional(),
  amount: z.number().optional(),
  complementary: z.boolean().optional(),
  note: z.string().optional(),
})

const roomZod = z.object({
  _id: z.any().optional(),
  name: z.string().optional(),
  kind: z
    .enum(['woodwork', 'false_ceiling', 'electrical', 'misc', 'other'])
    .optional(),
  accessoriesAmount: z.number().optional(),
  woodWorks: z.number().optional(),
  amount: z.number().optional(),
  items: z.array(lineZod).optional(),
})

router.get(
  '/formal-quotations',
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
        { quoteNumber: new RegExp(q, 'i') },
        { 'customer.name': new RegExp(q, 'i') },
        { customerId: new RegExp(q, 'i') },
      ]
    }

    const quotations = await FormalQuotation.find(filter)
      .populate('projectId', 'name clientName')
      .sort({ quoteDate: -1, createdAt: -1 })
      .limit(200)
      .lean()

    res.json({ success: true, quotations })
  }),
)

router.get(
  '/formal-quotations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const quotation = await FormalQuotation.findOne(
      tenantFilter(req, { _id: req.params.id }),
    )
      .populate('projectId', 'name clientName clientEmail location address')
      .lean()
    if (!quotation) throw new AppError('Quotation not found', 404)
    res.json({ success: true, quotation })
  }),
)

async function nextQuoteNumber(req) {
  const count = await FormalQuotation.countDocuments(tenantFilter(req, {}))
  let n = count + 1
  for (let i = 0; i < 50; i += 1) {
    const candidate = `Q-${n}`
    const exists = await FormalQuotation.findOne(
      tenantFilter(req, { quoteNumber: candidate }),
    ).lean()
    if (!exists) return candidate
    n += 1
  }
  return `Q-${Date.now()}`
}

router.post(
  '/formal-quotations',
  requireAuth,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      quoteNumber: z.string().optional(),
      quoteDate: z.string().optional(),
      customerId: z.string().optional(),
      status: z.enum(['draft', 'sent', 'accepted', 'rejected']).optional(),
      projectId: z.string().optional(),
      customer: z.record(z.string()).optional(),
      companyName: z.string().optional(),
      companyLogo: z.string().optional(),
      enquiryContact: z.string().optional(),
      enquiryPhone: z.string().optional(),
      titleBand: z.string().optional(),
      subtitleBand: z.string().optional(),
      specialNotesTitle: z.string().optional(),
      paymentDetailsTitle: z.string().optional(),
      clientScopeTitle: z.string().optional(),
      termsTitle: z.string().optional(),
      roomSummaryLabel: z.string().optional(),
      rooms: z.array(roomZod).optional(),
      paymentSchedule: z
        .array(
          z.object({
            _id: z.any().optional(),
            label: z.string().optional(),
            percent: z.number().optional(),
            amount: z.number().optional(),
          }),
        )
        .optional(),
      specialNotes: z.array(z.string()).optional(),
      gstNote: z.string().optional(),
      validityDays: z.number().optional(),
      clientScope: z.array(z.string()).optional(),
      specifications: z
        .array(
          z.object({
            _id: z.any().optional(),
            category: z.string().optional(),
            particulars: z.string().optional(),
            description: z.string().optional(),
          }),
        )
        .optional(),
      termsAndConditions: z.array(z.string()).optional(),
      signatoryTitle: z.string().optional(),
      customerSignatureLabel: z.string().optional(),
      companySignatureLabel: z.string().optional(),
      footerConfidential: z.string().optional(),
    })

    const data = schema.parse(req.body)
    const tenant = req.tenant || (await Tenant.findById(req.tenantId))

    let quoteNumber = String(data.quoteNumber || '').trim()
    if (!quoteNumber) {
      quoteNumber = await nextQuoteNumber(req)
    } else {
      const exists = await FormalQuotation.findOne(
        tenantFilter(req, { quoteNumber }),
      ).lean()
      if (exists) {
        // Client often guesses Q-1 from a project-scoped empty list — allocate next free.
        quoteNumber = await nextQuoteNumber(req)
      }
    }

    const merged = seedDefaults(
      {
        ...data,
        quoteNumber,
        createdBy: req.user._id,
        quoteDate: data.quoteDate ? new Date(data.quoteDate) : new Date(),
      },
      tenant,
    )
    const totals = computeFormalTotals(merged)

    const quotation = await FormalQuotation.create(
      withTenant(req, { ...merged, ...totals }),
    )
    res.status(201).json({ success: true, quotation })
  }),
)

router.post(
  '/formal-quotations/:id/duplicate',
  requireAuth,
  asyncHandler(async (req, res) => {
    const source = await FormalQuotation.findOne(
      tenantFilter(req, { _id: req.params.id }),
    ).lean()
    if (!source) throw new AppError('Quotation not found', 404)
    const { _id, __v, createdAt, updatedAt, ...details } = source

    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const quotation = await FormalQuotation.create(withTenant(req, {
          ...details,
          quoteNumber: await nextQuoteNumber(req),
          quoteDate: new Date(),
          status: 'draft',
          createdBy: req.user._id,
        }))
        return res.status(201).json({ success: true, quotation })
      } catch (error) {
        if (error.code !== 11000 || !error.keyPattern?.quoteNumber) throw error
      }
    }
    throw new AppError('Could not assign a document number. Try again.', 409)
  }),
)

router.patch(
  '/formal-quotations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const quotation = await FormalQuotation.findOne(
      tenantFilter(req, { _id: req.params.id }),
    )
    if (!quotation) throw new AppError('Quotation not found', 404)

    const allowed = [
      'quoteNumber',
      'quoteDate',
      'customerId',
      'status',
      'projectId',
      'customer',
      'companyName',
      'companyLogo',
      'enquiryContact',
      'enquiryPhone',
      'titleBand',
      'subtitleBand',
      'specialNotesTitle',
      'paymentDetailsTitle',
      'clientScopeTitle',
      'termsTitle',
      'roomSummaryLabel',
      'rooms',
      'paymentSchedule',
      'specialNotes',
      'gstNote',
      'validityDays',
      'clientScope',
      'specifications',
      'termsAndConditions',
      'signatoryTitle',
      'customerSignatureLabel',
      'companySignatureLabel',
      'footerConfidential',
    ]

    for (const key of allowed) {
      if (req.body[key] === undefined) continue
      if (key === 'quoteDate') {
        quotation.quoteDate = new Date(req.body.quoteDate)
      } else if (key === 'customer') {
        quotation.customer = {
          ...(quotation.customer?.toObject?.() || quotation.customer || {}),
          ...req.body.customer,
        }
        quotation.markModified('customer')
      } else if (
        [
          'rooms',
          'paymentSchedule',
          'specialNotes',
          'clientScope',
          'specifications',
          'termsAndConditions',
        ].includes(key)
      ) {
        quotation[key] = req.body[key]
        quotation.markModified(key)
      } else {
        quotation[key] = req.body[key]
      }
    }

    const totals = computeFormalTotals(quotation.toObject())
    quotation.rooms = totals.rooms
    quotation.paymentSchedule = totals.paymentSchedule
    quotation.subtotal = totals.subtotal
    quotation.grandTotal = totals.grandTotal
    quotation.markModified('rooms')
    quotation.markModified('paymentSchedule')
    await quotation.save()

    res.json({ success: true, quotation })
  }),
)

router.delete(
  '/formal-quotations/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const quotation = await FormalQuotation.findOne(
      tenantFilter(req, { _id: req.params.id }),
    )
    if (!quotation) throw new AppError('Quotation not found', 404)
    await FormalQuotation.deleteOne({ _id: quotation._id })
    res.json({ success: true })
  }),
)

export default router
export { EMPTY_LINE, EMPTY_ROOM, DEFAULT_PAYMENT, DEFAULT_NOTES }
