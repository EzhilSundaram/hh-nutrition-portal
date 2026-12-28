import { supabase } from './supabase'
import { PRICE_LEVELS } from './prescription-totals'

export { levelLabel, levelTotals, PRICE_LEVELS, savedTotals } from './prescription-totals'

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 })
export const formatRupees = (n) => rupees.format(n)

function explain(error) {
  if (['42P01', '42703', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) {
    return 'Products and wellness plans need a database update: run file 0009 in Supabase, then refresh.'
  }
  if (`${error.message} ${error.details}`.includes('products_name_unique')) return 'There is already a product with this name.'
  // The database still uses its older word for a wellness plan.
  return error.message?.replace(/prescription/gi, 'wellness plan') || 'Something went wrong. Please try again.'
}
async function run(query) {
  const { data, error } = await query
  if (error) throw new Error(explain(error))
  return data
}
async function one(query) {
  if (!(await run(query))?.length) throw new Error('Nothing was changed: it may have been removed, or it is not yours to edit.')
}

export const listProducts = () => run(supabase.from('products').select('*').order('sort_order').order('name'))

const NUMBERS = ['vp', ...PRICE_LEVELS.map((l) => l.field)]

export async function saveProduct(id, values) {
  const row = {
    code: values.code.trim() || null,
    category: values.category.trim(),
    name: values.name.trim(),
    active: values.active,
  }
  if (!row.name) throw new Error('Product name is required.')
  if (!row.category) throw new Error('Category is required.')
  for (const field of NUMBERS) {
    const text = String(values[field]).trim()
    if (!text || !(Number(text) >= 0)) throw new Error('Fill in VP and every price with a number.')
    row[field] = Number(text)
  }
  await one(
    id
      ? supabase.from('products').update(row).eq('id', id).select('id')
      : supabase.from('products').insert(row).select('id'),
  )
}

/** A person's prescriptions, newest first, and whether the signed-in person may write them. */
export async function getPrescriptions(profileId) {
  const [list, canPrescribe] = await Promise.all([
    run(
      supabase
        .from('prescriptions')
        .select('*, items:prescription_items(*)')
        .eq('profile_id', profileId)
        .order('prescribed_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ),
    run(supabase.rpc('can_prescribe', { target: profileId })),
  ])
  for (const p of list) p.items.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
  return { list, canPrescribe: canPrescribe === true }
}

/** Saved products → the editor's shape: product id → { qty, directions }. */
export const chosenFrom = (items = []) =>
  Object.fromEntries(items.map((i) => [i.product_id, { qty: i.qty, directions: i.directions ?? '' }]))

/** Prices are looked up by the database, so only products, quantities and directions are sent. */
export const savePrescription = (profileId, id, v, items) =>
  run(
    supabase.rpc('save_prescription', {
      p_id: id ?? null,
      target: profileId,
      p_name: v.name,
      p_date: v.prescribed_on,
      p_price_level: v.price_level,
      p_notes: v.notes,
      p_items: items.map(({ product_id, qty, directions }) => ({ product_id, qty, directions })),
    }),
  )

export const deletePrescription = (id) => one(supabase.from('prescriptions').delete().eq('id', id).select('id'))
