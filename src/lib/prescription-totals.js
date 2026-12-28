/** The price columns of the product master. `value` is what a prescription stores. */
export const PRICE_LEVELS = [
  { value: 'mrp', field: 'mrp', label: 'MRP' },
  { value: 'retail', field: 'retail_price', label: 'Retail' },
  { value: '15', field: 'price_15', label: '15%' },
  { value: '25', field: 'price_25', label: '25%' },
  { value: '35', field: 'price_35', label: '35%' },
  { value: '42', field: 'price_42', label: '42%' },
  { value: '50', field: 'price_50', label: '50%' },
]
export const levelLabel = (value) => PRICE_LEVELS.find((l) => l.value === value)?.label ?? value

// Adds up in paise/hundredths, so 7.8 + 7.8 + 7.8 is exactly 23.4.
const sum = (lines, field) => lines.reduce((total, l) => total + Math.round(Number(l[field]) * 100) * l.qty, 0) / 100

/** Totals of a saved prescription. */
export const savedTotals = (items) => ({ vp: sum(items, 'vp'), mrp: sum(items, 'mrp'), amount: sum(items, 'unit_price') })

/** Totals at every price level while choosing: `lines` are products with a qty. */
export const levelTotals = (lines) => ({
  vp: sum(lines, 'vp'),
  ...Object.fromEntries(PRICE_LEVELS.map((l) => [l.value, sum(lines, l.field)])),
})
