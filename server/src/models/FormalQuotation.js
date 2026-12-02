import mongoose from 'mongoose'

const lineSchema = new mongoose.Schema(
  {
    product: { type: String, default: '' },
    materialFinish: { type: String, default: '' },
    length: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    sft: { type: Number, default: 0 },
    rate: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    complementary: { type: Boolean, default: false },
    note: { type: String, default: '' },
  },
  { _id: true },
)

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    kind: {
      type: String,
      enum: ['woodwork', 'false_ceiling', 'electrical', 'misc', 'other'],
      default: 'woodwork',
    },
    accessoriesAmount: { type: Number, default: 0 },
    items: [lineSchema],
    /** Computed: sum of non-complementary item amounts */
    woodWorks: { type: Number, default: 0 },
    /** Computed: woodWorks + accessoriesAmount */
    amount: { type: Number, default: 0 },
  },
  { _id: true },
)

const paymentSchema = new mongoose.Schema(
  {
    label: { type: String, default: '' },
    percent: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
  },
  { _id: true },
)

const specSchema = new mongoose.Schema(
  {
    category: { type: String, default: '' },
    particulars: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: true },
)

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    address: { type: String, default: '' },
    flatNo: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
  },
  { _id: false },
)

const formalQuotationSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      index: true,
    },
    quoteNumber: { type: String, required: true, trim: true },
    quoteDate: { type: Date, default: Date.now },
    customerId: { type: String, default: '' },
    status: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'rejected'],
      default: 'draft',
    },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },

    customer: { type: customerSchema, default: () => ({}) },

    companyName: { type: String, default: '' },
    companyLogo: { type: String, default: '' },
    enquiryContact: { type: String, default: '' },
    enquiryPhone: { type: String, default: '' },

    titleBand: { type: String, default: 'Quotation' },
    subtitleBand: { type: String, default: '' },
    specialNotesTitle: {
      type: String,
      default: 'Special Notes and Instructions',
    },
    paymentDetailsTitle: { type: String, default: 'Payment details' },
    clientScopeTitle: {
      type: String,
      default: "Client's Scope Of work Details",
    },
    termsTitle: { type: String, default: 'Terms & Conditions' },
    roomSummaryLabel: { type: String, default: 'Room Summary' },

    rooms: [roomSchema],
    paymentSchedule: [paymentSchema],
    specialNotes: [{ type: String }],
    gstNote: {
      type: String,
      default: '18% GST Is Applicable As Per The Govt Norms.',
    },
    validityDays: { type: Number, default: 60 },
    clientScope: [{ type: String }],
    specifications: [specSchema],
    termsAndConditions: [{ type: String }],

    signatoryTitle: { type: String, default: 'Founder And CEO' },
    customerSignatureLabel: { type: String, default: 'Customer Signature:' },
    companySignatureLabel: {
      type: String,
      default: 'Founder And CEO Signature:',
    },
    footerConfidential: { type: String, default: 'Confidential' },

    subtotal: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
)

formalQuotationSchema.index({ tenantId: 1, quoteNumber: 1 }, { unique: true })

export const FormalQuotation = mongoose.model(
  'FormalQuotation',
  formalQuotationSchema,
)
