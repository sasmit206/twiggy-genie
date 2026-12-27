import EmbeddedPostgres from 'embedded-postgres'
import { existsSync, mkdirSync } from 'node:fs'
mkdirSync('work', { recursive: true })
const db = new EmbeddedPostgres({
  databaseDir: 'work/postgres',
  port: 55432,
  password: 'twiggy',
  authMethod: 'scram-sha-256',
  postgresFlags: ['-h', '127.0.0.1', '-k', '/tmp'],
})
if (!existsSync('work/postgres/PG_VERSION')) await db.initialise()
await db.start()
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, async () => {
    await db.stop()
    process.exit()
  })
