import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createReadStream } from 'node:fs'

import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseByteRange } = require('../lib/http-range.js')

describe('recording range responses', () => {
  it('can slice a file the same way the recordings route does', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'streamz-range-'))
    const file = path.join(dir, 'mix.mp3')
    const payload = Buffer.alloc(5000, 7)
    payload[0] = 0xff
    payload[1] = 0xfb
    fs.writeFileSync(file, payload)

    const range = parseByteRange('bytes=10-19', payload.length)
    assert.deepEqual(range, { start: 10, end: 19 })

    const chunks = []
    await new Promise((resolve, reject) => {
      createReadStream(file, { start: range.start, end: range.end })
        .on('data', (chunk) => chunks.push(chunk))
        .on('end', resolve)
        .on('error', reject)
    })
    const body = Buffer.concat(chunks)
    assert.equal(body.length, 10)
    assert.deepEqual(body, payload.subarray(10, 20))
    fs.rmSync(dir, { recursive: true, force: true })
  })
})
