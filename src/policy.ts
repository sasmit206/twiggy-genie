import { allergens, cities, normalize, type Limits } from './schema.js'
export function interpret(text: string) {
  const s = text
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, '')
    .replaceAll('’', "'")
  const yes = /^(yes|yes please|confirm|place it|go ahead|haan|han|haan ji|ji haan)$/.test(s)
  const no =
    /\b(no thanks|decline|stop|don'?t (?:order|place|add)|do not (?:order|place|add)|mat karo|cancel karo|never mind|cancel it)\b/.test(
      s,
    ) || /^(?:no|nahi|cancel|nah|nope)(?:$|[,!])/.test(s)
  const limits: Limits = {}
  if (/\bjain\b/.test(s)) limits.diet = 'jain'
  else if (/\b(veg|vegetarian|veggie|shakahari)\b/.test(s.replace(/non[ -]?veg(etarian)?/g, '')))
    limits.diet = 'veg'
  else if (/eggetarian/.test(s)) limits.diet = 'eggetarian'
  if (/\b(spicy|teekha|tikha)\b/.test(s) && !/less|not |mild/.test(s)) limits.min_spice = 4
  const price = s.match(
    /(under|below|less than|at most|within|up to|budget(?: of)?|max(?:imum)?)\s*(?:₹|rs\.?|inr)?\s*(\d+)\b(?!\s*(?:min|minute))/,
  )
  const andar = s.match(/(\d+)\s*(?:rupees?\s*)?ke andar/)
  if (price)
    limits.max_total = +price[2] - Number(['under', 'below', 'less than'].includes(price[1]))
  else if (andar) limits.max_total = +andar[1]
  const eta = s.match(/(\d+)\s*(?:mins?|minutes?)\b/)
  if (eta) limits.max_eta_minutes = +eta[1]
  const excluded = new Set<(typeof allergens)[number]>()
  let unclear = false
  // Resolve lists such as "avoid dairy, soy, peanuts" as a single restriction.
  const segments = s.replace(
    /,\s*(?=(?:and )?(?:tree[ _-]?nuts?|peanuts?|groundnuts?|eggs?|milk|dairy|gluten|soya?|shellfish)\b)/g,
    ' ',
  )
  if (/\b(?:allerg\w* to|avoid|without|no)\b[^,.]*,\s*(?:and )?[a-z]+\s*$/.test(segments) && !no)
    unclear = true
  const pattern = /tree[ _-]?nuts?|peanuts?|groundnuts?|eggs?|milk|dairy|gluten|soya?|shellfish/g
  const restriction = /\b(no |without |avoid |exclude |allerg|free\b|nahi\b|mat daal|intoleran)/i
  for (const segment of segments.split(/[,.;]/)) {
    if (!restriction.test(segment)) continue
    const names = segment.match(pattern) ?? []
    for (const a of names) excluded.add(normalize(a) as (typeof allergens)[number])
    const rest = segment.replace(pattern, ' ingredient ')
    if (
      (!names.length && !no) ||
      /\bnuts?\b|\b(?:sesame|fish|garlic|onions?|wheat|mustard|almonds?|cashews?)\b/.test(rest) ||
      /\b(?:and|or)\s+(?!ingredient\b|i\b|under\b|veg\b|vegetarian\b|spicy\b)\w+/.test(
        rest.replace(/\s+/g, ' '),
      )
    )
      unclear = true
  }
  if (excluded.size) limits.exclude_allergens = [...excluded]
  const set = s.match(/(?:make (?:it|that)|change (?:it )?to|set (?:it )?to)\s*(\d+|two|one|three)/)
  const number = (v: string) =>
    (({ one: 1, two: 2, three: 3 }) as Record<string, number>)[v] ?? Number(v)
  const quantity = /\bdo kar do\b/.test(s) ? 2 : set ? number(set[1]) : undefined
  const amount = s.match(
    /(?:\bfor |\border |\badd |^)(two|three|\d+)\b(?!\s*(?:min|minute|ke andar))/,
  )
  const count = amount ? number(amount[1]) : 1
  const browse =
    /\b(what|show|list|suggest|options|browse|find|recommend|menu|can i get|looking for)\b/.test(
      s,
    ) && !/^order\b/.test(s)
  const remove = /\b(remove|hata do|delete)\b/.test(s)
  const swap = /\b(swap|replace|milder|less spicy)\b/.test(s)
  const delegated =
    count > 1 ||
    /\b(order|add|get me|bring|send me|i want|please|bhai|chahiye|mangwa|kar do|lao)\b/.test(s)
  const restaurant = s.match(/\bfrom (.+?)(?:,|$| under | within )/)?.[1]
  const city = cities.find(
    (c) => s.includes(c.toLowerCase()) || (c === 'Bengaluru' && s.includes('bangalore')),
  )
  const cuisine = s
    .match(
      /\b(chinese|north indian|south indian|seafood|street food|desserts?|healthy|light)\b/,
    )?.[1]
    ?.replace(/^desserts?$/, 'Desserts')
    .replace(/^light$/, 'Healthy')
  const named = s
    .match(
      /\b(?:[a-z]+ ){0,2}(?:biryanis?|curry|fried rice|dosa|paneer|idli|sambar|noodles|salad|brownie|rolls?)\b/,
    )?.[0]
    .replace(/^(?:(?:an?|the|order|me|get|want|add|veg|spicy|two|please|some) )+/, '')
    .replace(/s$/, '')
  return {
    s,
    yes,
    no,
    limits,
    unclear,
    quantity,
    count,
    browse,
    remove,
    swap,
    delegated,
    restaurant,
    city,
    named,
    cuisine,
  }
}
