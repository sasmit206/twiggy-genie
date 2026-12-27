import 'dotenv/config'
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { z } from 'zod'
import assert from 'node:assert/strict'
import { dish, restaurant, profile, allergens } from '../src/schema'
export const checksum = 'c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f'
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')
export async function dataset() {
  const path =
    process.env.DATASET_PATH ||
    readdirSync('.').find((n) => /twiggy_genie_v1.*\.zip$/i.test(n)) ||
    (existsSync('twiggy_genie_v1') ? 'twiggy_genie_v1' : 'work/twiggy_genie_v1.zip')
  if (!existsSync(path) && !process.env.DATASET_PATH) {
    const r = await fetch(
      'https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip',
    )
    assert(r.ok)
    const b = Buffer.from(await r.arrayBuffer())
    assert.equal(sha(b), checksum)
    mkdirSync('work', { recursive: true })
    writeFileSync(path, b)
  }
  const zip = statSync(path).isFile() ? readFileSync(path) : null
  if (zip) assert.equal(sha(zip), checksum)
  const files = zip ? unzipSync(zip) : null
  function read(n: string, hash: string) {
    const b = files
      ? files['twiggy_genie_v1/' + n + '.json']
      : readFileSync(join(path, n + '.json'))
    assert.equal(sha(b), hash)
    return JSON.parse(Buffer.from(b).toString())
  }
  const shops = restaurant
    .array()
    .length(120)
    .parse(read('restaurants', '4b5456c2fc5d90e8f641a93bf0ed376503597e3eab25f3b7b5b1142235eaed08'))
  const dishes = dish
    .array()
    .length(3000)
    .parse(read('dishes', 'c83e1dea36bc499cc46e5b01205694a7c3315d16720ab6caea08b3ed15b15c23'))
  const intents = z
    .array(
      z.object({
        id: z.int(),
        profile: z.record(z.string(), z.unknown()),
        text: z.string(),
        expect: z.record(z.string(), z.unknown()),
      }),
    )
    .length(40)
    .parse(read('intents', '9135aee90a94cc974c912253203610d96d07e3c94f9afa4b1b42bd012df0a2bc'))
  intents.forEach((i) => profile.parse(i.profile))
  assert.equal(new Set(intents.map((i) => i.id)).size, 40)
  assert.equal(new Set(intents.map((i) => i.text)).size, 13)
  assert.equal(new Set(shops.map((r) => r.city)).size, 6)
  assert.equal(shops.filter((r) => !r.is_open).length, 9)
  shops.forEach((r, i) => {
    assert.equal(r.id, 'R' + String(i + 1).padStart(3, '0'))
    assert.equal(dishes.filter((d) => d.restaurant_id === r.id).length, 25)
  })
  dishes.forEach((d, i) => assert.equal(d.id, 'D' + String(i + 1).padStart(4, '0')))
  assert.equal(dishes.filter((d) => d.spice_level === 0).length, 430)
  assert.deepEqual(new Set(dishes.flatMap((d) => d.allergens)), new Set(allergens))
  return { shops, dishes, intents }
}
