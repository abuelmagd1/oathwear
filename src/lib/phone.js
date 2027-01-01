// Phone numbers are the only way to follow up an order now, so they are
// cleaned up before being saved: Arabic-Indic digits typed on an Arabic
// keyboard (٠١٠١٢٣٤٥٦٧٨) become normal digits (01012345678), spaces / dashes /
// brackets / dots are dropped, and Egyptian numbers written with the country
// code (+20 / 0020 / 20) are stored in the usual local form (01xxxxxxxxx).
// Numbers from other countries are kept with their international "+" prefix.

export function toAsciiDigits(value) {
  return String(value ?? '')
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
}

export function cleanPhone(raw) {
  const ascii = toAsciiDigits(raw).trim()
  let digits = ascii.replace(/\D/g, '')
  if (!digits) return ''
  const international = ascii.startsWith('+') || digits.startsWith('00')
  digits = digits.replace(/^00/, '')
  if (digits.startsWith('20') && digits.length === 12) return '0' + digits.slice(2)
  return international ? '+' + digits : digits
}

// Returns a human-readable problem, or '' when the number looks usable.
export function phoneProblem(raw) {
  const cleaned = cleanPhone(raw)
  const digits = cleaned.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) return 'Enter a valid phone number, e.g. 01012345678'
  // The common case for this store: an Egyptian mobile. One missing or extra
  // digit here means the order can never be followed up, so say so now.
  if (!cleaned.startsWith('+') && /^01/.test(cleaned) && cleaned.length !== 11) {
    return 'Egyptian mobile numbers have 11 digits, e.g. 01012345678'
  }
  return ''
}
