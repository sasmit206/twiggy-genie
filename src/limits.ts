import type { Limits } from './schema.js'
const diets = ['jain', 'veg', 'eggetarian', 'nonveg'] as const
export function tighter(a: Limits, b: Limits): Limits {
  const result: Limits = {
    exclude_allergens: [
      ...new Set([...(a.exclude_allergens ?? []), ...(b.exclude_allergens ?? [])]),
    ],
  }
  const d = [a.diet, b.diet, a.veg_only || b.veg_only ? 'veg' : undefined]
  result.diet = diets.find((x) => d.includes(x)) ?? 'nonveg'
  for (const key of [
    'max_price',
    'max_total',
    'max_eta_minutes',
    'max_spice',
    'min_spice',
  ] as const) {
    const v = [a[key], b[key]].filter((x) => x !== undefined)
    if (v.length) result[key] = key === 'min_spice' ? Math.max(...v) : Math.min(...v)
  }
  return result
}
