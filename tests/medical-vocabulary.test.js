const assert = require('node:assert/strict')
const test = require('node:test')

const medicalData = require('../.test-build/data/vocabulary/medical-vocabulary-data.js')
const vocabulary = require('../.test-build/services/vocabulary-service.js')

test('medical demonstration vocabulary is filtered and uniquely identified', () => {
  const rows = medicalData.MEDICAL_VOCABULARY_DATA
  assert.ok(rows.length >= 1000)
  assert.equal(rows.length, medicalData.MEDICAL_VOCABULARY_COUNT)
  assert.equal(new Set(rows.map(row => row[0])).size, rows.length)
  assert.equal(new Set(rows.map(row => row[1].toLowerCase())).size, rows.length)
  assert.ok(rows.every(row => row[0].startsWith('medical-')))
  assert.ok(rows.every(row => row[6] === 8))
  assert.ok(rows.every(row => /[\u3400-\u9fff]/.test(row[2])))
  assert.ok(rows.every(row => typeof row[4] === 'string' && row[4].trim().length > 0))
})

test('medical vocabulary can be selected by the shared game service', () => {
  assert.equal(vocabulary.getBookCount('medical'), medicalData.MEDICAL_VOCABULARY_COUNT)
  const ids = vocabulary.getAvailableWordIds('medical', 'all', [], [])
  assert.equal(ids.length, medicalData.MEDICAL_VOCABULARY_COUNT)
  const words = vocabulary.getWords('medical', 20)
  assert.equal(words.length, 20)
  assert.ok(words.every(word => word.bookIds.includes('medical')))
  assert.ok(vocabulary.getWordById(words[0].id))
})
