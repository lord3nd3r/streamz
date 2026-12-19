const fs = require('fs')
const path = require('path')

const MIN_AUDIO_BYTES = 2048

function isPartialName(name) {
  return name.endsWith('.part') || name.endsWith('.tmp') || name.endsWith('.partial')
}

function partialPathFor(finalPath) {
  return `${finalPath}.part`
}

function looksLikeMp3(buffer) {
  if (!buffer || buffer.length < 3) return false
  if (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33) return true
  return buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0
}

function validateAudioFile(filePath) {
  const stats = fs.statSync(filePath)
  if (stats.size < MIN_AUDIO_BYTES) {
    return { ok: false, error: `recording too small (${stats.size} bytes)`, size: stats.size }
  }
  const fd = fs.openSync(filePath, 'r')
  try {
    const buf = Buffer.alloc(16)
    const read = fs.readSync(fd, buf, 0, 16, 0)
    if (!looksLikeMp3(buf.subarray(0, read))) {
      return { ok: false, error: 'recording is not valid MP3 audio', size: stats.size }
    }
    return { ok: true, size: stats.size }
  } finally {
    fs.closeSync(fd)
  }
}

function finalizeRecording(partialPath, finalPath) {
  const validation = validateAudioFile(partialPath)
  if (!validation.ok) {
    try { fs.unlinkSync(partialPath) } catch { /* already gone */ }
    return validation
  }
  fs.renameSync(partialPath, finalPath)
  return validation
}

function listCompletedRecordings(dir) {
  const names = fs.readdirSync(dir)
  return names.filter((name) => name.endsWith('.mp3') && !isPartialName(name) && path.basename(name) === name)
}

module.exports = {
  MIN_AUDIO_BYTES,
  isPartialName,
  partialPathFor,
  looksLikeMp3,
  validateAudioFile,
  finalizeRecording,
  listCompletedRecordings,
}
