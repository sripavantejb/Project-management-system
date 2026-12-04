/**
 * Client collections: approved contract vs money actually received.
 * Receipts are the ledger. Paid tax invoices count too, unless a receipt
 * already points at that invoice.
 */

export function receivedByProject(receipts = [], paidInvoices = []) {
  const totals = new Map()
  const linkedInvoices = new Set()

  for (const receipt of receipts) {
    if (receipt.invoiceId) linkedInvoices.add(String(receipt.invoiceId))
    const key = String(receipt.projectId?._id || receipt.projectId || '')
    if (!key) continue
    totals.set(key, (totals.get(key) || 0) + (Number(receipt.amount) || 0))
  }

  for (const invoice of paidInvoices) {
    if (linkedInvoices.has(String(invoice._id))) continue
    const key = String(invoice.projectId?._id || invoice.projectId || '')
    if (!key) continue
    totals.set(key, (totals.get(key) || 0) + (Number(invoice.grandTotal) || 0))
  }

  return totals
}

export function collectionRows(projects, budgets, receivedMap) {
  return projects.map((project) => {
    const id = String(project._id)
    const quoted = budgets.get(id) || 0
    const received = receivedMap.get(id) || 0
    const pending = quoted - received
    return {
      id: project._id,
      name: project.name,
      clientName: project.clientName || '',
      quoted,
      received,
      pending,
    }
  })
}

export function collectionTotals(rows) {
  return rows.reduce(
    (sum, row) => {
      sum.quoted += row.quoted
      sum.received += row.received
      sum.pending += row.pending > 0 ? row.pending : 0
      return sum
    },
    { quoted: 0, received: 0, pending: 0 },
  )
}
