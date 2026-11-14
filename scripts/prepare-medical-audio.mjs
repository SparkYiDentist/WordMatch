import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import process from 'node:process'

const projectRoot = process.cwd()
const require = createRequire(import.meta.url)
const compiledPath = path.join(projectRoot, '.test-build', 'data', 'vocabulary', 'medical-vocabulary-data.js')
const manifestPath = path.join(projectRoot, 'remote-assets', 'word-audio', 'manifest.json')
const outputPath = path.join(projectRoot, 'source-assets', 'medical-audio-missing.txt')

const { MEDICAL_VOCABULARY_DATA } = require(compiledPath)
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const available = new Set(Object.keys(manifest.files || {}).map(word => word.trim().toLocaleLowerCase('en-US')))
const medicalWords = [...new Set(MEDICAL_VOCABULARY_DATA
  .map(tuple => String(tuple[1]).trim().toLocaleLowerCase('en-US'))
  .filter(Boolean))].sort()
const missing = medicalWords.filter(word => !available.has(word))

await mkdir(path.dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${missing.join('\n')}\n`, 'utf8')

console.log(JSON.stringify({
  medicalWords: medicalWords.length,
  alreadyAvailable: medicalWords.length - missing.length,
  missingWords: missing.length,
  outputPath,
}, null, 2))
