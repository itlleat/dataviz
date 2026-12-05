export const sampleColumns = ['Date', 'Channel', 'Revenue', 'Orders']

const sampleValues = [
  [48200, 31200, 24100, 15400], [51600, 33500, 25800, 16200],
  [49800, 34800, 27200, 17100], [56300, 36100, 29100, 18300],
  [59200, 38400, 30400, 19500], [61800, 40200, 32600, 20400],
  [65400, 42500, 33700, 21800], [68300, 44700, 35800, 22600],
  [71400, 46300, 37100, 23800], [75900, 48800, 39800, 25100],
  [78200, 51600, 41200, 26700], [83600, 54200, 43800, 28100],
]

export const sampleRows = sampleValues.flatMap((values, month) =>
  values.map((value, index) => ({
    Date: `2025-${String(month + 1).padStart(2, '0')}-01`,
    Channel: ['Direct', 'Organic', 'Paid', 'Referral'][index],
    Revenue: value,
    Orders: Math.round(value / [210, 185, 195, 175][index]),
  })),
)

export function numberValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || !value.trim()) return null
  const cleaned = value.trim().replace(/[$£€,%\s,]/g, '')
  if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(cleaned)) return null
  const result = Number(cleaned)
  return Number.isFinite(result) ? result : null
}

export function dateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
  }
  if (typeof value !== 'string' || !value.trim()) return null
  const text = value.trim()
  // Avoid interpreting arbitrary numbers or category labels as dates.
  if (!/^\d{4}-\d{1,2}-\d{1,2}(?:T.*)?$/.test(text) && !/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) return null
  const time = Date.parse(text)
  if (Number.isNaN(time)) return null
  const date = new Date(time)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export function inferMapping(columns, rows) {
  const date = columns.find((column) => rows.some((row) => dateValue(row[column]) !== null)) || ''
  const metric = columns.find((column) => column !== date && rows.some((row) => numberValue(row[column]) !== null)) || ''
  const category = columns.find((column) => column !== date && column !== metric && rows.some((row) => String(row[column] ?? '').trim())) || ''
  return { date, metric, category }
}

export function normalizeTable(headers, records) {
  if (!headers.length) throw new Error('The file has no columns.')
  const used = new Set()
  const columns = headers.map((header, index) => {
    const base = String(header ?? '').trim() || `Column ${index + 1}`
    let name = base
    let suffix = 2
    while (used.has(name)) name = `${base} (${suffix++})`
    used.add(name)
    return name
  })
  const rows = records
    .filter((record) => record.some((value) => value !== null && value !== undefined && String(value).trim() !== ''))
    .map((record) => Object.fromEntries(columns.map((column, index) => [column, record[index] ?? ''])))
  if (!rows.length) throw new Error('The file has no data rows.')
  return { columns, rows }
}

export function analyze(rows, mapping, period, categoryFilter) {
  const dated = mapping.date ? rows.map((row) => dateValue(row[mapping.date])).filter((date) => date !== null) : []
  const latest = dated.length ? dated.reduce((max, date) => Math.max(max, date), dated[0]) : null
  const start = latest !== null && period !== 'all' ? latest - (Number(period) - 1) * 86400000 : null
  const matchesCategory = (row) => categoryFilter === 'all' || `category:${String(row[mapping.category] ?? '').trim()}` === categoryFilter
  const selected = rows.filter((row) => {
    if (!matchesCategory(row)) return false
    if (start === null) return true
    const date = dateValue(row[mapping.date])
    return date !== null && date >= start && date <= latest
  })
  const values = selected.map((row) => numberValue(row[mapping.metric])).filter((value) => value !== null)
  const total = values.reduce((sum, value) => sum + value, 0)
  const previous = start === null ? [] : rows.filter((row) => {
    const date = dateValue(row[mapping.date])
    return matchesCategory(row) && date !== null && date >= start - Number(period) * 86400000 && date < start
  }).map((row) => numberValue(row[mapping.metric])).filter((value) => value !== null)
  const previousTotal = previous.reduce((sum, value) => sum + value, 0)
  const change = values.length && previous.length && previousTotal !== 0 ? ((total - previousTotal) / Math.abs(previousTotal)) * 100 : null
  const groups = new Map()
  const timeline = new Map()
  selected.forEach((row, index) => {
    const value = numberValue(row[mapping.metric])
    if (value === null) return
    const category = mapping.category ? String(row[mapping.category] ?? '').trim() || 'Uncategorized' : 'All records'
    groups.set(category, (groups.get(category) || 0) + value)
    const time = mapping.date ? dateValue(row[mapping.date]) : null
    if (mapping.date && time === null) return
    const key = time === null ? `Record ${index + 1}` : new Date(time).toISOString().slice(0, 10)
    timeline.set(key, (timeline.get(key) || 0) + value)
  })
  return {
    selected, total, average: values.length ? total / values.length : null, count: selected.length,
    validCount: values.length, change, latest, start,
    groups: [...groups].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    timeline: [...timeline].map(([date, value]) => ({ date, value })).sort((a, b) => mapping.date ? a.date.localeCompare(b.date) : 0),
  }
}

export function formatNumber(value, compact = false) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-US', { notation: compact ? 'compact' : 'standard', maximumFractionDigits: compact ? 1 : 2 }).format(value)
}

export function formatDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const time = typeof value === 'number' ? value : dateValue(value)
  return time === null ? '—' : new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(time))
}
