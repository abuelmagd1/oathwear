// Per-product size charts, keyed by exact product name. SizeGuideModal
// falls back to its own generic Chest/Waist/Hip table for any product not
// listed here, so every product without its own chart still shows exactly
// what it always has — only the products below get their own measurements.
export const SIZE_CHARTS = {
  'Modern Mandarin Slim Scrub Set': {
    title: "Man's Scrub Set Size Chart",
    columns: ['Measurement', 'L', 'XL', '2XL'],
    rows: [
      ['Top Length', 73, 75, 77],
      ['Shoulder Width', 47, 48, 50],
      ['Chest Width', 57, 60, 62],
      ['Waist Width', 51, 55, 59],
      ['Pants Length', 108, 110, 112],
      ['Hip Width', 53, 56, 60]
    ]
  },
  'Modest Loose Longline Scrub Set': {
    title: "Woman's Scrub Set Size Chart",
    columns: ['Measurement', 'L', 'XL', '2XL'],
    rows: [
      ['Top Length', 90, 92, 94],
      ['Shoulder Width', 45, 47, 48],
      ['Chest Width', 53, 55, 57],
      ['Waist Width', 46, 50, 55],
      ['Pants Length', 110, 111, 112],
      ['Hip Width', 55, 59, 64]
    ]
  },
  'Classic V-Neck Medical Scrub': {
    title: "Woman's Scrub Set Size Chart",
    columns: ['Measurement', 'L', 'XL', '2XL'],
    rows: [
      ['Top Length', 75, 77, 79],
      ['Shoulder Width', 45, 47, 48],
      ['Chest Width', 53, 55, 57],
      ['Waist Width', 46, 50, 55],
      ['Pants Length', 111, 112, 113],
      ['Hip Width', 55, 60, 65]
    ]
  }
}

// Looks a product up by its exact name. Trims + case-insensitive compares
// so a trailing space or a stray capital typed into the admin's product
// name field doesn't silently fall back to the generic chart.
export function getSizeChart(productName) {
  if (!productName) return null
  const needle = productName.trim().toLowerCase()
  const key = Object.keys(SIZE_CHARTS).find(name => name.toLowerCase() === needle)
  return key ? SIZE_CHARTS[key] : null
}

