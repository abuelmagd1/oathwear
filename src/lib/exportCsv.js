// Builds a CSV file from column definitions + row objects and triggers a
// browser download. A UTF-8 BOM is prepended so Excel opens it with
// correct character encoding instead of mangling anything non-ASCII.
export function exportToCSV(filename, columns, rows) {
  const escapeCell = value => {
    let str = value === null || value === undefined ? '' : String(value)
    // CSV injection guard: a cell starting with =, +, -, or @ can be read
    // as a formula by Excel/Sheets when the file is opened. Order emails
    // and phone numbers here come straight from the checkout form (i.e.
    // from the customer, not the admin), so a crafted value could
    // otherwise execute when this export is opened later. Prefixing a
    // leading apostrophe forces spreadsheet apps to treat it as plain
    // text without changing what's visibly exported.
    if (/^[=+\-@]/.test(str)) str = `'${str}`
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
  }

  const header = columns.map(c => escapeCell(c.label)).join(',')
  const body = rows.map(row => columns.map(c => escapeCell(row[c.key])).join(',')).join('\n')
  const csv = '\uFEFF' + [header, body].filter(Boolean).join('\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
