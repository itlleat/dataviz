import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, dateValue, inferMapping, normalizeTable, numberValue } from '../src/data.js'

test('normalizes duplicate and blank headers without dropping values', () => {
  const table = normalizeTable(['Name', 'Name', ''], [['a', 'b', 3], ['', '', '']])
  assert.deepEqual(table.columns, ['Name', 'Name (2)', 'Column 3'])
  assert.deepEqual(table.rows, [{ Name: 'a', 'Name (2)': 'b', 'Column 3': 3 }])
})

test('infers fields and parses numeric and date values conservatively', () => {
  const rows = [{ Date: '2025-01-01', Team: 'North', Sales: '$1,200.50' }]
  assert.deepEqual(inferMapping(['Date', 'Team', 'Sales'], rows), { date: 'Date', metric: 'Sales', category: 'Team' })
  assert.equal(numberValue('$1,200.50'), 1200.5)
  assert.equal(numberValue('12 apples'), null)
  assert.equal(dateValue('123'), null)
})

test('filters by latest date and category and compares the previous equal period', () => {
  const rows = [
    { Date: '2025-01-01', Team: 'A', Sales: 10 },
    { Date: '2025-01-31', Team: 'A', Sales: 20 },
    { Date: '2025-01-31', Team: 'B', Sales: 100 },
  ]
  const result = analyze(rows, { date: 'Date', category: 'Team', metric: 'Sales' }, '30', 'category:A')
  assert.equal(result.total, 20)
  assert.equal(result.change, 100)
  assert.equal(result.count, 1)
  assert.deepEqual(result.groups, [{ name: 'A', value: 20 }])
})

test('shows no comparison when no prior data exists and excludes invalid metrics', () => {
  const result = analyze([{ Date: '2025-01-01', Value: 'nope' }], { date: 'Date', category: '', metric: 'Value' }, '30', 'all')
  assert.equal(result.change, null)
  assert.equal(result.average, null)
  assert.equal(result.validCount, 0)
})

test('does not compare a period without valid values and can filter a category named all', () => {
  const rows = [
    { Date: '2025-01-01', Team: 'all', Value: 10 },
    { Date: '2025-01-31', Team: 'all', Value: 'invalid' },
    { Date: '2025-01-31', Team: 'other', Value: 20 },
  ]
  const result = analyze(rows, { date: 'Date', category: 'Team', metric: 'Value' }, '30', 'category:all')
  assert.equal(result.count, 1)
  assert.equal(result.change, null)
})
