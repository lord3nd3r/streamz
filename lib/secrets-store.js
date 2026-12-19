const fs = require('fs')
const path = require('path')

const LOCK_STALE_MS = 15_000

function secretsPath() {
  return process.env.STATION_SECRETS_PATH || '/config/station-secrets.json'
}

function isEnoent(err) {
  return Boolean(err && typeof err === 'object' && err.code === 'ENOENT')
}

function sleepMs(ms) {
  const lock = new Int32Array(new SharedArrayBuffer(4))
  Atomics.wait(lock, 0, 0, ms)
}

function parseStore(raw) {
  const parsed = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('Station secrets store is corrupt')
    err.code = 'ESTORECORRUPT'
    throw err
  }
  return parsed
}

function readStoreFromDisk() {
  const file = secretsPath()
  try {
    return parseStore(fs.readFileSync(/* turbopackIgnore: true */ file, 'utf8'))
  } catch (err) {
    if (isEnoent(err)) return {}
    throw err
  }
}

function lockIsStale(lockPath) {
  try {
    const stat = fs.statSync(lockPath)
    if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) return true
    const pidRaw = fs.readFileSync(/* turbopackIgnore: true */ lockPath, 'utf8').trim()
    const pid = Number(pidRaw)
    if (!pidRaw || !Number.isInteger(pid) || pid <= 0) return Date.now() - stat.mtimeMs > 1000
    try {
      process.kill(pid, 0)
      return false
    } catch (err) {
      return isEnoent(err) || err.code === 'ESRCH'
    }
  } catch (err) {
    return isEnoent(err)
  }
}

function acquireLock(lockPath) {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx')
      fs.writeFileSync(fd, String(process.pid))
      return fd
    } catch (err) {
      if (!err || err.code !== 'EEXIST') throw err
      if (lockIsStale(lockPath)) {
        try { fs.unlinkSync(lockPath) } catch { /* raced with another waiter */ }
        continue
      }
      sleepMs(20)
    }
  }
  throw new Error('Could not lock station secrets store')
}

function backupStore(file) {
  try {
    fs.copyFileSync(file, `${file}.bak`)
    try { fs.chmodSync(`${file}.bak`, 0o600) } catch { /* best effort */ }
  } catch (err) {
    if (!isEnoent(err)) throw err
  }
}

function withStore(mutate) {
  const file = secretsPath()
  const dir = path.dirname(file)
  fs.mkdirSync(dir, { recursive: true })
  const lockPath = `${file}.lock`
  const fd = acquireLock(lockPath)

  try {
    const store = readStoreFromDisk()
    const result = mutate(store)
    backupStore(file)
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 })
    fs.renameSync(tmp, file)
    try { fs.chmodSync(file, 0o600) } catch { /* best effort */ }
    return result
  } catch (err) {
    throw err
  } finally {
    try { fs.closeSync(fd) } catch { /* already closed */ }
    try { fs.unlinkSync(lockPath) } catch { /* lock already cleared */ }
  }
}

module.exports = {
  secretsPath,
  readStoreFromDisk,
  withStore,
  isEnoent,
  LOCK_STALE_MS,
}
