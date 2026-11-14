import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const sourcePath = process.argv[2]
const outputPath = process.argv[3] || path.resolve('miniprogram/data/vocabulary/medical-vocabulary-data.ts')
const packedOutputPath = outputPath.replace(/\.ts$/, '-packed.ts')

if (!sourcePath) {
  throw new Error('用法：node scripts/import-medical-vocabulary.mjs <external-medical-translator.tsv> [输出文件]')
}

const parseTsv = text => {
  const [headerLine, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const headers = headerLine.split('\t')
  return lines.filter(Boolean).map(line => {
    const values = line.split('\t')
    return Object.fromEntries(headers.map((header, index) => [header, values[index] || '']))
  })
}

const normalizeEnglish = value => {
  const trimmed = value.trim().replace(/\s+/g, ' ')
  return /^[A-Z]{2,}$/.test(trimmed) ? trimmed : trimmed.toLocaleLowerCase('en-US')
}

const compactMeaning = value => {
  const cleaned = value.trim().replace(/\s+/g, '').replace(/\[reference:[^\]]+\]/gi, '')
  const beforeParenthesis = cleaned.split(/[（(]/)[0]
  return beforeParenthesis.length >= 2 ? beforeParenthesis : cleaned
}

const eligible = row => {
  const english = row.source.trim()
  const chinese = row.target.trim()
  const tokenCount = english.split(/\s+/).length
  return /^[A-Za-z][A-Za-z' /-]+$/.test(english)
    && tokenCount <= 4
    && english.length <= 44
    && chinese.length <= 22
    && /[\u3400-\u9fff]/.test(chinese)
    && !/\[reference:/i.test(chinese)
}

const rows = parseTsv(await readFile(sourcePath, 'utf8'))
const seenEnglish = new Set()
const seenPairs = new Set()
const tuples = []

for (const row of rows) {
  if (!eligible(row)) continue
  const english = normalizeEnglish(row.source)
  const matchMeaning = compactMeaning(row.target)
  const normalizedEnglish = english.toLocaleLowerCase('en-US')
  const pairKey = `${normalizedEnglish}\u0000${matchMeaning}`
  if (!matchMeaning || seenEnglish.has(normalizedEnglish) || seenPairs.has(pairKey)) continue
  seenEnglish.add(normalizedEnglish)
  seenPairs.add(pairKey)
  const digest = createHash('sha1').update(pairKey).digest('hex').slice(0, 10)
  tuples.push([`medical-${digest}`, english, matchMeaning, row.target.trim(), '', '', 8, []])
}

const selectedTuples = tuples
  .sort((left, right) => {
    const leftTokens = left[1].split(/\s+/).length
    const rightTokens = right[1].split(/\s+/).length
    return leftTokens - rightTokens
      || left[1].length - right[1].length
      || left[1].localeCompare(right[1], 'en')
  })
  .slice(0, 2000)
  .sort((left, right) => left[1].localeCompare(right[1], 'en'))

const input = new TextEncoder().encode(JSON.stringify(selectedTuples))
const keyAt = index => index + 2 < input.length
  ? (input[index] << 16) | (input[index + 1] << 8) | input[index + 2]
  : -1
const chains = new Map()
const packedBytes = [
  input.length & 255,
  (input.length >>> 8) & 255,
  (input.length >>> 16) & 255,
  (input.length >>> 24) & 255,
]
const remember = index => {
  const key = keyAt(index)
  if (key < 0) return
  const positions = chains.get(key)
  if (positions) positions.push(index)
  else chains.set(key, [index])
}

let cursor = 0
while (cursor < input.length) {
  const flagsIndex = packedBytes.length
  packedBytes.push(0)
  let flags = 0
  for (let bit = 0; bit < 8 && cursor < input.length; bit += 1) {
    const positions = chains.get(keyAt(cursor)) || []
    let bestLength = 0
    let bestOffset = 0
    let inspected = 0
    for (let index = positions.length - 1; index >= 0 && inspected < 96; index -= 1, inspected += 1) {
      const candidate = positions[index]
      const offset = cursor - candidate
      if (offset > 65535) break
      let length = 0
      const limit = Math.min(258, input.length - cursor)
      while (length < limit && input[candidate + length] === input[cursor + length]) length += 1
      if (length > bestLength) {
        bestLength = length
        bestOffset = offset
        if (length === limit) break
      }
    }
    const advance = bestLength >= 4 ? bestLength : 1
    if (bestLength >= 4) {
      flags |= 1 << bit
      packedBytes.push(bestOffset & 255, (bestOffset >>> 8) & 255, bestLength - 3)
    } else packedBytes.push(input[cursor])
    for (let index = 0; index < advance; index += 1) remember(cursor + index)
    cursor += advance
  }
  packedBytes[flagsIndex] = flags
}

const z85Alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?&<>()[]{}@%$#'
let z85 = ''
for (let index = 0; index < packedBytes.length; index += 4) {
  let value = ((packedBytes[index] || 0) * 0x1000000)
    + ((packedBytes[index + 1] || 0) << 16)
    + ((packedBytes[index + 2] || 0) << 8)
    + (packedBytes[index + 3] || 0)
  const encoded = new Array(5)
  for (let digit = 4; digit >= 0; digit -= 1) {
    encoded[digit] = z85Alphabet[value % 85]
    value = Math.floor(value / 85)
  }
  z85 += encoded.join('')
}
const chunks = z85.match(/.{1,8192}/g) || []
const packedSource = [
  '// Generated by scripts/import-medical-vocabulary.mjs; do not edit manually.',
  `export const MEDICAL_VOCABULARY_PACKED_BYTES = ${packedBytes.length}`,
  `export const MEDICAL_VOCABULARY_Z85 = [\n${chunks.map(chunk => JSON.stringify(chunk)).join(',\n')}\n].join('')`,
  '',
].join('\n')

const source = [
  '// Generated by scripts/import-medical-vocabulary.mjs; do not edit manually.',
  '// Source: yimmy23/medical-en-zh-glossary, references/external-medical-translator.tsv (CC0 1.0).',
  '// The upstream extended table is marked unverified; this is an open demonstration vocabulary, not an official METS list.',
  "import { decodeVocabularyPackage, EncodedWord } from './vocabulary-data'",
  "import { MEDICAL_VOCABULARY_PACKED_BYTES, MEDICAL_VOCABULARY_Z85 } from './medical-vocabulary-data-packed'",
  '',
  `export const MEDICAL_VOCABULARY_SOURCE = 'yimmy23/medical-en-zh-glossary'`,
  `export const MEDICAL_VOCABULARY_LICENSE = 'CC0-1.0'`,
  `export const MEDICAL_VOCABULARY_COUNT = ${selectedTuples.length}`,
  'export const MEDICAL_VOCABULARY_DATA: readonly EncodedWord[] = decodeVocabularyPackage(',
  '  MEDICAL_VOCABULARY_Z85,',
  '  MEDICAL_VOCABULARY_PACKED_BYTES,',
  ')',
  '',
].join('\n')

await writeFile(outputPath, source, 'utf8')
await writeFile(packedOutputPath, packedSource, 'utf8')
console.log(`Imported and compressed ${selectedTuples.length} medical terms into ${outputPath}`)
