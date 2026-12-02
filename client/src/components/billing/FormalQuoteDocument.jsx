import { assetUrl } from '../../lib/api'

const SHEET =
  'formal-quote-sheet relative mx-auto w-full max-w-[210mm] overflow-hidden bg-[#fffffe] text-[10px] leading-snug text-[#1c1918] print:shadow-none'

const inr = (n) =>
  `₹ ${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`

const inrDec = (n) =>
  `₹ ${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

function fmtDate(d) {
  if (!d) return ''
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  } catch {
    return String(d)
  }
}

function fmtNum(n) {
  const v = Number(n)
  if (!v) return '—'
  return Number(v.toFixed(2)).toLocaleString('en-IN')
}

function resolveTitle(quotation) {
  const raw = String(quotation?.titleBand || '').trim()
  if (!raw || /^project summary$/i.test(raw)) return 'Quotation'
  return raw
}

function PageFoot({ page, total, confidential }) {
  return (
    <div className="mt-auto flex items-center justify-between border-t border-[#e6ded2] pt-2 text-[9px] text-[#6b6560]">
      <span>{confidential || 'Confidential'}</span>
      <span>
        Page {page}
        {total ? ` of ${total}` : ''}
      </span>
    </div>
  )
}

function RoomTable({ room, showRate = true, roomSummaryLabel }) {
  const items = room?.items || []
  const isMisc = room?.kind === 'misc'
  return (
    <div className="mb-4 break-inside-avoid">
      <div className="mb-1 flex items-center justify-between rounded-sm bg-[#1c1918] px-2 py-1.5 text-[11px] font-semibold text-[#ffffff]">
        <span>
          {roomSummaryLabel || 'Room Summary'} — {room?.name || 'Room'}
        </span>
        <span className="tabular-nums">{inr(room?.amount)}</span>
      </div>
      <table className="w-full border-collapse text-[9px]">
        <thead>
          <tr className="bg-[#c45c26] text-[9px] font-bold uppercase tracking-wide text-[#ffffff]">
            <th className="border border-[#a34a1c] px-1.5 py-1.5 text-center w-8">
              S.NO
            </th>
            <th className="border border-[#a34a1c] px-1.5 py-1.5 text-left">
              {isMisc ? 'Particulars' : 'Product'}
            </th>
            <th className="border border-[#a34a1c] px-1.5 py-1.5 text-left">
              Material Finish
            </th>
            <th className="border border-[#a34a1c] px-1 py-1.5 text-center w-10">
              L
            </th>
            <th className="border border-[#a34a1c] px-1 py-1.5 text-center w-10">
              H
            </th>
            <th className="border border-[#a34a1c] px-1 py-1.5 text-center w-12">
              SFT
            </th>
            {showRate ? (
              <th className="border border-[#a34a1c] px-1 py-1.5 text-right w-14">
                Rate
              </th>
            ) : null}
            <th className="border border-[#a34a1c] px-1.5 py-1.5 text-right w-20">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 ? (
            <tr>
              <td
                colSpan={showRate ? 8 : 7}
                className="border border-[#e6ded2] px-2 py-3 text-center text-[#6b6560]"
              >
                No line items
              </td>
            </tr>
          ) : (
            items.map((it, i) => (
              <tr
                key={it._id || i}
                className={i % 2 === 0 ? 'bg-white' : 'bg-[#faf7f2]'}
              >
                <td className="border border-[#e6ded2] px-1.5 py-1.5 text-center tabular-nums text-[#1c1918]">
                  {i + 1}
                </td>
                <td className="border border-[#e6ded2] px-1.5 py-1.5 font-medium whitespace-pre-line text-[#1c1918]">
                  {it.product || '—'}
                </td>
                <td className="border border-[#e6ded2] px-1.5 py-1.5 whitespace-pre-line text-[#1c1918]">
                  {it.materialFinish || '—'}
                </td>
                <td className="border border-[#e6ded2] px-1 py-1.5 text-center tabular-nums text-[#1c1918]">
                  {fmtNum(it.length)}
                </td>
                <td className="border border-[#e6ded2] px-1 py-1.5 text-center tabular-nums text-[#1c1918]">
                  {fmtNum(it.height)}
                </td>
                <td className="border border-[#e6ded2] px-1 py-1.5 text-center tabular-nums text-[#1c1918]">
                  {fmtNum(it.sft)}
                </td>
                {showRate ? (
                  <td className="border border-[#e6ded2] px-1 py-1.5 text-right tabular-nums text-[#1c1918]">
                    {it.complementary
                      ? '—'
                      : Number(it.rate || 0).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                  </td>
                ) : null}
                <td className="border border-[#e6ded2] px-1.5 py-1.5 text-right font-semibold tabular-nums text-[#1c1918]">
                  {it.complementary ? (
                    <span className="text-[#0f766e]">complementary</span>
                  ) : (
                    inr(it.amount)
                  )}
                </td>
              </tr>
            ))
          )}
          <tr className="bg-[#f4ebe0] font-bold">
            <td
              colSpan={showRate ? 7 : 6}
              className="border border-[#e6ded2] px-1.5 py-1.5 text-right uppercase text-[#1c1918]"
            >
              Total
            </td>
            <td className="border border-[#e6ded2] px-1.5 py-1.5 text-right tabular-nums text-[#c45c26]">
              {inr(room?.amount)}
            </td>
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-[8px] italic text-[#6b6560]">
        Quotation below details in approx. Amount will be changed as per
        Requirements &amp; Designs.
      </p>
    </div>
  )
}

/**
 * Multi-page woodwork / false-ceiling quotation:
 * quotation summary → room tables → client scope → specs & terms.
 */
export function FormalQuoteDocument({ quotation, tenant }) {
  if (!quotation) return null

  const rooms = quotation.rooms || []
  const payments = quotation.paymentSchedule || []
  const notes = quotation.specialNotes || []
  const clientScope = quotation.clientScope || []
  const specs = quotation.specifications || []
  const terms = quotation.termsAndConditions || []
  const logo = assetUrl(quotation.companyLogo || tenant?.logoUrl || '')
  const grand = Number(quotation.grandTotal) || 0
  const title = resolveTitle(quotation)
  const specialNotesTitle =
    quotation.specialNotesTitle || 'Special Notes and Instructions'
  const paymentDetailsTitle =
    quotation.paymentDetailsTitle || 'Payment details'
  const clientScopeTitle =
    quotation.clientScopeTitle || "Client's Scope Of work Details"
  const termsTitle = quotation.termsTitle || 'Terms & Conditions'
  const roomSummaryLabel = quotation.roomSummaryLabel || 'Room Summary'

  const specGroups = []
  let curCat = null
  specs.forEach((s) => {
    const cat = s.category || 'SPECIFICATIONS'
    if (cat !== curCat) {
      specGroups.push({ category: cat, rows: [s] })
      curCat = cat
    } else {
      specGroups[specGroups.length - 1].rows.push(s)
    }
  })

  const detailPages = []
  for (let i = 0; i < rooms.length; i += 2) {
    detailPages.push(rooms.slice(i, i + 2))
  }
  if (!detailPages.length) detailPages.push([])

  const annexPages = []
  if (clientScope.length) annexPages.push('scope')
  if (specs.length || terms.length) annexPages.push('specs')

  const totalPages = 1 + detailPages.length + annexPages.length

  let pageNo = 1

  return (
    <div id="formal-quote-print" className="space-y-6 print:space-y-0">
      <article className={`${SHEET} flex min-h-[281mm] flex-col p-5 shadow-lg`}>
        <header className="mb-4">
          <div className="flex flex-col items-center text-center">
            {logo ? (
              <img
                src={logo}
                alt=""
                className="mb-1 max-h-14 object-contain"
                crossOrigin="anonymous"
              />
            ) : (
              <p className="text-[14px] font-bold uppercase tracking-wide text-[#1c1918]">
                {quotation.companyName || tenant?.name || 'Company'}
              </p>
            )}
            {logo && (quotation.companyName || tenant?.name) ? (
              <p className="text-[11px] font-semibold uppercase text-[#1c1918]">
                {quotation.companyName || tenant?.name}
              </p>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap items-start justify-end gap-x-4 gap-y-0.5 text-right text-[10px] text-[#1c1918]">
            <p>
              <span className="font-semibold">Date</span>{' '}
              {fmtDate(quotation.quoteDate)}
            </p>
            <p>
              <span className="font-semibold">Quote #</span>{' '}
              {quotation.quoteNumber || '—'}
            </p>
            {quotation.customerId ? (
              <p>
                <span className="font-semibold">Customer ID</span>{' '}
                {quotation.customerId}
              </p>
            ) : null}
          </div>
        </header>

        <div className="mb-3 overflow-hidden rounded-sm">
          <div className="bg-[#0f766e] px-3 py-2.5 text-center text-[13px] font-bold uppercase tracking-[0.12em] text-[#ffffff]">
            {title}
          </div>
        </div>

        <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-[1.1fr_1fr]">
          <div className="rounded-sm border border-[#e6ded2] bg-[#faf7f2] p-2.5 text-[#1c1918]">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-[#0f766e]">
              Customer
            </p>
            <p className="text-[11px] font-semibold">
              Name:- {quotation.customer?.name || '—'}
            </p>
            <p className="mt-1 whitespace-pre-line text-[10px]">
              Address :- {quotation.customer?.address || '—'}
            </p>
            <p className="mt-1 text-[10px]">
              [Flat No: {quotation.customer?.flatNo || '—'} ]
            </p>
            <p className="text-[10px]">
              [Mail ID: - {quotation.customer?.email || '—'} ]
            </p>
            <p className="text-[10px]">
              [Phone: {quotation.customer?.phone || '—'} ]
            </p>
          </div>
          <div className="flex flex-col justify-center rounded-sm border border-[#e6ded2] bg-[#fff7ed] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#c45c26]">
              Grand total
            </p>
            <p className="mt-1 text-[22px] font-bold tabular-nums text-[#1c1918]">
              {inr(grand)}
            </p>
            <p className="mt-1 text-[9px] text-[#6b6560]">
              Subtotal {inrDec(quotation.subtotal)}
            </p>
          </div>
        </div>

        <table className="mb-3 w-full border-collapse text-[9px]">
          <thead>
            <tr className="bg-[#0f766e] text-[#ffffff]">
              <th className="border border-[#0d5f58] px-1.5 py-1.5 text-center w-10">
                S.NO
              </th>
              <th className="border border-[#0d5f58] px-1.5 py-1.5 text-left">
                ROOM NAMES
              </th>
              <th className="border border-[#0d5f58] px-1.5 py-1.5 text-right">
                WOOD WORKS
              </th>
              <th className="border border-[#0d5f58] px-1.5 py-1.5 text-right">
                ACCESSORIES
              </th>
              <th className="border border-[#0d5f58] px-1.5 py-1.5 text-right">
                AMOUNT
              </th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r, i) => (
              <tr
                key={r._id || i}
                className={i % 2 === 0 ? 'bg-white' : 'bg-[#f0fdfa]'}
              >
                <td className="border border-[#e6ded2] px-1.5 py-1.5 text-center tabular-nums text-[#1c1918]">
                  {i + 1}
                </td>
                <td className="border border-[#e6ded2] px-1.5 py-1.5 font-medium text-[#1c1918]">
                  {r.name || '—'}
                </td>
                <td className="border border-[#e6ded2] px-1.5 py-1.5 text-right tabular-nums text-[#1c1918]">
                  {inrDec(r.woodWorks)}
                </td>
                <td className="border border-[#e6ded2] px-1.5 py-1.5 text-right tabular-nums text-[#1c1918]">
                  {Number(r.accessoriesAmount)
                    ? inrDec(r.accessoriesAmount)
                    : '₹ -'}
                </td>
                <td className="border border-[#e6ded2] px-1.5 py-1.5 text-right font-semibold tabular-nums text-[#1c1918]">
                  {inr(r.amount)}
                </td>
              </tr>
            ))}
            <tr className="bg-[#0f766e] font-bold text-[#ffffff]">
              <td
                colSpan={4}
                className="border border-[#0d5f58] px-1.5 py-1.5 text-right uppercase"
              >
                Total
              </td>
              <td className="border border-[#0d5f58] px-1.5 py-1.5 text-right tabular-nums">
                {inr(grand)}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mb-3 rounded-sm border border-[#e6ded2]">
          <div className="bg-[#1c1918] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#ffffff]">
            {specialNotesTitle}
          </div>
          <ul className="space-y-0.5 px-2.5 py-2 text-[8.5px] leading-snug text-[#1c1918]">
            {notes
              .filter((n) => String(n).trim())
              .map((n, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="shrink-0 text-[#c45c26]">•</span>
                  <span>{n}</span>
                </li>
              ))}
          </ul>
          {quotation.gstNote ? (
            <p className="border-t border-[#e6ded2] px-2.5 py-1.5 text-[9px] font-bold text-[#0f766e]">
              | {quotation.gstNote}
            </p>
          ) : null}
        </div>

        <div className="mb-3 w-full max-w-[280px] overflow-hidden rounded-sm border border-[#e6ded2]">
          <div className="bg-[#c45c26] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#ffffff]">
            {paymentDetailsTitle}
          </div>
          <table className="w-full border-collapse text-[9px]">
            <tbody>
              {payments.map((p, i) => {
                const label = String(p.label || '').trim()
                const showLabel =
                  label &&
                  !/^subtotal$/i.test(label) &&
                  !/^0\.00\s*%$/i.test(label) &&
                  !/^total$/i.test(label)
                return (
                  <tr key={p._id || i} className="border-b border-[#e6ded2]">
                    <td className="px-2 py-1 font-semibold text-[#c45c26]">
                      {showLabel ? (
                        <span className="mr-2 font-medium text-[#1c1918]">
                          {label}
                        </span>
                      ) : null}
                      :{p.percent}%
                    </td>
                    <td className="px-2 py-1 text-right font-semibold tabular-nums text-[#1c1918]">
                      {inr(p.amount)}
                    </td>
                  </tr>
                )
              })}
              <tr className="bg-[#fff7ed] font-bold text-[#1c1918]">
                <td className="px-2 py-1.5">Total</td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {inr(grand)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[10px] font-semibold text-[#1c1918]">
              {quotation.customerSignatureLabel || 'Customer Signature:'}
            </p>
            <div className="mt-10 border-b border-[#1c1918]" />
          </div>
          <div>
            <p className="text-[10px] font-semibold text-[#1c1918]">
              {quotation.companySignatureLabel ||
                'Founder And CEO Signature:'}
            </p>
            <div className="mt-10 border-b border-[#1c1918]" />
          </div>
        </div>

        <PageFoot
          page={pageNo++}
          total={totalPages}
          confidential={quotation.footerConfidential}
        />
      </article>

      {detailPages.map((chunk, pi) => (
        <article
          key={`detail-${pi}`}
          className={`${SHEET} flex min-h-[281mm] flex-col p-5 shadow-lg`}
        >
          <div className="mb-3 flex items-center justify-between border-b border-[#e6ded2] pb-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#0f766e]">
              {quotation.companyName || tenant?.name || 'Quotation'} — Room
              details
            </p>
            <p className="text-[10px] text-[#6b6560]">
              Quote # {quotation.quoteNumber}
            </p>
          </div>
          {chunk.length === 0 ? (
            <p className="py-8 text-center text-[11px] text-[#6b6560]">
              Add rooms and line items in Customize to fill this page.
            </p>
          ) : (
            chunk.map((room, ri) => (
              <RoomTable
                key={room._id || `${pi}-${ri}`}
                room={room}
                roomSummaryLabel={roomSummaryLabel}
              />
            ))
          )}
          <PageFoot
            page={pageNo++}
            total={totalPages}
            confidential={quotation.footerConfidential}
          />
        </article>
      ))}

      {annexPages.includes('scope') ? (
        <article
          className={`${SHEET} flex min-h-[281mm] flex-col p-5 shadow-lg`}
        >
          <div className="mb-3 bg-[#1c1918] px-3 py-2 text-[12px] font-bold uppercase tracking-wide text-[#ffffff]">
            {clientScopeTitle}
          </div>
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="bg-[#c45c26] text-[#ffffff]">
                <th className="border border-[#a34a1c] px-2 py-1.5 text-center w-12">
                  S.NO
                </th>
                <th className="border border-[#a34a1c] px-2 py-1.5 text-left">
                  Particulars
                </th>
              </tr>
            </thead>
            <tbody>
              {clientScope
                .filter((row) => String(row).trim())
                .map((row, i) => (
                  <tr
                    key={i}
                    className={i % 2 === 0 ? 'bg-white' : 'bg-[#faf7f2]'}
                  >
                    <td className="border border-[#e6ded2] px-2 py-2 text-center tabular-nums text-[#1c1918]">
                      {i + 1}
                    </td>
                    <td className="border border-[#e6ded2] px-2 py-2 text-[#1c1918]">
                      {row}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>

          <div className="mt-8 grid grid-cols-2 gap-8">
            <div>
              <p className="text-[10px] font-semibold text-[#1c1918]">
                {quotation.customerSignatureLabel || 'Customer Signature:'}
              </p>
              <div className="mt-10 border-b border-[#1c1918]" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#1c1918]">
                {quotation.companySignatureLabel ||
                  'Founder And CEO Signature:'}
              </p>
              <div className="mt-10 border-b border-[#1c1918]" />
            </div>
          </div>

          {(quotation.enquiryContact || quotation.enquiryPhone) && (
            <p className="mt-6 text-[10px] text-[#1c1918]">
              If you have any enquiries concerning this quote, please contact{' '}
              <span className="font-semibold">
                {quotation.enquiryContact || 'us'}
                {quotation.enquiryPhone
                  ? `: ${quotation.enquiryPhone}`
                  : ''}
              </span>
              .
            </p>
          )}

          <PageFoot
            page={pageNo++}
            total={totalPages}
            confidential={quotation.footerConfidential}
          />
        </article>
      ) : null}

      {annexPages.includes('specs') ? (
        <article
          className={`${SHEET} flex min-h-[281mm] flex-col p-5 shadow-lg`}
        >
          {specGroups.map((g, gi) => (
            <div key={gi} className="mb-4">
              <div className="mb-1 bg-[#0f766e] px-2 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#ffffff]">
                {g.category || 'SPECIFICATIONS'}
              </div>
              <table className="w-full border-collapse text-[9px]">
                <thead>
                  <tr className="bg-[#f4ebe0] text-[#1c1918]">
                    <th className="border border-[#e6ded2] px-1.5 py-1 text-center w-10">
                      Sr.No
                    </th>
                    <th className="border border-[#e6ded2] px-1.5 py-1 text-left w-36">
                      Particulars
                    </th>
                    <th className="border border-[#e6ded2] px-1.5 py-1 text-left">
                      Description
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((row, i) => (
                    <tr key={row._id || i}>
                      <td className="border border-[#e6ded2] px-1.5 py-1 text-center tabular-nums text-[#1c1918]">
                        {i + 1}
                      </td>
                      <td className="border border-[#e6ded2] px-1.5 py-1 font-semibold text-[#1c1918]">
                        {row.particulars}
                      </td>
                      <td className="border border-[#e6ded2] px-1.5 py-1 whitespace-pre-line text-[#1c1918]">
                        {row.description}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {terms.length ? (
            <div className="mb-4">
              <div className="mb-1 bg-[#1c1918] px-2 py-1.5 text-[11px] font-bold uppercase tracking-wide text-[#ffffff]">
                {termsTitle}
              </div>
              <ol className="list-decimal space-y-1 pl-4 text-[9px] leading-relaxed text-[#1c1918]">
                {terms
                  .filter((t) => String(t).trim())
                  .map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
              </ol>
            </div>
          ) : null}

          <div className="mt-6 grid grid-cols-2 gap-8">
            <div>
              <p className="text-[10px] font-semibold text-[#1c1918]">
                Client&apos;s Signature
              </p>
              <div className="mt-10 border-b border-[#1c1918]" />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-[#1c1918]">
                Authorized signatory
              </p>
              <div className="mt-10 border-b border-[#1c1918]" />
            </div>
          </div>

          <PageFoot
            page={pageNo++}
            total={totalPages}
            confidential={quotation.footerConfidential}
          />
        </article>
      ) : null}
    </div>
  )
}
