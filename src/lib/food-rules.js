// The standard food plan ("routine" in the database) attached to every wellness plan.
// Keys are saved with each plan and each day's marks, so never renumber them.
export const WATER = 13
export const STEPS = [
  { key: 1, label: 'Morning warm water' },
  { key: 2, label: 'Before supplements', when: 'Morning' },
  { key: 3, label: 'Afresh / Shake', when: 'Morning' },
  { key: 4, label: 'After supplements', when: 'Morning' },
  { key: 5, label: 'Mid-morning' },
  { key: 6, label: 'Before supplements', when: 'Lunch' },
  { key: 7, label: 'Lunch', when: 'Afternoon', guide: 'Balance: 30% protein, 30% fiber, 40% carbs' },
  { key: 8, label: 'After supplements', when: 'Lunch' },
  { key: 9, label: 'Afresh', when: 'Evening' },
  { key: 10, label: 'Before supplements', when: 'Night' },
  { key: 11, label: 'Shake / Dinner', when: 'Night' },
  { key: 12, label: 'After supplements', when: 'Night' },
  { key: WATER, label: 'Water through the day' },
]

/** "Before supplements (Lunch)": tells the repeated steps apart. */
export const stepName = (step) => (step.when ? `${step.label} (${step.when})` : step.label)

/** The 13 steps with this plan's products and recommendations. No saved routine = the standard one. */
export const routineSteps = (routine) =>
  STEPS.map((s) => {
    const own = routine?.[s.key]
    return { ...s, on: own?.on ?? true, note: own?.note ?? '', products: own?.products ?? [], litres: own?.litres ?? null }
  })

/** Products used in the food plan: id → names of the steps that use it. Switched-off steps don't count. */
export function routineProducts(routine) {
  const used = new Map()
  for (const s of routineSteps(routine)) {
    if (s.on) for (const p of s.products) used.set(p.id, [...(used.get(p.id) ?? []), stepName(s)])
  }
  return used
}

/** Quantities without the products that were taken out of the food plan. Others added by hand stay. */
export function dropRemoved(chosen, before, after) {
  const now = routineProducts(after)
  const removed = new Set([...routineProducts(before).keys()].filter((id) => !now.has(id)))
  return Object.fromEntries(Object.entries(chosen).filter(([id]) => !removed.has(id)))
}

/** Counts for one day. With a routine, also how many of its steps are still unmarked. */
export function foodCounts(marks, steps = []) {
  const values = Object.values(marks ?? {})
  const done = values.filter((v) => v === true).length
  return { done, missed: values.length - done, open: steps.filter((s) => s.on && marks?.[s.key] === undefined).length }
}

/** Water box → { litres, error }. An empty box is fine. */
export function parseLitres(text) {
  const clean = String(text ?? '').trim().replace(',', '.')
  if (!clean) return { litres: null }
  const n = Number(clean)
  if (!(n >= 0 && n <= 15)) return { litres: null, error: 'Enter water from 0 to 15 litres.' }
  return { litres: Math.round(n * 100) / 100 }
}

/** Is this much water enough? Any water counts when the plan has no goal. */
export const waterDone = (litres, goal) => (litres === null ? null : goal ? litres >= goal : litres > 0)
