import React, { useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import {
  Activity, ArrowDown, ArrowRight, ArrowUpRight, BarChart3,
  Check, ChevronDown, CircleHelp, Database, Download, FileSpreadsheet, Filter,
  LayoutDashboard, MoreHorizontal, Palette, Plus, Printer, RefreshCw, Sparkles,
  Table2, Trash2, Upload, X,
} from 'lucide-react'
import {
  CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { analyze, formatDate, formatNumber, inferMapping, normalizeTable, sampleColumns, sampleRows } from './data'

const palettes = {
  default: ['#6c63e8', '#aba5f5', '#55b6a5', '#e9b46b', '#8ca4da'],
  accessible: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#d55e00'],
}

function excelCell(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value !== 'object') return value
  if ('result' in value) return excelCell(value.result)
  if ('text' in value) return value.text
  if ('richText' in value) return value.richText.map((part) => part.text).join('')
  return ''
}

async function readFile(file) {
  const extension = file.name.split('.').pop().toLowerCase()
  if (extension === 'csv') {
    const text = await file.text()
    const parsed = Papa.parse(text, { skipEmptyLines: 'greedy' })
    if (parsed.errors.length) throw new Error(`Could not read CSV: ${parsed.errors[0].message}`)
    if (!parsed.data.length) throw new Error('The file is empty.')
    return normalizeTable(parsed.data[0], parsed.data.slice(1))
  }
  if (extension === 'xlsx') {
    const ExcelJS = await import('exceljs')
    const Workbook = ExcelJS.Workbook || ExcelJS.default?.Workbook
    if (!Workbook) throw new Error('The spreadsheet reader could not be loaded.')
    const workbook = new Workbook()
    await workbook.xlsx.load(await file.arrayBuffer())
    const sheet = workbook.worksheets[0]
    if (!sheet || !sheet.rowCount) throw new Error('The workbook has no data in its first sheet.')
    const width = sheet.columnCount
    const records = []
    sheet.eachRow({ includeEmpty: true }, (row) => {
      records.push(Array.from({ length: width }, (_, index) => excelCell(row.getCell(index + 1).value)))
    })
    return normalizeTable(records[0], records.slice(1))
  }
  throw new Error('Please choose a CSV or XLSX file. Export Google Sheets as CSV or XLSX first.')
}

function downloadCsv(columns, rows) {
  const csv = Papa.unparse({ fields: columns, data: rows.map((row) => columns.map((column) => row[column] ?? '')) })
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'northstar-filtered-data.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function MetricCard({ label, value, note, icon: Icon, accent, change }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span>{label}</span><span className={`metric-icon ${accent}`}><Icon size={17} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-note">
        {change !== null && change !== undefined && <span className={`change ${change < 0 ? 'negative' : ''}`}>{change < 0 ? <ArrowDown size={12} /> : <ArrowUpRight size={12} />}{Math.abs(change).toFixed(1)}%</span>}
        <span>{note}</span>
      </div>
    </article>
  )
}

function App() {
  const [columns, setColumns] = useState(sampleColumns)
  const [rows, setRows] = useState(sampleRows)
  const [mapping, setMapping] = useState({ date: 'Date', category: 'Channel', metric: 'Revenue' })
  const [source, setSource] = useState('Sample data')
  const [period, setPeriod] = useState('all')
  const [category, setCategory] = useState('all')
  const [palette, setPalette] = useState('default')
  const [editorOpen, setEditorOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [newDatasetOpen, setNewDatasetOpen] = useState(false)
  const [newHeaders, setNewHeaders] = useState('Date, Category, Value')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const fileRef = useRef(null)
  const colors = palettes[palette]
  const result = useMemo(() => analyze(rows, mapping, period, category), [rows, mapping, period, category])
  const categories = useMemo(() => mapping.category ? [...new Set(rows.map((row) => String(row[mapping.category] ?? '').trim()).filter(Boolean))].sort() : [], [rows, mapping.category])
  const dateRange = result.latest === null ? 'No dates detected' : period === 'all'
    ? `Through ${formatDate(result.latest)}`
    : `${formatDate(result.start)} – ${formatDate(result.latest)}`
  const rangeLabel = period === 'all' ? 'All time' : `Last ${period} days`
  const topGroup = result.groups[0]
  const maxGroup = Math.max(...result.groups.map((group) => Math.abs(group.value)), 0)

  function applyTable(table, name) {
    setColumns(table.columns)
    setRows(table.rows)
    setMapping(inferMapping(table.columns, table.rows))
    setSource(name)
    setPeriod('all')
    setCategory('all')
    setError('')
  }

  async function handleUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const table = await readFile(file)
      applyTable(table, file.name)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The file could not be read.')
    } finally {
      setLoading(false)
    }
  }

  function updateMapping(field, value) {
    setMapping((current) => ({ ...current, [field]: value }))
    if (field === 'category') setCategory('all')
    if (field === 'date') setPeriod('all')
  }

  function updateCell(index, column, value) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [column]: value } : row))
  }

  function resetSample() {
    applyTable({ columns: sampleColumns, rows: sampleRows }, 'Sample data')
    setMapping({ date: 'Date', category: 'Channel', metric: 'Revenue' })
  }

  function createDataset(event) {
    event.preventDefault()
    const parsed = Papa.parse(newHeaders)
    if (parsed.errors.length || parsed.data.length !== 1 || !parsed.data[0].some((header) => header.trim())) {
      setError('Enter at least one column name, separated by commas.')
      return
    }
    const table = normalizeTable(parsed.data[0], [parsed.data[0]])
    applyTable({ columns: table.columns, rows: [] }, 'Manual data')
    setEditorOpen(true)
    setNewDatasetOpen(false)
  }

  return (
    <div className="app-shell" style={{ '--chart-primary': colors[0] }}>
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Northstar home"><span className="brand-mark"><Sparkles size={19} /></span><span>northstar<span className="brand-dot">.</span></span></a>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <a className="nav-item active" href="#overview"><LayoutDashboard size={17} /> Overview <span className="nav-indicator" /></a>
          <a className="nav-item" href="#data"><Database size={17} /> Data explorer</a>
          <button className="nav-item" onClick={() => { setSettingsOpen(true); document.getElementById('overview')?.scrollIntoView() }}><Palette size={17} /> Appearance</button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-callout">
            <div className="callout-icon"><Sparkles size={16} /></div>
            <strong>Good data, better decisions.</strong>
            <p>Bring your numbers together and see the bigger picture.</p>
            <button onClick={() => fileRef.current?.click()}>Import your data <ArrowRight size={14} /></button>
          </div>
          <div className="profile"><span className="avatar">N</span><span><strong>My workspace</strong><small>Personal workspace</small></span><MoreHorizontal size={17} /></div>
        </div>
      </aside>

      <main className="main" id="overview">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>Overview</strong></div>
          <div className="top-actions">
            <span className="live-indicator"><span /> Your workspace</span>
            <button className="icon-button help-button" aria-label="About this dashboard" title="Import CSV or XLSX files, map your fields, then explore and export your data." onClick={() => setSettingsOpen((open) => !open)}><CircleHelp size={18} /></button>
            <span className="top-avatar">N</span>
          </div>
        </header>

        <div className="content">
          <div className="welcome-row">
            <div><div className="eyebrow"><span /> YOUR BUSINESS AT A GLANCE</div><h1>Overview<span>.</span></h1><p className="subtitle">A clearer view of the numbers that matter.</p></div>
            <div className="header-buttons">
              <button className="button secondary" onClick={() => window.print()}><Printer size={16} /> Print / PDF</button>
              <button className="button primary" onClick={() => fileRef.current?.click()} disabled={loading}><Upload size={16} /> {loading ? 'Importing...' : 'Import data'}</button>
              <input ref={fileRef} type="file" accept=".csv,.xlsx" onChange={handleUpload} hidden />
            </div>
          </div>

          {error && <div className="alert" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button></div>}
          {settingsOpen && <section className="settings-panel" aria-label="Dashboard settings">
            <div><strong>Make it yours</strong><p>Choose your chart colors and map the fields in your data. Google Sheets can be imported after exporting as CSV or XLSX.</p></div>
            <label>Chart palette <select value={palette} onChange={(event) => setPalette(event.target.value)}><option value="default">Northstar</option><option value="accessible">Colorblind-friendly</option></select></label>
            <button className="icon-button" aria-label="Close settings" onClick={() => setSettingsOpen(false)}><X size={16} /></button>
          </section>}

          <section className="filter-bar" aria-label="Dashboard filters">
            <div className="filter-source"><span className="source-icon"><FileSpreadsheet size={16} /></span><span><small>DATA SOURCE</small><strong title={source}>{source}</strong></span><span className="source-status"><Check size={11} /> Ready</span></div>
            <div className="filter-controls">
              <label className="select-wrap"><span className="sr-only">Time period</span><Filter size={14} /><select value={period} disabled={!mapping.date || result.latest === null} onChange={(event) => setPeriod(event.target.value)}><option value="all">All time</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 365 days</option></select><ChevronDown size={14} /></label>
              <label className="select-wrap"><span className="sr-only">Category filter</span><select value={category} disabled={!mapping.category} onChange={(event) => setCategory(event.target.value)}><option value="all">All categories</option>{categories.map((item) => <option key={item} value={`category:${item}`}>{item}</option>)}</select><ChevronDown size={14} /></label>
              <button className="filter-config" onClick={() => setSettingsOpen((open) => !open)}><Palette size={15} /> Customize</button>
            </div>
          </section>

          <div className="section-heading"><div><h2>Performance snapshot</h2><p>Your key metrics, all in one place.</p></div><div className="date-caption"><span className="date-dot" /> {dateRange}</div></div>
          <section className="metrics-grid" aria-label="Key metrics">
            <MetricCard label={`Total ${mapping.metric || 'value'}`} value={formatNumber(result.validCount ? result.total : null, true)} icon={BarChart3} accent="purple" change={result.change} note={result.change === null ? rangeLabel : 'vs. previous period'} />
            <MetricCard label="Average per record" value={formatNumber(result.average, true)} icon={Activity} accent="blue" note={`${formatNumber(result.validCount)} numeric records`} />
            <MetricCard label="Records in view" value={formatNumber(result.count)} icon={Table2} accent="mint" note={rangeLabel} />
            <MetricCard label="Top category" value={topGroup?.name || '—'} icon={Sparkles} accent="peach" note={topGroup ? `${formatNumber(topGroup.value, true)} ${mapping.metric || 'total'}` : 'No data to compare'} />
          </section>

          <div className="analytics-grid">
            <section className="panel trend-panel">
              <div className="panel-heading"><div><div className="panel-kicker">THE BIG PICTURE</div><h2>{mapping.metric || 'Value'} {mapping.date ? 'over time' : 'by record'}</h2><p>See how your performance is moving.</p></div><span className="panel-period">{rangeLabel}</span></div>
              <div className="chart-summary"><strong>{formatNumber(result.validCount ? result.total : null)}</strong><span>Total {mapping.metric || 'value'} <span className="summary-separator">·</span> {dateRange}</span></div>
              <div className="chart-area">
                {result.timeline.length ? <ResponsiveContainer width="100%" height="100%"><LineChart data={result.timeline} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#edf0f5" strokeDasharray="3 4" />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: '#9aa1b1', fontSize: 11 }} tickMargin={14} minTickGap={30} tickFormatter={(value) => mapping.date ? formatDate(value, { month: 'short', day: 'numeric' }) : value} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#9aa1b1', fontSize: 11 }} tickFormatter={(value) => formatNumber(value, true)} width={55} />
                  <Tooltip formatter={(value) => [formatNumber(value), mapping.metric]} labelFormatter={(value) => mapping.date ? formatDate(value) : value} contentStyle={{ border: '1px solid #e8eaf1', borderRadius: 10, fontSize: 12 }} />
                  <Line type="monotone" dataKey="value" stroke={colors[0]} strokeWidth={3} dot={result.timeline.length === 1 ? { r: 4 } : false} activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }} />
                </LineChart></ResponsiveContainer> : <div className="empty-chart">No numeric data to chart for this view.</div>}
              </div>
              <div className="chart-footer"><span><i style={{ background: colors[0] }} /> {mapping.metric || 'Value'}</span><span>Based on your selected data</span></div>
            </section>

            <section className="panel breakdown-panel">
              <div className="panel-heading"><div><div className="panel-kicker">A CLOSER LOOK</div><h2>Breakdown</h2><p>{mapping.metric || 'Value'} by {mapping.category || 'category'}.</p></div><span className="subtle-icon"><BarChart3 size={17} /></span></div>
              <div className="breakdown-list">
                {result.groups.slice(0, 5).map((group, index) => <div className="breakdown-item" key={group.name}>
                  <div className="breakdown-line"><span><i style={{ background: colors[index % colors.length] }} />{group.name}</span><strong>{formatNumber(group.value, true)}</strong></div>
                  <div className="progress-track"><div style={{ width: `${maxGroup ? Math.abs(group.value) / maxGroup * 100 : 0}%`, background: colors[index % colors.length] }} /></div>
                </div>)}
                {!result.groups.length && <div className="empty-chart">No categories to display.</div>}
              </div>
              <div className="breakdown-footer"><span>{result.groups.length > 5 ? `Showing top 5 of ${result.groups.length} categories` : `${result.groups.length} ${result.groups.length === 1 ? 'category' : 'categories'} in this view`}</span><a href="#data">View data <ArrowRight size={14} /></a></div>
            </section>
          </div>

          <section className="panel data-panel" id="data">
            <div className="data-heading"><div><div className="panel-kicker">THE DETAILS</div><h2>Explore your data</h2><p>Get a closer look at the records behind your dashboard.</p></div><div className="data-actions"><button className="button secondary small" onClick={() => setNewDatasetOpen((open) => !open)}><Plus size={15} /> New dataset</button><button className="button secondary small" onClick={() => downloadCsv(columns, result.selected)}><Download size={15} /> Export CSV</button><button className="button secondary small" onClick={() => setEditorOpen((open) => !open)}><Table2 size={15} /> {editorOpen ? 'Done editing' : 'Edit data'}</button></div></div>
            {newDatasetOpen && <form className="new-dataset" onSubmit={createDataset}><label htmlFor="new-headers">Column names, separated by commas</label><input id="new-headers" value={newHeaders} onChange={(event) => setNewHeaders(event.target.value)} /><button className="button primary small" type="submit">Create dataset</button><button className="button secondary small" type="button" onClick={() => setNewDatasetOpen(false)}>Cancel</button><span>Creating a dataset replaces the current data.</span></form>}
            <div className="mapping-row">
              <span><Filter size={14} /> FIELD MAPPING</span>
              <label>Metric <select value={mapping.metric} onChange={(event) => updateMapping('metric', event.target.value)}><option value="">Select a field</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>
              <label>Date <select value={mapping.date} onChange={(event) => updateMapping('date', event.target.value)}><option value="">No date</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>
              <label>Category <select value={mapping.category} onChange={(event) => updateMapping('category', event.target.value)}><option value="">No category</option>{columns.map((column) => <option key={column}>{column}</option>)}</select></label>
            </div>
            {!mapping.metric && <p className="mapping-warning">Select a numeric metric field to create your visualizations.</p>}
            <div className="table-scroll"><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}{editorOpen && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>
              {(editorOpen ? rows : result.selected.slice(0, 5)).map((row, index) => <tr key={index}>{columns.map((column) => <td key={column}>{editorOpen ? <input aria-label={`${column}, row ${index + 1}`} value={row[column] ?? ''} onChange={(event) => updateCell(index, column, event.target.value)} /> : String(row[column] ?? '')}</td>)}{editorOpen && <td><button className="delete-row" aria-label={`Delete row ${index + 1}`} onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}><Trash2 size={15} /></button></td>}</tr>)}
              {!rows.length && <tr><td colSpan={columns.length + (editorOpen ? 1 : 0)}>No records yet. Add a row or import a file.</td></tr>}
              {rows.length > 0 && !editorOpen && !result.selected.length && <tr><td colSpan={columns.length}>No records match these filters.</td></tr>}
            </tbody></table></div>
            <div className="table-footer"><span>{editorOpen ? `Editing all ${rows.length} records` : `Showing ${Math.min(result.selected.length, 5)} of ${result.selected.length} records`}</span><div>{editorOpen && <button onClick={() => setRows((current) => [...current, Object.fromEntries(columns.map((column) => [column, '']))])}><Plus size={14} /> Add row</button>}<button onClick={resetSample}><RefreshCw size={13} /> Load sample data</button></div></div>
          </section>
          <footer className="page-footer"><span>Made for clearer decisions <span>✦</span></span><span>Your data stays in your browser.</span></footer>
        </div>
      </main>
    </div>
  )
}

export default App
