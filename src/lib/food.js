import { supabase } from './supabase'
import { STEPS } from './food-rules'

async function run(query) {
  const { data, error } = await query
  if (error) {
    if (['42P01', '42703', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) {
      throw new Error('Food tracking needs a database update: run 0011_food_tracking.sql in Supabase, then refresh.')
    }
    throw new Error(error.message || 'Something went wrong. Please try again.')
  }
  return data
}

/** Everyone the signed-in person can see, with the plan in use that day and its marks. */
export async function getFoodSheet(day) {
  const rows = await run(supabase.rpc('food_sheet', { p_day: day }))
  return rows.sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? ''))
}

/** done: true, false, or null to clear. Litres are saved only when step 13 is included. */
export const markFood = (id, day, steps, done, litres) =>
  run(supabase.rpc('mark_food', { target: id, p_day: day, p_steps: steps, p_done: done, p_litres: litres }))

/** One person's days, newest first. */
export const getFoodDays = (id) =>
  run(supabase.from('daily_food').select('day, steps, water_l').eq('profile_id', id).order('day', { ascending: false }).limit(90))

export const saveRoutine = (planId, steps) =>
  run(
    supabase.rpc('save_routine', {
      p_plan: planId,
      p_routine: Object.fromEntries(
        STEPS.map(({ key }) => {
          const s = steps.find((x) => x.key === key)
          return [key, { on: s.on, note: s.note, litres: s.litres, products: s.products.map(({ id }) => ({ id })) }]
        }),
      ),
    }),
  )
