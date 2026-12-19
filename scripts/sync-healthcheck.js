const { readHealth, healthIsOk, HEALTH_STALE_MS } = require('./sync-core')

const healthPath = process.env.SYNC_HEALTH_PATH || '/tmp/sync-health.json'
const staleMs = Number(process.env.SYNC_HEALTH_STALE_MS || HEALTH_STALE_MS)

try {
  const health = readHealth(healthPath)
  if (!healthIsOk(health, Date.now(), staleMs)) {
    console.error('sync health is stale or failed', health)
    process.exit(1)
  }
  process.exit(0)
} catch (err) {
  console.error(`sync healthcheck failed: ${err.message}`)
  process.exit(1)
}
