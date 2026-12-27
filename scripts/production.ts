import { spawnSync } from 'node:child_process'
// Use only a connection supplied by the linked Vercel integration.
const url = process.env.DATABASE_URL_UNPOOLED
if (!url || !new URL(url).hostname.endsWith('.neon.tech'))
  throw Error('Missing linked Neon database')
for (const name of ['migrate', 'seed']) {
  const r = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/' + name + '.ts'], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: 'utf8',
  })
  if (r.status !== 0) {
    console.error(
      name,
      'failed',
      r.stderr?.match(
        /(?:ECONN\w+|ENOTFOUND|ETIMEDOUT|certificate|authentication|permission denied|SSL|does not exist)/i,
      )?.[0] ?? 'database error',
    )
    process.exit(1)
  }
  console.log(name, 'completed', r.stdout)
}
