import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const major = Number(process.versions.node.split('.')[0])

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: root, env: process.env })
  if (result.status !== 0) process.exit(result.status || 1)
}

const mjsTests = readdirSync(path.join(root, 'tests'))
  .filter((name) => name.endsWith('.test.mjs'))
  .map((name) => path.join('tests', name))

run(process.execPath, ['--test', ...mjsTests])

if (major >= 22) {
  run(process.execPath, ['--experimental-strip-types', '--test', 'lib/slug.test.ts', 'lib/audio-playback.test.ts'])
} else {
  const outDir = path.join(root, '.test-dist')
  mkdirSync(outDir, { recursive: true })
  for (const file of ['lib/slug.ts', 'lib/recordings.ts', 'lib/rate-limit.ts', 'lib/slug.test.ts', 'lib/audio-playback.ts', 'lib/audio-playback.test.ts']) {
    const source = readFileSync(path.join(root, file), 'utf8')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      },
      fileName: file,
    })
    const dest = path.join(outDir, file.replace(/\.ts$/, '.js'))
    mkdirSync(path.dirname(dest), { recursive: true })
    writeFileSync(dest, outputText.replace(/from '\.\/([^']+)\.ts'/g, "from './$1.js'"))
  }
  run(process.execPath, ['--test', path.join('.test-dist', 'lib', 'slug.test.js'), path.join('.test-dist', 'lib', 'audio-playback.test.js')])
}
