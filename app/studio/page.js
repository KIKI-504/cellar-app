'use client'
// ✅ v8 — Add to Master Roster flow from studio
export const dynamic = 'force-dynamic'
import React, { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { getRole } from '../../lib/session'
import WineDetailPanel from '../../lib/WineDetailPanel'
import FilterSortBar from '../../lib/FilterSortBar'
import { openHtmlTab } from '../../lib/print'
import { storageBoxLabelHtml } from '../../lib/munbyn'
import { EMPTY_FILTERS, STUDIO_GETTERS, makeAccessors, applyFilters, applySorts, buildOptions } from '../../lib/wine-utils'

const VIEW_KEY = 'cellar-studio-view'
const COLOURS = ['Red', 'White', 'Rosé', 'Sparkling', 'Sweet']

// Shared filter/sort accessors for this page, including its page-specific sort columns.
// These reproduce the old comparisons exactly (zero for missing prices, blank dates lowest).
const STUDIO_ACC = makeAccessors({
  ...STUDIO_GETTERS,
  dp: s => parseFloat(s.dp_price) || 0,
  ws: s => { const w = s.wines?.ws_lowest_per_bottle ? parseFloat(s.wines.ws_lowest_per_bottle) : 0; return w ? (w + dutyForSize(s.bottle_size)) * 1.2 : 0 },
  local: s => (s.include_in_local ? 1 : 0),
  checked: s => s.checked_on || '',
  wsdate: s => s.wines?.ws_price_date || '',
  moved: s => s.date_moved || '',
}, { dp: 'num', ws: 'num', local: 'num', checked: 'raw', wsdate: 'raw', moved: 'raw' })
const KEY_FOR_FIELD = { quantity: 'qty', name: 'name', vintage: 'vintage', region: 'region', bottle_size: 'size', dp_price: 'dp', sale_price: 'price', ws_price: 'ws', colour: 'colour', local: 'local', checked: 'checked', ws_date: 'wsdate', date_moved: 'moved' }
const FIELD_FOR_KEY = Object.fromEntries(Object.entries(KEY_FOR_FIELD).map(([f, k]) => [k, f]))
const STUDIO_SORT_KEYS = [['name', 'Wine'], ['vintage', 'Vintage'], ['colour', 'Colour'], ['region', 'Region'], ['country', 'Country'], ['size', 'Size'], ['qty', 'Qty'], ['dp', 'DP cost'], ['price', 'Sale price'], ['moved', 'Date added']]
function studioSearchText(s) { return [s.wines?.description, s.unlinked_description, s.wines?.vintage, s.unlinked_vintage, s.wines?.region, s.wines?.country, s.wines?.colour, s.colour].join(' ').toLowerCase() }

const colourDot = (colour) => {
  const c = (colour || '').toLowerCase()
  if (c.includes('white')) return '#d4c88a'
  if (c.includes('ros')) return '#d4748a'
  if (c.includes('red')) return '#8b2535'
  if (c.includes('spark')) return '#a8c4d4'
  if (c.includes('sweet')) return '#c4a85a'
  return '#aaa'
}

const GC_KEYWORDS = ['grand cru']
const PREMIER_KEYWORDS = ['premier cru', '1er cru', '1er', 'premiere cru', 'premiers crus', 'premier crus']

function classifyWine(nameA, nameB) {
  const text = ((nameA || '') + ' ' + (nameB || '')).toLowerCase()
  if (GC_KEYWORDS.some(k => text.includes(k))) return 'grandcru'
  if (PREMIER_KEYWORDS.some(k => text.includes(k))) return 'premier'
  return 'village'
}

function getPriceAlert(s) {
  const dpPrice = s.dp_price
    ? parseFloat(s.dp_price)
    : s.wines?.purchase_price_per_bottle
      ? (parseFloat(s.wines.purchase_price_per_bottle) + 3) * 1.2
      : null
  if (!dpPrice) return null
  const classification = classifyWine(s.wines?.description || '', s.unlinked_description || '')
  if (classification === 'grandcru' && dpPrice < 100) return { icon: '\u26a0\ufe0f', tooltip: 'Grand Cru under £100 DP' }
  if (classification === 'village' && dpPrice > 100) return { icon: '\u26a0\ufe0f', tooltip: 'Village wine over £100 DP' }
  return null
}

function isMagnum(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  return s === '150' || s === '150cl' || s === '1500' || s === '1500ml' || s.includes('magnum')
}

function isDoubleMagnum(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  return s === '300' || s === '300cl' || s === '3000' || s === '3000ml' || s.includes('double')
}

// Duty per bottle: £3 for 75cl, £6 for a magnum, £12 for a double magnum
function dutyForSize(size) { return isDoubleMagnum(size) ? 12 : isMagnum(size) ? 6 : 3 }

function formatBottleSize(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  if (s === '150' || s === '150cl' || s === '1500' || s.includes('magnum')) return '150cl'
  if (s === '37.5' || s === '37.5cl' || s === '375' || s.includes('half')) return '37.5cl'
  if (s === '300' || s === '300cl' || s === '3000' || s.includes('double')) return '300cl'
  return '75cl'
}

function bottleSortKey(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  if (s.includes('37.5') || s.includes('half')) return 37.5
  if (isMagnum(s)) return 150
  if (s.includes('300') || s.includes('double')) return 300
  return 75
}

function fmtChecked(d) {
  if (!d) return ''
  const dt = new Date(d + 'T00:00:00')
  return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function EditableCell({ value, onSave, type = 'text', step, min, placeholder, style, width }) {
  const [local, setLocal] = useState(value ?? '')
  const [focused, setFocused] = useState(false)
  useEffect(() => { if (!focused) setLocal(value ?? '') }, [value, focused])
  return (
    <input type={type} step={step} min={min} value={local} placeholder={placeholder}
      onChange={e => setLocal(e.target.value)}
      onFocus={e => { setFocused(true); e.target.select() }}
      onBlur={e => {
        setFocused(false)
        const parsed = type === 'number' ? (e.target.value === '' ? null : parseFloat(e.target.value)) : e.target.value
        if (parsed !== (value ?? '')) onSave(parsed)
      }}
      style={{ width: width || '100%', ...style }}
    />
  )
}

// Controlled note box: local state while focused, syncs from props otherwise; saves on blur.
// Shows a "Draft" action when empty that asks /api/draft-note to write a first version in house style.
function DraftableNote({ value, onSave, onDraft, placeholder, rows = 3, style, accent }) {
  const [local, setLocal] = React.useState(value ?? '')
  const [focused, setFocused] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [err, setErr] = React.useState(null)
  const ref = React.useRef(null)
  React.useEffect(() => { if (!focused && !busy) setLocal(value ?? '') }, [value, focused, busy])
  async function draft() {
    setBusy(true); setErr(null)
    try { await onDraft() } catch (e) { setErr(e.message || 'Draft failed') } finally { setBusy(false) }
  }
  const empty = !local.trim()
  return (
    <div style={{ position: 'relative' }}>
      <textarea ref={ref} value={local} placeholder={busy ? 'Drafting…' : placeholder} rows={rows} disabled={busy}
        onChange={e => setLocal(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={e => { setFocused(false); if (e.target.value !== (value ?? '')) onSave(e.target.value) }}
        style={{ ...style, opacity: busy ? 0.55 : 1 }} />
      {empty && !busy && onDraft && (
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={draft} title="Write a first draft in house style"
          style={{ position: 'absolute', right: '8px', bottom: '10px', background: 'var(--white)', border: '1px solid ' + (accent || 'var(--border)'), color: accent || 'var(--muted)', padding: '3px 8px', fontFamily: 'DM Mono, monospace', fontSize: '9px', letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer' }}>✦ Draft</button>
      )}
      {err && <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: '#b94040', marginTop: '4px' }}>{err}</div>}
    </div>
  )
}

function printLabel(s) {
  const name = s.wines?.description || s.unlinked_description || ''
  const vintage = s.wines?.vintage || s.unlinked_vintage || ''
  const parts = name.split(',')
  const wineName = parts.length > 1 ? parts.slice(0, -1).join(',').trim() : name
  const producer = parts.length > 1 ? parts[parts.length - 1].trim() : ''
  const mag = isMagnum(s.bottle_size)
  const dp = s.dp_price ? parseFloat(s.dp_price).toFixed(2) : s.wines?.purchase_price_per_bottle ? ((parseFloat(s.wines.purchase_price_per_bottle) + dutyForSize(s.bottle_size)) * 1.2).toFixed(2) : null
  const salePrice = s.sale_price ? parseFloat(s.sale_price).toFixed(2) : null
  const ws = s.wines?.ws_lowest_per_bottle ? parseFloat(s.wines.ws_lowest_per_bottle) : null
  const wsDate = s.wines?.ws_price_date || null
  const wsDP = ws ? ((ws + dutyForSize(s.bottle_size)) * 1.2).toFixed(2) : null
  const wsLine = wsDP ? `WS Avg DP: \u00a3${wsDP}${wsDate ? '  \u00b7  ' + wsDate : ''}` : 'WS Avg DP:'
  const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const block = `<div class="label-copy"><div class="fit">${mag ? '<div class="line"><span class="magnum">MAGNUM</span></div>' : ''}<div class="line vintage">${esc(vintage)}</div><div class="line wine">${esc(wineName)}</div>${producer ? `<div class="line producer">${esc(producer)}</div>` : ''}<div class="line price">DP  £${dp || '—'}</div><div class="line price">Sale Price  £${salePrice || '—'}</div><div class="line ws">${wsLine}</div></div></div>`
  // One 4x6in sticker, two copies (3in each). The page is exactly 6in tall with nothing
  // outside it, so the printer never feeds a second sticker. Each copy is scaled up to
  // fill its half and shrunk only when a long name would otherwise spill.
  const css = `@page{size:4in 6in;margin:0}*{box-sizing:border-box;margin:0;padding:0}html,body{width:4in;height:6in;overflow:hidden;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}.label-copy{width:4in;height:3in;overflow:hidden;display:flex;align-items:center;justify-content:center;padding:0.12in 0.15in}.label-copy+.label-copy{border-top:1px dashed #000}.fit{width:3.7in}.line{text-align:center;line-height:1.15;width:100%}.magnum{font-size:20pt;font-weight:900;letter-spacing:0.15em;border:2px solid #000;padding:2pt 8pt;display:inline-block;margin-bottom:5pt}.vintage{font-size:34pt;font-weight:900;letter-spacing:0.05em;margin-bottom:3pt}.wine{font-size:27pt;font-weight:700;margin-bottom:2pt}.producer{font-size:22pt;font-weight:700;margin-bottom:7pt}.price{font-size:21pt;font-weight:400;margin-bottom:2pt}.ws{font-size:14pt;font-weight:400;margin-top:5pt}`
  const fitScript = `(function(){function fit(){var cs=document.querySelectorAll('.label-copy');for(var i=0;i<cs.length;i++){var c=cs[i],f=c.firstElementChild,st=getComputedStyle(c);var H=c.clientHeight-parseFloat(st.paddingTop)-parseFloat(st.paddingBottom),W=c.clientWidth-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight);var z=1.45;for(;;){f.style.zoom=z;f.style.width=(W/z)+'px';var r=f.getBoundingClientRect();if((r.height<=H&&f.scrollWidth<=Math.ceil(W/z)+1)||z<=0.4)break;z-=0.03}}}fit();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);window.addEventListener('load',fit)})()`
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(vintage)} ${esc(wineName)}</title><style>${css}</style></head><body>${block}${block}<script>${fitScript}<\/script></body></html>`
  openHtmlTab(html)
}

export default function StudioPage() {
  const router = useRouter()
  const [studioWines, setStudioWines] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState('Available')
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS })
  const [detail, setDetail] = useState(null)
  const [filterDateFrom, setFilterDateFrom] = useState('')
  const [filterDateTo, setFilterDateTo] = useState('')
  const [sorts, setSorts] = useState([{ key: 'moved', dir: -1 }])
  const sortField = FIELD_FOR_KEY[sorts[0]?.key] || null
  const sortDir = (sorts[0]?.dir || 1) === 1 ? 'asc' : 'desc'
  const [expandedNote, setExpandedNote] = useState(null)
  const [showDPTotal, setShowDPTotal] = useState(false)
  const [editingRow, setEditingRow] = useState(null)
  const [showMoveModal, setShowMoveModal] = useState(false)
  const [moveSearch, setMoveSearch] = useState('')
  const [moveResults, setMoveResults] = useState([])
  const [selectedWine, setSelectedWine] = useState(null)
  const [moveQty, setMoveQty] = useState(1)
  const [moveDate, setMoveDate] = useState(new Date().toISOString().split('T')[0])
  const [moveNotes, setMoveNotes] = useState('')
  const [moveSaving, setMoveSaving] = useState(false)
  const [showScanModal, setShowScanModal] = useState(false)
  const [scanFile, setScanFile] = useState(null)
  const [scanPreview, setScanPreview] = useState(null)
  const [scanAnalysing, setScanAnalysing] = useState(false)
  const [scanDone, setScanDone] = useState(false)
  const [scanRaw, setScanRaw] = useState(null)
  const [scanMatch, setScanMatch] = useState(null)
  const [scanWine, setScanWine] = useState(null)
  const [scanSearch, setScanSearch] = useState('')
  const [scanSearchResults, setScanSearchResults] = useState([])
  const [scanQty, setScanQty] = useState(1)
  const [scanDate, setScanDate] = useState(new Date().toISOString().split('T')[0])
  const [scanNotes, setScanNotes] = useState('')
  const [scanVintage, setScanVintage] = useState('')
  const [scanIBPrice, setScanIBPrice] = useState('')
  const [scanRetailPrice, setScanRetailPrice] = useState('')
  const [scanBottleSize, setScanBottleSize] = useState('75')
  const [scanSalePrice, setScanSalePrice] = useState('')
  const [scanColour, setScanColour] = useState('')
  const [scanSaving, setScanSaving] = useState(false)
  const fileInputRef = useRef(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [addDescription, setAddDescription] = useState('')
  const [addProducer, setAddProducer] = useState('')
  const [addVintage, setAddVintage] = useState('')
  const [addColour, setAddColour] = useState('')
  const [addRegion, setAddRegion] = useState('')
  const [addCountry, setAddCountry] = useState('')
  const [addBottleSize, setAddBottleSize] = useState('75')
  const [addQuantity, setAddQuantity] = useState(1)
  const [addIBPrice, setAddIBPrice] = useState('')
  const [addSalePrice, setAddSalePrice] = useState('')
  const [addWsPrice, setAddWsPrice] = useState('')
  const [addNotes, setAddNotes] = useState('')
  const [addWineId, setAddWineId] = useState('')
  const [addSaving, setAddSaving] = useState(false)
  const [saveFlash, setSaveFlash] = useState(null)

  // Roster selection state
  const [rosterSelected, setRosterSelected] = useState({}) // studioId -> true
  const [showRosterModal, setShowRosterModal] = useState(false)
  const [rosterItems, setRosterItems] = useState([]) // array of {studioId, wineId, name, vintage, qty, salePrice, alreadyOnRoster}
  const [rosterSaving, setRosterSaving] = useState(false)

  // Remember the current view (filters, dates, sort, open notes row, scroll position) so
  // that leaving for Wine Searcher and coming back lands on the same wine, even when the
  // phone reloads the app in between. Kept for 3 hours, then the page opens fresh.
  const viewRestored = useRef(false)
  const pendingScroll = useRef(null)
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null')
      if (v && Date.now() - v.at < 3 * 60 * 60 * 1000) {
        if (typeof v.filterStatus === 'string') setFilterStatus(v.filterStatus)
        if (v.filters) setFilters({ ...EMPTY_FILTERS, ...v.filters })
        setFilterDateFrom(v.filterDateFrom || '')
        setFilterDateTo(v.filterDateTo || '')
        if (Array.isArray(v.sorts) && v.sorts.length) setSorts(v.sorts)
        if (v.expandedNote) setExpandedNote(v.expandedNote)
        if (v.scrollY) pendingScroll.current = v.scrollY
      }
    } catch {}
    viewRestored.current = true
  }, [])
  const saveView = () => {
    if (!viewRestored.current) return
    try { localStorage.setItem(VIEW_KEY, JSON.stringify({ at: Date.now(), filterStatus, filters, filterDateFrom, filterDateTo, sorts, expandedNote, scrollY: window.scrollY })) } catch {}
  }
  const saveViewRef = useRef(saveView)
  saveViewRef.current = saveView
  useEffect(() => { saveView() }, [filterStatus, filters, filterDateFrom, filterDateTo, sorts, expandedNote])
  useEffect(() => {
    const save = () => saveViewRef.current()
    const onVis = () => { if (document.visibilityState === 'hidden') save() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', save)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', save) }
  }, [])
  useEffect(() => {
    if (loading || pendingScroll.current == null) return
    const y = pendingScroll.current; pendingScroll.current = null
    requestAnimationFrame(() => window.scrollTo(0, y))
  }, [loading])

  useEffect(() => {
    getRole().then(role => {
      if (role !== 'admin') router.push('/')
      else { isAdminRef.current = true; fetchStudio() }
    })
  }, [])

  // If the page comes back from the background with nothing loaded (the phone suspended it
  // mid-request), load again instead of leaving an empty screen.
  const isAdminRef = useRef(false)
  const stuckRef = useRef(false)
  stuckRef.current = !loading && studioWines.length === 0
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === 'visible' && isAdminRef.current && stuckRef.current) fetchStudio() }
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('pageshow', onShow)
    return () => { document.removeEventListener('visibilitychange', onShow); window.removeEventListener('pageshow', onShow) }
  }, [])

  async function fetchStudio() {
    setLoading(true)
    const { data, error } = await supabase.from('studio').select('*, wines(*)').order('date_moved', { ascending: false })
    if (error) console.error(error)
    else setStudioWines(data || [])
    setLoading(false)
  }

  function calcDP(ibPrice, bottleSize) {
    if (!ibPrice) return null
    return ((parseFloat(ibPrice) + dutyForSize(bottleSize || '75')) * 1.2).toFixed(2)
  }

  async function updateStudio(id, field, value) {
    const { error } = await supabase.from('studio').update({ [field]: value }).eq('id', id)
    if (!error) setStudioWines(prev => prev.map(s => s.id === id ? { ...s, [field]: value } : s))
  }

  async function markChecked(id) {
    const today = new Date().toISOString().split('T')[0]
    const { error } = await supabase.from('studio').update({ checked_on: today }).eq('id', id)
    if (!error) { setStudioWines(prev => prev.map(s => s.id === id ? { ...s, checked_on: today } : s)); flashSave() }
  }

  async function updateQtyChecked(id, value) {
    const today = new Date().toISOString().split('T')[0]
    const { error } = await supabase.from('studio').update({ quantity: value, checked_on: today }).eq('id', id)
    if (!error) setStudioWines(prev => prev.map(s => s.id === id ? { ...s, quantity: value, checked_on: today } : s))
  }

  async function updateWine(studioId, wineId, field, value) {
    const { error } = await supabase.from('wines').update({ [field]: value }).eq('id', wineId)
    if (!error) { setStudioWines(prev => prev.map(s => s.id === studioId ? { ...s, wines: { ...s.wines, [field]: value } } : s)); flashSave() }
  }

  async function updateWineNote(wineId, value) {
    if (!wineId) return
    const { error } = await supabase.from('wines').update({ buyer_note: value }).eq('id', wineId)
    if (!error) { setStudioWines(prev => prev.map(s => s.wine_id === wineId ? { ...s, wines: { ...s.wines, buyer_note: value } } : s)); flashSave() }
  }

  async function updateProducerNote(wineId, value) {
    if (!wineId) return
    const { error } = await supabase.from('wines').update({ producer_note: value }).eq('id', wineId)
    if (!error) { setStudioWines(prev => prev.map(s => s.wine_id === wineId ? { ...s, wines: { ...s.wines, producer_note: value } } : s)); flashSave() }
  }

  async function updateWsPrice(wineId, studioId, wsValue) {
    if (!wineId) return
    const today = new Date().toISOString().split('T')[0]
    const { error } = await supabase.from('wines').update({ ws_lowest_per_bottle: wsValue, ws_price_date: today }).eq('id', wineId)
    if (!error) { setStudioWines(prev => prev.map(s => s.wine_id === wineId ? { ...s, wines: { ...s.wines, ws_lowest_per_bottle: wsValue, ws_price_date: today } } : s)); flashSave() }
  }

  function exportCSV() {
    const today = new Date().toISOString().split('T')[0]
    const esc = v => { const t = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
    const header = ['Wine', 'Vintage', 'Colour', 'Region', 'Country', 'Size', 'Qty on system', 'Qty counted', 'Status', 'DP', 'Sale price', 'WS DP', 'On Bottles on Hand', 'Last checked', 'Date added', 'Studio notes', 'Studio ID']
    const rows = filtered.map(s => {
      const ws = s.wines?.ws_lowest_per_bottle ? parseFloat(s.wines.ws_lowest_per_bottle) : null
      const dp = s.dp_price ? parseFloat(s.dp_price).toFixed(2) : s.wines?.purchase_price_per_bottle ? ((parseFloat(s.wines.purchase_price_per_bottle) + dutyForSize(s.bottle_size)) * 1.2).toFixed(2) : ''
      return [
        s.wines?.description || s.unlinked_description || '',
        s.wines?.vintage || s.unlinked_vintage || '',
        s.wines?.colour || s.colour || '',
        s.wines?.region || '',
        s.wines?.country || '',
        formatBottleSize(s.bottle_size),
        s.quantity ?? 0,
        '',
        s.status || '',
        dp,
        s.sale_price ? parseFloat(s.sale_price).toFixed(2) : '',
        ws ? ((ws + dutyForSize(s.bottle_size)) * 1.2).toFixed(2) : '',
        s.include_in_local ? 'Yes' : '',
        s.checked_on || '',
        s.date_moved || '',
        s.notes || '',
        s.id,
      ].map(esc).join(',')
    })
    const csv = '\ufeff' + [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `studio-inventory-${today}.csv`; a.style.display = 'none'
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function flashSave() { setSaveFlash(true); setTimeout(() => setSaveFlash(false), 1500) }

  const [draftingAll, setDraftingAll] = useState(null) // studio id while "draft all three" runs

  // Ask the API to write the requested fields for this studio row's wine, then save what comes back.
  async function draftNotes(s, fields) {
    if (!s.wine_id) throw new Error('Link this wine first')
    const w = s.wines || {}
    const existing = { buyer_note: w.buyer_note || '', producer_note: w.producer_note || '', women_note: w.women_note || '' }
    const wanted = fields.filter(f => !existing[f].trim())
    if (!wanted.length) return
    const res = await fetch('/api/draft-note', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wine: { description: w.description, vintage: w.vintage, colour: w.colour || s.colour, region: w.region, country: w.country, bottle_size: s.bottle_size || w.bottle_volume }, fields: wanted, existing }),
    })
    const json = await res.json()
    if (!json.success) throw new Error(json.error || 'Draft failed')
    const n = json.notes || {}
    if (n.buyer_note) await updateWineNote(s.wine_id, n.buyer_note)
    if (n.producer_note) await updateProducerNote(s.wine_id, n.producer_note)
    if (n.women_note) await updateWine(s.id, s.wine_id, 'women_note', n.women_note)
  }

  async function draftAll(s) {
    setDraftingAll(s.id)
    try { await draftNotes(s, ['buyer_note', 'producer_note', 'women_note']) }
    catch (e) { alert(e.message) }
    finally { setDraftingAll(null) }
  }

  async function deleteStudio(id) {
    if (!confirm('Remove this entry from studio inventory?')) return
    const { error } = await supabase.from('studio').delete().eq('id', id)
    if (!error) setStudioWines(prev => prev.filter(s => s.id !== id))
  }

  function cycleSort(field) {
    const key = KEY_FOR_FIELD[field]
    if (!key) return
    setSorts(prev => prev[0]?.key === key
      ? [{ key, dir: prev[0].dir * -1 }, ...prev.slice(1)]
      : [{ key, dir: 1 }, ...prev.slice(1).filter(x => x.key !== key)])
  }

  function sortIcon(field) {
    if (sortField !== field) return <span style={{ opacity: 0.3, fontSize: '9px' }}>⇅</span>
    return <span style={{ fontSize: '9px', color: '#d4ad45' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>
  }

  async function searchWines(q) {
    setMoveSearch(q)
    if (q.length < 2) { setMoveResults([]); return }
    const { data } = await supabase.from('wines').select('id, description, vintage, colour, region, purchase_price_per_bottle, quantity').ilike('description', `%${q}%`).order('description').limit(10)
    setMoveResults(data || [])
  }

  async function confirmMove() {
    if (!selectedWine) return
    setMoveSaving(true)
    const dp = calcDP(selectedWine.purchase_price_per_bottle)
    const { error } = await supabase.from('studio').insert({ wine_id: selectedWine.id, quantity: moveQty, date_moved: moveDate, dp_price: dp, status: 'Available', notes: moveNotes || null, include_in_local: false })
    if (!error) { await fetchStudio(); closeMoveModal() }
    setMoveSaving(false)
  }

  function closeMoveModal() {
    setShowMoveModal(false); setSelectedWine(null); setMoveSearch(''); setMoveResults([])
    setMoveQty(1); setMoveNotes(''); setMoveDate(new Date().toISOString().split('T')[0])
  }

  function generateWineId(vintage, producer, description, colour, bottleSize) {
    const yy = vintage ? String(vintage).slice(-2) : 'XX'
    const mm = producer ? producer.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() : 'XX'
    const ww = description ? description.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() : 'XXXX'
    const c = colour ? colour.slice(0, 1).toUpperCase() : 'X'
    const s = bottleSize === '150' ? 'M' : bottleSize === '37.5' ? 'H' : 'B'
    return `${yy} ${mm} ${ww} ${c} ${s}`
  }

  function openAddModal() {
    setShowAddModal(true); setAddDescription(''); setAddProducer(''); setAddVintage(''); setAddColour('')
    setAddRegion(''); setAddCountry(''); setAddBottleSize('75'); setAddQuantity(1)
    setAddIBPrice(''); setAddSalePrice(''); setAddWsPrice(''); setAddNotes(''); setAddWineId('')
  }

  function updateAddField(field, value) {
    const fields = { addDescription, addProducer, addVintage, addColour, addBottleSize, [field]: value }
    if (['addDescription','addProducer','addVintage','addColour','addBottleSize'].includes(field)) {
      setAddWineId(generateWineId(field==='addVintage'?value:fields.addVintage,field==='addProducer'?value:fields.addProducer,field==='addDescription'?value:fields.addDescription,field==='addColour'?value:fields.addColour,field==='addBottleSize'?value:fields.addBottleSize))
    }
    if (field==='addDescription') setAddDescription(value); if (field==='addProducer') setAddProducer(value)
    if (field==='addVintage') setAddVintage(value); if (field==='addColour') setAddColour(value)
    if (field==='addRegion') setAddRegion(value); if (field==='addCountry') setAddCountry(value)
    if (field==='addBottleSize') setAddBottleSize(value); if (field==='addQuantity') setAddQuantity(value)
    if (field==='addIBPrice') setAddIBPrice(value); if (field==='addSalePrice') setAddSalePrice(value)
    if (field==='addWsPrice') setAddWsPrice(value); if (field==='addNotes') setAddNotes(value)
  }

  async function saveNewWine() {
    if (!addDescription) return alert('Wine name is required')
    setAddSaving(true)
    try {
      const ibPrice = addIBPrice ? parseFloat(addIBPrice) : null
      const dp = ibPrice ? ((ibPrice + dutyForSize(addBottleSize)) * 1.2).toFixed(2) : null
      const wsPrice = addWsPrice ? parseFloat(addWsPrice) : null
      const today = new Date().toISOString().split('T')[0]
      const { data: newWine, error: wineError } = await supabase.from('wines').insert({
        source:'Manual', source_id:addWineId||null, description:addDescription, vintage:addVintage||null,
        colour:addColour||null, region:addRegion||null, country:addCountry||null,
        bottle_format:addBottleSize==='150'?'Magnum':addBottleSize==='37.5'?'Half Bottle':'Bottle',
        bottle_volume:addBottleSize, quantity:String(addQuantity), purchase_price_per_bottle:ibPrice,
        include_in_buyer_view:false, ws_lowest_per_bottle:wsPrice, ws_price_date:wsPrice?today:null,
      }).select().single()
      if (wineError) throw wineError
      const { error: studioError } = await supabase.from('studio').insert({
        wine_id:newWine.id, quantity:addQuantity, date_moved:today, dp_price:dp,
        sale_price:addSalePrice?parseFloat(addSalePrice):null, status:'Available',
        notes:addNotes||null, include_in_local:false, bottle_size:addBottleSize, colour:addColour||null,
      })
      if (studioError) throw studioError
      await fetchStudio(); setShowAddModal(false)
    } catch (err) { console.error(err); alert('Save failed: '+err.message) }
    setAddSaving(false)
  }

  function openScanModal() {
    setShowScanModal(true); setScanFile(null); setScanPreview(null); setScanAnalysing(false); setScanDone(false)
    setScanRaw(null); setScanMatch(null); setScanWine(null); setScanSearch(''); setScanSearchResults([])
    setScanQty(1); setScanDate(new Date().toISOString().split('T')[0]); setScanNotes('')
    setScanVintage(''); setScanBottleSize('75'); setScanSalePrice(''); setScanColour(''); setScanIBPrice(''); setScanRetailPrice('')
  }

  function handleScanFileSelect(e) {
    const file = e.target.files[0]; if (!file) return
    setScanFile(file); setScanDone(false); setScanRaw(null); setScanMatch(null); setScanWine(null)
    const reader = new FileReader(); reader.onload = ev => setScanPreview(ev.target.result); reader.readAsDataURL(file)
  }

  async function analyseLabel() {
    if (!scanFile) return
    setScanAnalysing(true)
    try {
      const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = rej; r.readAsDataURL(scanFile) })
      const response = await fetch('/api/analyse-label', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ imageBase64:base64, mediaType:scanFile.type }) })
      const result = await response.json()
      if (!result.success) throw new Error(result.error)
      const extracted = result.data
      setScanRaw(extracted); setScanVintage(extracted.vintage || ''); setScanDone(true)
      const searchTerm = extracted.producer || extracted.wine_name
      if (searchTerm) {
        let matches = null
        if (extracted.vintage) {
          const { data } = await supabase.from('wines').select('id, description, vintage, colour, region, purchase_price_per_bottle, quantity').ilike('description', `%${searchTerm}%`).eq('vintage', extracted.vintage).limit(5)
          matches = data
        }
        if (!matches || matches.length === 0) {
          const { data } = await supabase.from('wines').select('id, description, vintage, colour, region, purchase_price_per_bottle, quantity').ilike('description', `%${searchTerm}%`).limit(5)
          matches = data
        }
        if (matches && matches.length > 0) {
          setScanMatch(matches[0]); setScanWine(matches[0])
          setScanIBPrice(matches[0].purchase_price_per_bottle ? String(matches[0].purchase_price_per_bottle) : '')
          setScanColour(matches[0].colour || '')
        }
      }
    } catch (err) { alert('Label reading failed: ' + err.message) }
    setScanAnalysing(false)
  }

  async function scanSearchWines(q) {
    setScanSearch(q); if (q.length < 2) { setScanSearchResults([]); return }
    const { data } = await supabase.from('wines').select('id, description, vintage, colour, region, purchase_price_per_bottle, quantity').ilike('description', `%${q}%`).order('description').limit(8)
    setScanSearchResults(data || [])
  }

  function selectScanWine(w) {
    setScanWine(w); setScanMatch(w); setScanSearch(''); setScanSearchResults([])
    setScanIBPrice(w.purchase_price_per_bottle ? String(w.purchase_price_per_bottle) : '')
    setScanColour(w.colour || '')
  }

  async function saveScanEntry() {
    setScanSaving(true)
    const ibPrice = scanIBPrice ? parseFloat(scanIBPrice) : (scanWine?.purchase_price_per_bottle || null)
    const dp = calcDP(ibPrice, scanBottleSize)
    const insertData = {
      wine_id:scanWine?.id||null, quantity:scanQty, date_moved:scanDate, dp_price:dp,
      status:'Available', notes:scanNotes||null, include_in_local:false,
      bottle_size:scanBottleSize||'75', sale_price:scanSalePrice?parseFloat(scanSalePrice):null,
      colour: scanColour || null,
      unlinked_description:!scanWine?[scanRaw?.wine_name,scanRaw?.producer].filter(Boolean).join(', '):null,
      unlinked_vintage:!scanWine?(scanVintage||scanRaw?.vintage||null):null,
    }
    let saved = false
    if (scanWine?.id) {
      const { data: existing } = await supabase.from('studio').select('id, quantity').eq('wine_id', scanWine.id).eq('status', 'Available').maybeSingle()
      if (existing) { const { error } = await supabase.from('studio').update({ quantity: existing.quantity + scanQty }).eq('id', existing.id); if (!error) saved = true; else alert('Save failed: '+error.message) }
    } else if (insertData.unlinked_description) {
      const { data: existing } = await supabase.from('studio').select('id, quantity').eq('unlinked_description', insertData.unlinked_description).eq('unlinked_vintage', insertData.unlinked_vintage || '').eq('status', 'Available').maybeSingle()
      if (existing) { const { error } = await supabase.from('studio').update({ quantity: existing.quantity + scanQty }).eq('id', existing.id); if (!error) saved = true; else alert('Save failed: '+error.message) }
    }
    if (!saved) { const { error } = await supabase.from('studio').insert(insertData); if (!error) saved = true; else alert('Save failed: '+error.message) }
    if (saved) { await fetchStudio(); setShowScanModal(false) }
    setScanSaving(false)
  }

  // ── Roster selection ────────────────────────────────────────────────────

  function toggleRosterSelect(studioId) {
    setRosterSelected(prev => {
      const next = { ...prev }
      if (next[studioId]) delete next[studioId]; else next[studioId] = true
      return next
    })
  }

  function openRosterModal() {
    const items = filtered
      .filter(s => rosterSelected[s.id] && s.wine_id)
      .map(s => ({
        studioId: s.id,
        wineId: s.wine_id,
        name: s.wines?.description || '',
        vintage: s.wines?.vintage || '',
        qty: String(s.quantity || 0),
        salePrice: s.sale_price ? String(parseFloat(s.sale_price).toFixed(2)) : (s.wines?.sale_price ? String(parseFloat(s.wines.sale_price).toFixed(2)) : ''),
        alreadyOnRoster: !!s.wines?.include_in_buyer_view,
        colour: s.wines?.colour || s.colour || '',
        region: s.wines?.region || '',
      }))
    setRosterItems(items)
    setShowRosterModal(true)
  }

  function updateRosterItem(studioId, field, value) {
    setRosterItems(prev => prev.map(item => item.studioId === studioId ? { ...item, [field]: value } : item))
  }

  async function saveToRoster() {
    const toSave = rosterItems.filter(item => item.salePrice && parseFloat(item.salePrice) > 0)
    if (toSave.length === 0) { alert('Please set a sale price for at least one wine'); return }
    setRosterSaving(true)
    for (const item of toSave) {
      await supabase.from('wines').update({
        include_in_buyer_view: true,
        sale_price: parseFloat(item.salePrice),
        quantity: item.qty,
      }).eq('id', item.wineId)
    }
    setRosterSaving(false)
    setShowRosterModal(false)
    setRosterSelected({})
    await fetchStudio()
    flashSave()
  }


  const filtered = applySorts(
    applyFilters(
      studioWines.filter(s => {
        if (filterStatus && s.status !== filterStatus) return false
        if (filterDateFrom && s.date_moved < filterDateFrom) return false
        if (filterDateTo && s.date_moved > filterDateTo) return false
        return true
      }),
      filters, STUDIO_ACC, studioSearchText
    ),
    sorts, STUDIO_ACC
  )

  const dpTotal = filtered.reduce((sum, s) => {
    const dp = s.dp_price ? parseFloat(s.dp_price) : s.wines?.purchase_price_per_bottle ? (parseFloat(s.wines.purchase_price_per_bottle) + 3) * 1.2 : 0
    return sum + dp * (s.quantity || 0)
  }, 0)

  const availableCount = studioWines.filter(s => s.status === 'Available').length
  const localCount = studioWines.filter(s => s.include_in_local && s.status === 'Available').length
  const totalBottles = studioWines.filter(s => s.status === 'Available').reduce((sum, s) => sum + (s.quantity || 0), 0)
  const todayStr = new Date().toISOString().split('T')[0]
  const checkedToday = studioWines.filter(s => s.status === 'Available' && s.checked_on === todayStr).length
  const neverChecked = studioWines.filter(s => s.status === 'Available' && !s.checked_on).length
  const rosterSelectedCount = Object.keys(rosterSelected).length

  const inputStyle = { border: '1px solid var(--border)', background: 'var(--white)', padding: '7px 10px', fontFamily: 'DM Mono, monospace', fontSize: '11px', outline: 'none', width: '100%' }
  const labelStyle = { fontSize: '9px', fontFamily: 'DM Mono, monospace', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--muted)', display: 'block', marginBottom: '4px' }

  if (loading) return (<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}><div style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '24px', color: 'var(--wine)' }}>Loading studio...</div></div>)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--cream)', overflowX: 'hidden' }}>
      {saveFlash && (<div style={{ position: 'fixed', top: '60px', right: '20px', background: '#2d6a4f', color: '#fff', padding: '8px 16px', fontSize: '11px', fontFamily: 'DM Mono, monospace', letterSpacing: '0.1em', zIndex: 999, borderRadius: '2px' }}>Saved ✓</div>)}

      <div style={{ background: 'var(--ink)', color: 'var(--white)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', height: '52px', position: 'fixed', top: 0, left: 0, width: '100%', zIndex: 100, boxSizing: 'border-box' }}>
        <button onClick={() => router.push('/studio')} style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '22px', fontWeight: 300, letterSpacing: '0.1em', color: '#d4ad45', background: 'none', border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0 }}>Cellar</button>
        <div style={{ overflowX: 'auto', display: 'flex', gap: '2px', msOverflowStyle: 'none', scrollbarWidth: 'none', padding: '0 8px' }}>
          {[['Studio','/studio'],['Bonded Storage','/admin'],['Box Builder','/boxes'],['Buyer View','/buyer'],['Bottles On Hand','/local'],['Consignment','/consignment']].map(([label, path]) => (
            <button key={path} onClick={() => router.push(path)} style={{ background: path==='/studio'?'rgba(107,30,46,0.6)':'none', color: path==='/studio'?'#d4ad45':'rgba(253,250,245,0.5)', border:'none', fontFamily:'DM Mono, monospace', fontSize:'10px', letterSpacing:'0.12em', textTransform:'uppercase', cursor:'pointer', padding:'6px 10px', borderRadius:'2px', whiteSpace:'nowrap', flexShrink:0 }}>{label}</button>
          ))}
        </div>
        <button onClick={async () => { sessionStorage.clear(); await fetch('/api/auth', { method: 'DELETE' }); router.push('/') }} style={{ background:'none', border:'1px solid rgba(253,250,245,0.2)', color:'rgba(253,250,245,0.5)', fontFamily:'DM Mono, monospace', fontSize:'10px', letterSpacing:'0.1em', cursor:'pointer', padding:'4px 10px', flexShrink:0 }}>Sign Out</button>
      </div>

      <div className="cellar-page" style={{ padding: '76px 28px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
            <div style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '28px', fontWeight: 300 }}>Studio Inventory</div>
            <div style={{ fontSize: '11px', color: 'var(--muted)' }}>{totalBottles} bottles available</div>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button onClick={openScanModal} style={{ background:'var(--wine)', color:'var(--white)', border:'none', padding:'9px 16px', fontFamily:'DM Mono, monospace', fontSize:'11px', letterSpacing:'0.1em', textTransform:'uppercase', cursor:'pointer' }}>📷 Scan Bottle</button>
            <button onClick={openAddModal} style={{ background:'none', border:'1px solid var(--ink)', color:'var(--ink)', padding:'9px 16px', fontFamily:'DM Mono, monospace', fontSize:'11px', letterSpacing:'0.1em', textTransform:'uppercase', cursor:'pointer' }}>✎ Add Wine</button>
            <button onClick={() => router.push('/boxes')} style={{ background:'none', border:'1px solid #2d6a4f', color:'#2d6a4f', padding:'9px 16px', fontFamily:'DM Mono, monospace', fontSize:'11px', letterSpacing:'0.1em', textTransform:'uppercase', cursor:'pointer' }}>📦 Box Builder</button>
            <button onClick={exportCSV} title={`Export the ${filtered.length} rows currently shown as CSV`} style={{ background:'none', border:'1px solid var(--border)', color:'var(--muted)', padding:'9px 16px', fontFamily:'DM Mono, monospace', fontSize:'11px', letterSpacing:'0.1em', textTransform:'uppercase', cursor:'pointer' }}>⇩ Export CSV ({filtered.length})</button>
          </div>
        </div>

        <div style={{ display:'flex', gap:'20px', padding:'12px 16px', background:'var(--white)', border:'1px solid var(--border)', marginBottom:'16px', fontSize:'11px', flexWrap:'wrap', alignItems:'baseline' }}>
          {[['available', availableCount], ['on bottles on hand', localCount], ['total bottles', totalBottles], ['checked today', checkedToday], ['never checked', neverChecked]].map(([label, n]) => (
            <div key={label} style={{ display:'flex', gap:'6px', alignItems:'baseline' }}>
              <span style={{ fontWeight:500, color:'var(--wine)', fontSize:'14px' }}>{n}</span>
              <span style={{ color:'var(--muted)' }}>{label}</span>
            </div>
          ))}
          <button onClick={() => setShowDPTotal(v => !v)} style={{ marginLeft:'auto', background:'none', border:'none', fontFamily:'DM Mono, monospace', fontSize:'10px', color:'var(--muted)', cursor:'pointer', letterSpacing:'0.05em' }}>
            {showDPTotal ? `▲ DP value: £${dpTotal.toFixed(2)}` : '▼ show DP value'}
          </button>
        </div>

        <div style={{ display:'flex', gap:'10px', marginBottom:'8px', flexWrap:'wrap', alignItems:'center' }}>
          <div style={{ flex:'1 1 100%' }}>
            <FilterSortBar filters={filters} setFilters={setFilters} options={buildOptions(studioWines, filters, STUDIO_ACC)} sorts={sorts} setSorts={setSorts} sortKeys={STUDIO_SORT_KEYS} count={filtered.length}
              extras={<>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ border:'1px solid var(--border)', background:'var(--white)', padding:'8px 10px', fontFamily:'DM Mono, monospace', fontSize:'11px', outline:'none' }}>
            <option value="">All Status</option><option value="Available">Available</option><option value="Sold">Sold</option><option value="Consumed">Consumed</option>
          </select>
              </>} />
          </div>
        </div>

        <div style={{ display:'flex', gap:'10px', marginBottom:'16px', flexWrap:'wrap', alignItems:'center' }}>
          <span style={{ fontFamily:'DM Mono, monospace', fontSize:'10px', color:'var(--muted)', letterSpacing:'0.1em', textTransform:'uppercase' }}>Date Added:</span>
          <input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} style={{ border:'1px solid var(--border)', background:'var(--white)', padding:'6px 10px', fontFamily:'DM Mono, monospace', fontSize:'11px', outline:'none' }} />
          <span style={{ fontSize:'10px', color:'var(--muted)' }}>to</span>
          <input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} style={{ border:'1px solid var(--border)', background:'var(--white)', padding:'6px 10px', fontFamily:'DM Mono, monospace', fontSize:'11px', outline:'none' }} />
          {(filterDateFrom || filterDateTo) && (<button onClick={() => { setFilterDateFrom(''); setFilterDateTo('') }} style={{ background:'none', border:'none', fontFamily:'DM Mono, monospace', fontSize:'10px', color:'var(--wine)', cursor:'pointer' }}>x clear</button>)}
          <button onClick={() => cycleSort('date_moved')} style={{ background:sortField==='date_moved'?'var(--wine)':'none', color:sortField==='date_moved'?'#fff':'var(--muted)', border:'1px solid var(--border)', padding:'5px 10px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.08em' }}>
            Sort by Date {sortField === 'date_moved' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>
          <button onClick={() => cycleSort('ws_date')} style={{ background:sortField==='ws_date'?'var(--wine)':'none', color:sortField==='ws_date'?'#fff':'var(--muted)', border:'1px solid var(--border)', padding:'5px 10px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.08em' }}>
            Sort by WS Date {sortField === 'ws_date' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>
          <button onClick={() => cycleSort('checked')} style={{ background:sortField==='checked'?'var(--wine)':'none', color:sortField==='checked'?'#fff':'var(--muted)', border:'1px solid var(--border)', padding:'5px 10px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.08em' }}>
            Unchecked first {sortField === 'checked' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>
          <button onClick={() => cycleSort('bottle_size')} style={{ background:sortField==='bottle_size'?'var(--wine)':'none', color:sortField==='bottle_size'?'#fff':'var(--muted)', border:'1px solid var(--border)', padding:'5px 10px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.08em' }}>
            Sort by Size {sortField === 'bottle_size' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </button>
          {rosterSelectedCount > 0 && (
            <button onClick={openRosterModal} style={{ background:'var(--wine)', color:'var(--white)', border:'none', padding:'5px 14px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.08em', marginLeft:'auto' }}>
              Add {rosterSelectedCount} to Master Roster →
            </button>
          )}
        </div>

        <div className="cellar-table-wrap" style={{ overflowX: 'auto', paddingBottom: rosterSelectedCount > 0 ? '80px' : '0' }}>
          <table className="cellar-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: 'var(--ink)', color: 'rgba(253,250,245,0.5)', fontFamily: 'DM Mono, monospace', fontSize: '9px', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                <th className="col-check" style={{ padding:'10px 10px', textAlign:'center', fontWeight:400, width:'36px' }}>
                  <input type="checkbox" onChange={e => {
                    if (e.target.checked) {
                      const sel = {}; filtered.filter(s => s.wine_id && s.status === 'Available').forEach(s => sel[s.id] = true); setRosterSelected(sel)
                    } else { setRosterSelected({}) }
                  }} style={{ cursor:'pointer', width:'14px', height:'14px' }} />
                </th>
                <th className="col-wine" style={{ padding:'10px 12px', textAlign:'left', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('name')}>Wine {sortIcon('name')}</th>
                <th style={{ padding:'10px 6px', textAlign:'left', cursor:'pointer', fontWeight:400, whiteSpace:'nowrap' }} onClick={() => cycleSort('vintage')}>Vin. {sortIcon('vintage')}</th>
                <th style={{ padding:'10px 8px', textAlign:'left', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('colour')}>Colour {sortIcon('colour')}</th>
                <th style={{ padding:'10px 8px', textAlign:'left', cursor:'pointer', fontWeight:400, whiteSpace:'nowrap' }} onClick={() => cycleSort('bottle_size')}>Size {sortIcon('bottle_size')}</th>
                <th style={{ padding:'10px 8px', textAlign:'center', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('quantity')}>Qty {sortIcon('quantity')}</th>
                <th style={{ padding:'10px 8px', textAlign:'right', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('dp_price')}>DP {sortIcon('dp_price')}</th>
                <th style={{ padding:'10px 8px', textAlign:'right', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('sale_price')}>Sale Price {sortIcon('sale_price')}</th>
                <th style={{ padding:'10px 8px', textAlign:'right', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('ws_price')}>WS DP {sortIcon('ws_price')}</th>
                <th style={{ padding:'10px 8px', textAlign:'left', fontWeight:400 }}>Status</th>
                <th style={{ padding:'10px 8px', textAlign:'center', cursor:'pointer', fontWeight:400, whiteSpace:'nowrap' }} onClick={() => cycleSort('checked')}>Checked {sortIcon('checked')}</th>
                <th style={{ padding:'10px 8px', textAlign:'left', fontWeight:400 }}>Notes</th>
                <th style={{ padding:'10px 8px', textAlign:'center', cursor:'pointer', fontWeight:400 }} onClick={() => cycleSort('local')}>Local {sortIcon('local')}</th>
                <th style={{ padding:'10px 8px', textAlign:'center', fontWeight:400 }}>Label</th>
                <th style={{ padding:'10px 4px' }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(s => {
                const name = s.wines?.description || s.unlinked_description || '—'
                const vintage = s.wines?.vintage || s.unlinked_vintage || ''
                const region = s.wines?.region || ''
                const colour = s.wines?.colour || s.colour || ''
                const dot = colourDot(colour)
                const alert = getPriceAlert(s)
                const isExpanded = expandedNote === s.id
                const isEditing = editingRow === s.id
                const dpVal = s.dp_price ? parseFloat(s.dp_price).toFixed(2) : s.wines?.purchase_price_per_bottle ? ((parseFloat(s.wines.purchase_price_per_bottle) + dutyForSize(s.bottle_size)) * 1.2).toFixed(2) : null
                const ws = s.wines?.ws_lowest_per_bottle ? parseFloat(s.wines.ws_lowest_per_bottle) : null
                const wsDate = s.wines?.ws_price_date || null
                const wsDP = ws ? ((ws + dutyForSize(s.bottle_size)) * 1.2).toFixed(2) : null
                const buyerNote = s.wines?.buyer_note || ''
                const womenNote = s.wines?.women_note || ''
                const sommelierNote = s.wines?.sommelier_note || ''
                const studioNote = s.notes || ''
                const hasWineId = !!s.wine_id
                const isRosterSelected = !!rosterSelected[s.id]
                const onRoster = !!s.wines?.include_in_buyer_view

                return (
                  <React.Fragment key={s.id}>
                    <tr style={{ background: isRosterSelected ? 'rgba(110,31,46,0.05)' : 'var(--white)', borderBottom:'1px solid var(--border)', opacity: s.status === 'Sold' || s.status === 'Consumed' ? 0.55 : 1 }} onMouseEnter={e => { if (!isRosterSelected) e.currentTarget.style.background='var(--cream)' }} onMouseLeave={e => { if (!isRosterSelected) e.currentTarget.style.background='var(--white)' }}>
                      <td className="col-check" style={{ padding:'10px 10px', textAlign:'center' }}>
                        {hasWineId && s.status === 'Available' ? (
                          <input type="checkbox" checked={isRosterSelected} onChange={() => toggleRosterSelect(s.id)}
                            style={{ cursor:'pointer', width:'14px', height:'14px', accentColor:'var(--wine)' }} />
                        ) : (
                          <span style={{ display:'inline-block', width:'14px', height:'14px' }} />
                        )}
                      </td>
                      <td className="col-wine" style={{ padding:'10px 12px', maxWidth:'280px' }}>
                        <div style={{ display:'flex', alignItems:'flex-start', gap:'6px' }}>
                          <span style={{ width:'7px', height:'7px', borderRadius:'50%', background:dot, flexShrink:0, marginTop:'4px', display:'inline-block' }}></span>
                          <div>
                            {isEditing ? (s.wines ? <EditableCell value={s.wines.description||''} onSave={v => updateWine(s.id,s.wines.id,'description',v)} placeholder="Wine name..." width="200px" style={{ fontFamily:'Cormorant Garamond, serif', fontSize:'15px', border:'1px solid var(--border)', background:'var(--cream)', padding:'2px 6px', outline:'none' }} /> : <EditableCell value={s.unlinked_description||''} onSave={v => updateStudio(s.id,'unlinked_description',v)} placeholder="Wine name..." width="200px" style={{ fontFamily:'Cormorant Garamond, serif', fontSize:'15px', border:'1px solid var(--border)', background:'var(--cream)', padding:'2px 6px', outline:'none' }} />) : (
                              <div className="wine-name" style={{ fontFamily:'Cormorant Garamond, serif', fontSize:'15px', color:'var(--ink)', lineHeight:1.3, fontWeight:isMagnum(s.bottle_size)?700:400 }}>
                                {womenNote && <span title={womenNote} style={{ marginRight:'4px', fontSize:'12px', cursor:'help' }}>♀</span>}
                                <span onClick={() => setDetail({ wine: s.wines || null, studio: s })} title="Quick reference" style={{ cursor:'pointer', borderBottom:'1px dotted rgba(0,0,0,0.25)' }}>{name}</span>
                                {onRoster && <span style={{ marginLeft:'6px', fontSize:'9px', fontFamily:'DM Mono, monospace', letterSpacing:'0.08em', color:'#2d6a4f', border:'1px solid rgba(45,106,79,0.3)', padding:'1px 5px', borderRadius:'2px', verticalAlign:'middle' }}>on roster</span>}
                                {alert && <span title={alert.tooltip} style={{ marginLeft:'4px', fontSize:'11px' }}>{alert.icon}</span>}
                                {buyerNote && <span style={{ marginLeft:'4px', fontSize:'10px', color:'var(--muted)' }}>✎</span>}
                                {sommelierNote && <span title={sommelierNote} style={{ marginLeft:'6px', fontSize:'10px', color:'#8b6914', cursor:'help' }}>★</span>}
                                {(s.status === 'Sold' || s.status === 'Consumed') && <span style={{ marginLeft:'6px', fontSize:'9px', fontFamily:'DM Mono, monospace', letterSpacing:'0.1em', textTransform:'uppercase', color: s.status === 'Sold' ? '#c0392b' : '#7a5e10', border: `1px solid ${s.status === 'Sold' ? 'rgba(192,57,43,0.35)' : 'rgba(122,94,16,0.35)'}`, padding:'1px 5px', borderRadius:'2px', verticalAlign:'middle' }}>{s.status}</span>}
                              </div>
                            )}
                            <div className="wine-sub" style={{ fontSize:'10px', color:'var(--muted)', marginTop:'1px' }}>{region ? region : ''}{s.date_moved ? ` · ${s.date_moved}` : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding:'10px 6px', fontFamily:'DM Mono, monospace', fontSize:'11px', fontWeight:600, color:'var(--ink)', whiteSpace:'nowrap' }}>{vintage}</td>
                      <td style={{ padding:'10px 8px', fontSize:'11px', color:'var(--muted)', whiteSpace:'nowrap' }}>{colour}</td>
                      <td style={{ padding:'10px 8px', fontSize:'11px', fontFamily:'DM Mono, monospace', whiteSpace:'nowrap', color:isMagnum(s.bottle_size)?'var(--wine)':'var(--muted)', fontWeight:isMagnum(s.bottle_size)?600:400 }}>{isMagnum(s.bottle_size)?'150cl':s.bottle_size==='37.5'?'37.5cl':s.bottle_size==='300'?'300cl':'75cl'}</td>
                      <td style={{ padding:'10px 8px', textAlign:'center' }}><EditableCell value={s.quantity} type="number" min="0" step="1" width="52px" style={{ textAlign:'center', border:'1px solid var(--border)', padding:'4px 6px', fontFamily:'DM Mono, monospace', fontSize:'12px', background:'var(--cream)' }} onSave={v => updateQtyChecked(s.id, v)} /></td>
                      <td style={{ padding:'10px 8px', textAlign:'right', fontFamily:'DM Mono, monospace', fontSize:'12px', color:'var(--ink)', whiteSpace:'nowrap' }}>{dpVal ? `£${dpVal}` : '—'}</td>
                      <td style={{ padding:'10px 8px', textAlign:'right' }}><EditableCell value={s.sale_price} type="number" min="0" step="1" placeholder="—" width="64px" style={{ textAlign:'right', border:'1px solid var(--border)', padding:'4px 6px', fontFamily:'DM Mono, monospace', fontSize:'12px', background:'var(--cream)' }} onSave={v => updateStudio(s.id,'sale_price',v)} /></td>
                      <td style={{ padding:'10px 8px', textAlign:'right', whiteSpace:'nowrap' }}>
                        {wsDP ? (<div><div style={{ fontFamily:'DM Mono, monospace', fontSize:'12px', fontWeight:600, color:s.sale_price&&parseFloat(s.sale_price)<parseFloat(wsDP)?'#2d6a4f':s.sale_price&&parseFloat(s.sale_price)>parseFloat(wsDP)?'#c0392b':'var(--muted)' }}>£{wsDP}</div>{wsDate && <div style={{ fontSize:'9px', color:'var(--muted)', fontFamily:'DM Mono, monospace', marginTop:'1px' }}>{wsDate}</div>}</div>) : (<span style={{ fontSize:'11px', color:'var(--border)', fontFamily:'DM Mono, monospace' }}>—</span>)}
                      </td>
                      <td style={{ padding:'10px 8px' }}><select value={s.status||'Available'} onChange={e => updateStudio(s.id,'status',e.target.value)} style={{ border:'1px solid var(--border)', background:'var(--white)', padding:'4px 6px', fontFamily:'DM Mono, monospace', fontSize:'10px', color:s.status==='Available'?'#2d6a4f':s.status==='Consumed'?'#7a5e10':'#c0392b', outline:'none', cursor:'pointer' }}><option value="Available">Available</option><option value="Sold">Sold</option><option value="Consumed">Consumed</option></select></td>
                      <td style={{ padding:'10px 8px', textAlign:'center', whiteSpace:'nowrap' }}>
                        {s.checked_on
                          ? <button onClick={() => markChecked(s.id)} title={`Checked ${s.checked_on} — tap to update to today`} style={{ background: s.checked_on === todayStr ? 'rgba(45,106,79,0.12)' : 'none', border:'1px solid rgba(45,106,79,0.35)', color:'#2d6a4f', padding:'3px 7px', fontFamily:'DM Mono, monospace', fontSize:'9px', cursor:'pointer', letterSpacing:'0.04em', whiteSpace:'nowrap' }}>✓ {fmtChecked(s.checked_on)}</button>
                          : <button onClick={() => markChecked(s.id)} title="Mark checked today" style={{ background:'none', border:'1px dashed var(--border)', color:'var(--muted)', padding:'3px 10px', fontFamily:'DM Mono, monospace', fontSize:'9px', cursor:'pointer', letterSpacing:'0.04em', whiteSpace:'nowrap', opacity:0.75 }}>check</button>}
                      </td>
                      <td style={{ padding:'10px 8px' }}><button onClick={() => setExpandedNote(isExpanded?null:s.id)} style={{ background:isExpanded?'var(--ink)':'none', color:isExpanded?'#fff':'var(--muted)', border:'1px solid var(--border)', padding:'4px 8px', fontFamily:'DM Mono, monospace', fontSize:'9px', cursor:'pointer', letterSpacing:'0.08em', whiteSpace:'nowrap' }}>{isExpanded ? '▲ hide' : '▼ notes'}</button></td>
                      <td style={{ padding:'10px 8px', textAlign:'center' }}><input type="checkbox" checked={!!s.include_in_local} onChange={e => updateStudio(s.id,'include_in_local',e.target.checked)} style={{ cursor:'pointer', width:'16px', height:'16px' }} /></td>
                      <td style={{ padding:'10px 8px', textAlign:'center', whiteSpace:'nowrap' }}><button onClick={() => printLabel(s)} title="Bottle label (one 4x6 sticker, two copies)" style={{ background:'#f5e6c8', border:'1px solid #d4ad45', color:'#8b6914', padding:'4px 8px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.05em' }}>🏷</button><button onClick={() => openHtmlTab(storageBoxLabelHtml(s))} title="Studio box label: wine, size, source, duty paid, WS average" style={{ background:'#f5e6c8', border:'1px solid #d4ad45', color:'#8b6914', padding:'4px 8px', fontFamily:'DM Mono, monospace', fontSize:'10px', cursor:'pointer', letterSpacing:'0.05em', marginLeft:'4px' }}>📦</button></td>
                      <td style={{ padding:'10px 4px', textAlign:'center', whiteSpace:'nowrap' }}>
                        {isEditing ? <button onClick={() => setEditingRow(null)} style={{ background:'var(--wine)', border:'none', color:'#fff', padding:'3px 8px', fontFamily:'DM Mono, monospace', fontSize:'9px', cursor:'pointer', letterSpacing:'0.05em', marginRight:'4px' }}>Done</button> : <button onClick={() => setEditingRow(s.id)} title="Edit wine name" style={{ background:'none', border:'none', color:'var(--muted)', fontSize:'13px', cursor:'pointer', padding:'2px 4px', opacity:0.5, marginRight:'2px' }}>✎</button>}
                        <button onClick={() => deleteStudio(s.id)} style={{ background:'none', border:'none', color:'var(--muted)', fontSize:'14px', cursor:'pointer', padding:'2px 4px', opacity:0.4 }}>×</button>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr style={{ background: 'var(--cream)' }}>
                        <td colSpan={15} className="note-cell" style={{ padding: '16px 20px 16px 36px', borderBottom: '1px solid var(--border)' }}>
                          <div className="note-panel">
                          {hasWineId && !(buyerNote && s.wines?.producer_note && womenNote) && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
                              <button type="button" onClick={() => draftAll(s)} disabled={draftingAll === s.id} style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--muted)', padding: '4px 10px', fontFamily: 'DM Mono, monospace', fontSize: '9px', letterSpacing: '0.1em', textTransform: 'uppercase', cursor: draftingAll === s.id ? 'wait' : 'pointer' }}>
                                {draftingAll === s.id ? 'Drafting all three…' : '✦ Draft all empty notes'}
                              </button>
                            </div>
                          )}
                          <div className="note-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
                            <div>
                              <label style={labelStyle}>Wine Note <span style={{ color: '#2d6a4f', fontWeight: 400 }}>vintage-specific · shown on Buyer View, Bottles on Hand, Pull List</span></label>
                              <DraftableNote value={buyerNote} onSave={v => updateWineNote(s.wine_id, v)} onDraft={hasWineId ? () => draftNotes(s, ['buyer_note']) : null} placeholder="Tasting notes, vintage character..." style={{ ...inputStyle, resize: 'vertical', fontFamily: 'Cormorant Garamond, serif', fontSize: '13px', lineHeight: 1.5 }} accent="#2d6a4f" />
                            </div>
                            <div>
                              <label style={labelStyle}>Producer Note <span style={{ color: 'var(--muted)', fontWeight: 400 }}>carries across vintages · shown on Buyer View, Bottles on Hand, Pull List</span></label>
                              {hasWineId ? (<DraftableNote value={s.wines?.producer_note || ''} onSave={v => updateProducerNote(s.wine_id, v)} onDraft={() => draftNotes(s, ['producer_note'])} placeholder="Estate background, farming approach..." style={{ ...inputStyle, resize: 'vertical', fontFamily: 'DM Mono, monospace', fontSize: '11px', lineHeight: 1.55 }} />) : (<div style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: 'var(--muted)', fontStyle: 'italic', padding: '8px 0' }}>Not available for unlinked wines</div>)}
                            </div>
                            <div>
                              <label style={{ ...labelStyle, color: '#9b3a4a' }}>♀ Women in Wine <span style={{ color: 'var(--muted)', fontWeight: 400 }}>shown on Buyer View, Bottles on Hand, Pull List</span></label>
                              {hasWineId ? (<DraftableNote value={womenNote} onSave={v => updateWine(s.id, s.wine_id, 'women_note', v)} onDraft={() => draftNotes(s, ['women_note'])} placeholder="Women winemaker or producer story..." style={{ ...inputStyle, resize: 'vertical', fontFamily: 'Cormorant Garamond, serif', fontSize: '13px', lineHeight: 1.5, borderColor: 'rgba(155,58,74,0.4)', background: 'rgba(155,58,74,0.02)' }} accent="#9b3a4a" />) : (<div style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: 'var(--muted)', fontStyle: 'italic', padding: '8px 0' }}>Not available for unlinked wines</div>)}
                            </div>
                            <div>
                              <label style={{ ...labelStyle, color: '#8b6914' }}>★ Sommelier Hook <span style={{ color: 'var(--muted)', fontWeight: 400 }}>gold badge on Bottles on Hand · consignment delivery note · max 10 words</span></label>
                              {hasWineId ? (
                                <input
                                  defaultValue={sommelierNote}
                                  placeholder="e.g. Saw this at Core for £400/btl!"
                                  maxLength={60}
                                  onBlur={e => { if (e.target.value !== sommelierNote) updateWine(s.id, s.wine_id, 'sommelier_note', e.target.value) }}
                                  style={{ ...inputStyle, border: '2px solid rgba(212,173,69,0.4)', background: 'rgba(212,173,69,0.05)', fontFamily: 'DM Mono, monospace', fontSize: '12px', fontWeight: 600, color: '#8b6914' }}
                                />
                              ) : (<div style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: 'var(--muted)', fontStyle: 'italic', padding: '8px 0' }}>Not available for unlinked wines</div>)}
                            </div>
                            <div>
                              <label style={labelStyle}>IB Price / btl (ex-duty)</label>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: '12px', color: 'var(--muted)' }}>£</span>
                                <EditableCell value={s.wines?.purchase_price_per_bottle || ''} type="number" step="0.01" min="0" placeholder="0.00" width="90px" style={{ border: '1px solid var(--border)', padding: '6px 8px', fontFamily: 'DM Mono, monospace', fontSize: '12px', background: 'var(--white)' }}
                                  onSave={async v => { if (!s.wine_id) return; const duty = dutyForSize(s.bottle_size); const dp = v ? ((parseFloat(v) + duty) * 1.2).toFixed(2) : null; await supabase.from('wines').update({ purchase_price_per_bottle: v }).eq('id', s.wine_id); await supabase.from('studio').update({ dp_price: dp }).eq('id', s.id); setStudioWines(prev => prev.map(r => r.id === s.id ? { ...r, dp_price: dp, wines: { ...r.wines, purchase_price_per_bottle: v } } : r)) }} />
                                {s.wines?.purchase_price_per_bottle && (() => {
                                  const dp = (parseFloat(s.wines.purchase_price_per_bottle) + dutyForSize(s.bottle_size)) * 1.2
                                  return (
                                    <span style={{ display:'flex', alignItems:'center', gap:'6px', flexWrap:'wrap' }}>
                                      <span style={{ fontFamily:'DM Mono, monospace', fontSize:'10px', color:'var(--muted)' }}>→ DP £{dp.toFixed(2)}</span>
                                      <span style={{ fontFamily:'DM Mono, monospace', fontSize:'10px', color:'#2d6a4f', background:'rgba(45,106,79,0.08)', border:'1px solid rgba(45,106,79,0.25)', padding:'1px 5px', borderRadius:'2px', whiteSpace:'nowrap' }}>+10% £{(dp*1.1).toFixed(2)}</span>
                                      <span style={{ fontFamily:'DM Mono, monospace', fontSize:'10px', color:'#2d6a4f', background:'rgba(45,106,79,0.08)', border:'1px solid rgba(45,106,79,0.25)', padding:'1px 5px', borderRadius:'2px', whiteSpace:'nowrap' }}>+15% £{(dp*1.15).toFixed(2)}</span>
                                    </span>
                                  )
                                })()}
                              </div>
                            </div>
                            <div>
                              <label style={labelStyle}>WS Ex-Duty Price / btl</label>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <span style={{ fontFamily: 'DM Mono, monospace', fontSize: '12px', color: 'var(--muted)' }}>£</span>
                                <EditableCell value={ws || ''} type="number" step="0.01" min="0" placeholder="0.00" width="90px" style={{ border: '1px solid var(--border)', padding: '6px 8px', fontFamily: 'DM Mono, monospace', fontSize: '12px', background: 'var(--white)' }} onSave={v => updateWsPrice(s.wine_id, s.id, v)} />
                                {ws && (<span style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: 'var(--muted)' }}>→ DP £{wsDP}</span>)}
                              </div>
                              {wsDate && (<div style={{ fontSize: '10px', color: 'var(--muted)', fontFamily: 'DM Mono, monospace', marginTop: '4px' }}>Last updated: {wsDate}</div>)}
                              <button onClick={() => { const url = `https://www.wine-searcher.com/find/${encodeURIComponent((s.wines?.description || '') + ' ' + (s.wines?.vintage || ''))}`; window.open(url, '_blank') }} style={{ marginTop: '6px', background: 'none', border: '1px solid var(--border)', color: 'var(--muted)', padding: '4px 8px', fontFamily: 'DM Mono, monospace', fontSize: '9px', cursor: 'pointer', letterSpacing: '0.08em', textTransform: 'uppercase' }}>↗ Search WS</button>
                            </div>
                          </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Roster selection sticky bar */}
      {rosterSelectedCount > 0 && (
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: 'var(--ink)', zIndex: 200, boxShadow: '0 -4px 20px rgba(0,0,0,0.3)', borderRadius: '12px 12px 0 0', padding: '14px 28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
            <div>
              <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '13px', color: '#d4ad45' }}>{rosterSelectedCount} wine{rosterSelectedCount !== 1 ? 's' : ''} selected</div>
              <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: 'rgba(253,250,245,0.45)', marginTop: '2px' }}>Tick wines to add to the Master Roster for buyer assignment</div>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => setRosterSelected({})} style={{ background: 'none', border: '1px solid rgba(253,250,245,0.2)', color: 'rgba(253,250,245,0.5)', padding: '8px 14px', fontFamily: 'DM Mono, monospace', fontSize: '10px', cursor: 'pointer', borderRadius: '6px', letterSpacing: '0.06em' }}>Clear</button>
              <button onClick={openRosterModal} style={{ background: '#b8922a', color: '#1b070d', border: 'none', padding: '8px 20px', fontFamily: 'DM Mono, monospace', fontSize: '11px', cursor: 'pointer', borderRadius: '6px', letterSpacing: '0.08em', fontWeight: 500 }}>Add to Master Roster →</button>
            </div>
          </div>
        </div>
      )}


      {/* Roster modal */}
      {showRosterModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,15,10,0.75)', zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: 'var(--white)', width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', padding: '28px', borderRadius: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <div>
                <div style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '22px', fontWeight: 300, color: 'var(--ink)' }}>Add to Master Roster</div>
                <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '11px', color: 'var(--muted)', marginTop: '4px' }}>Set a sale price for each wine. Wines already on the roster will be updated.</div>
              </div>
              <button onClick={() => setShowRosterModal(false)} style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'var(--muted)', marginLeft: '16px' }}>×</button>
            </div>

            <div style={{ marginTop: '20px' }}>
              {rosterItems.map((item, idx) => {
                const dpVal = item.qty && item.salePrice ? null : null // just display info
                return (
                  <div key={item.studioId} style={{ borderBottom: idx < rosterItems.length - 1 ? '1px solid var(--border)' : 'none', padding: '14px 0' }}>
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: '200px' }}>
                        <div style={{ fontFamily: 'Cormorant Garamond, serif', fontSize: '16px', color: 'var(--ink)', lineHeight: 1.3 }}>{item.name}</div>
                        <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '10px', color: 'var(--muted)', marginTop: '2px' }}>
                          {item.vintage}{item.region ? ' · ' + item.region : ''}{item.colour ? ' · ' + item.colour : ''}
                          {item.alreadyOnRoster && <span style={{ marginLeft: '8px', color: '#2d6a4f', border: '1px solid rgba(45,106,79,0.3)', borderRadius: '3px', padding: '0 4px' }}>on roster</span>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <div>
                          <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '9px', color: 'var(--muted)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>Qty to offer</div>
                          <input type="number" min="1" value={item.qty}
                            onChange={e => updateRosterItem(item.studioId, 'qty', e.target.value)}
                            style={{ width: '72px', border: '1px solid var(--border)', borderRadius: '6px', padding: '7px 8px', fontFamily: 'DM Mono, monospace', fontSize: '13px', textAlign: 'center', outline: 'none' }} />
                        </div>
                        <div>
                          <div style={{ fontFamily: 'DM Mono, monospace', fontSize: '9px', color: 'var(--muted)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>Sale price / btl £ *</div>
                          <input type="number" step="0.01" value={item.salePrice} placeholder="0.00"
                            onChange={e => updateRosterItem(item.studioId, 'salePrice', e.target.value)}
                            style={{ width: '100px', border: `1.5px solid ${item.salePrice ? 'var(--border)' : 'var(--wine)'}`, borderRadius: '6px', padding: '7px 8px', fontFamily: 'DM Mono, monospace', fontSize: '13px', textAlign: 'right', outline: 'none' }} />
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowRosterModal(false)} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px 18px', fontFamily: 'DM Mono, monospace', fontSize: '11px', color: 'var(--muted)', cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveToRoster} disabled={rosterSaving}
                style={{ background: 'var(--wine)', color: 'var(--white)', border: 'none', borderRadius: '8px', padding: '10px 24px', fontFamily: 'DM Mono, monospace', fontSize: '11px', cursor: rosterSaving ? 'wait' : 'pointer', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                {rosterSaving ? 'Saving...' : `Add ${rosterItems.length} wine${rosterItems.length !== 1 ? 's' : ''} to roster`}
              </button>
            </div>
          </div>
        </div>
      )}

      {showScanModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(20,15,10,0.7)', zIndex:500, display:'flex', alignItems:'center', justifyContent:'center', padding:'20px' }}>
          <div style={{ background:'var(--white)', width:'100%', maxWidth:'560px', maxHeight:'90vh', overflowY:'auto', padding:'28px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:'20px' }}>
              <div style={{ fontFamily:'Cormorant Garamond, serif', fontSize:'22px', fontWeight:300 }}>Scan Bottle</div>
              <button onClick={() => setShowScanModal(false)} style={{ background:'none', border:'none', fontSize:'20px', cursor:'pointer', color:'var(--muted)' }}>×</button>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" onChange={handleScanFileSelect} style={{ display:'none' }} />
            <button onClick={() => fileInputRef.current?.click()} style={{ width:'100%', border:'2px dashed var(--border)', background:'var(--cream)', padding:'20px', fontFamily:'DM Mono, monospace', fontSize:'11px', cursor:'pointer', marginBottom:'12px', letterSpacing:'0.1em', color:'var(--muted)' }}>
              {scanFile ? `📷 ${scanFile.name}` : '📷 Take photo or choose image'}
            </button>
            {scanPreview && !scanDone && (
              <div style={{ marginBottom:'12px' }}>
                <img src={scanPreview} alt="Preview" style={{ width:'100%', maxHeight:'200px', objectFit:'contain', background:'#f0f0f0' }} />
                <button onClick={analyseLabel} disabled={scanAnalysing} style={{ width:'100%', marginTop:'8px', background:'var(--wine)', color:'var(--white)', border:'none', padding:'10px', fontFamily:'DM Mono, monospace', fontSize:'11px', cursor:scanAnalysing?'wait':'pointer', letterSpacing:'0.1em', textTransform:'uppercase' }}>
                  {scanAnalysing ? 'Analysing...' : 'Read Label'}
                </button>
              </div>
            )}
            {scanDone && (<div style={{ background:'var(--cream)', padding:'12px', marginBottom:'16px', fontSize:'11px', fontFamily:'DM Mono, monospace', color:'var(--muted)' }}>Detected: {[scanRaw?.vintage, scanRaw?.wine_name, scanRaw?.producer].filter(Boolean).join(' · ')}</div>)}
            {(scanDone || scanFile) && (
              <div>
                {scanWine ? (
                  <div style={{ background:'var(--cream)', padding:'10px 12px', marginBottom:'12px', fontSize:'12px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                    <div><div style={{ fontFamily:'Cormorant Garamond, serif', fontSize:'15px' }}>{scanWine.description}</div><div style={{ fontSize:'10px', color:'var(--muted)', marginTop:'2px' }}>{scanWine.vintage} · {scanWine.region}</div></div>
                    <button onClick={() => { setScanWine(null); setScanMatch(null) }} style={{ background:'none', border:'none', color:'var(--muted)', fontSize:'16px', cursor:'pointer' }}>×</button>
                  </div>
                ) : (
                  <div style={{ marginBottom:'12px' }}>
                    <label style={labelStyle}>Search inventory</label>
                    <input value={scanSearch} onChange={e => scanSearchWines(e.target.value)} placeholder="Search wines..." style={inputStyle} />
                    {scanSearchResults.length > 0 && (
                      <div style={{ border:'1px solid var(--border)', background:'var(--white)', maxHeight:'160px', overflowY:'auto' }}>
                        {scanSearchResults.map(w => (<button key={w.id} onClick={() => selectScanWine(w)} style={{ display:'block', width:'100%', textAlign:'left', padding:'8px 12px', background:'none', border:'none', cursor:'pointer', borderBottom:'1px solid var(--border)', fontFamily:'Cormorant Garamond, serif', fontSize:'14px' }}>{w.description} <span style={{ color:'var(--muted)', fontSize:'11px' }}>{w.vintage}</span></button>))}
                      </div>
                    )}
                  </div>
                )}
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px', marginBottom:'12px' }}>
                  <div><label style={labelStyle}>Qty</label><input type="number" min="1" value={scanQty} onChange={e => setScanQty(parseInt(e.target.value)||1)} style={inputStyle} /></div>
                  <div><label style={labelStyle}>Date Added</label><input type="date" value={scanDate} onChange={e => setScanDate(e.target.value)} style={inputStyle} /></div>
                  <div><label style={labelStyle}>Bottle Size</label><select value={scanBottleSize} onChange={e => setScanBottleSize(e.target.value)} style={inputStyle}><option value="37.5">37.5cl Half</option><option value="75">75cl Bottle</option><option value="150">150cl Magnum</option><option value="300">300cl Double Magnum</option></select></div>
                  <div><label style={labelStyle}>Sale Price £</label><input type="number" step="0.01" value={scanSalePrice} onChange={e => setScanSalePrice(e.target.value)} placeholder="0.00" style={inputStyle} /></div>
                </div>
                <div style={{ gridColumn:'1 / -1', display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px', background:'rgba(107,30,46,0.03)', border:'1px solid rgba(107,30,46,0.15)', padding:'12px', marginBottom:'12px' }}>
                  <div>
                    <label style={labelStyle}>IB Price / btl £ <span style={{ color:'var(--muted)', textTransform:'none', letterSpacing:0 }}>(ex-duty)</span></label>
                    <input type="number" step="0.01" value={scanIBPrice} onChange={e => setScanIBPrice(e.target.value)} placeholder="0.00" style={{ ...inputStyle, fontFamily:'DM Mono, monospace', fontWeight:600 }} />
                  </div>
                  <div>
                    <label style={labelStyle}>DP Price / btl £ <span style={{ color:'var(--muted)', textTransform:'none', letterSpacing:0 }}>(back-calculates IB)</span></label>
                    <input type="number" step="0.01" placeholder="0.00"
                      value={scanIBPrice ? ((parseFloat(scanIBPrice) + dutyForSize(scanBottleSize)) * 1.2).toFixed(2) : ''}
                      onChange={e => {
                        const dp = parseFloat(e.target.value)
                        if (!isNaN(dp) && dp > 0) { setScanIBPrice(((dp / 1.2) - dutyForSize(scanBottleSize)).toFixed(2)) }
                        else { setScanIBPrice('') }
                      }}
                      style={{ ...inputStyle, fontFamily:'DM Mono, monospace', fontWeight:600, color:'var(--wine)', border:'2px solid rgba(107,30,46,0.3)', background:'rgba(107,30,46,0.03)' }} />
                  </div>
                  {scanIBPrice && parseFloat(scanIBPrice) > 0 && (
                    <div style={{ gridColumn:'1/-1', fontFamily:'DM Mono, monospace', fontSize:'10px', color:'var(--muted)' }}>
                      IB £{parseFloat(scanIBPrice).toFixed(2)} → DP £{((parseFloat(scanIBPrice) + dutyForSize(scanBottleSize)) * 1.2).toFixed(2)}
                      {isMagnum(scanBottleSize) ? ' (magnum · £6 duty)' : ' (75cl · £3 duty)'}
                    </div>
                  )}
                </div>
                <div style={{ marginBottom: '12px' }}>
                  <label style={labelStyle}>Colour{scanWine && !scanWine.colour ? <span style={{ color: 'var(--wine)', fontWeight: 400, letterSpacing: 0, textTransform: 'none' }}> — not set on record</span> : ''}</label>
                  <select value={scanColour} onChange={e => setScanColour(e.target.value)} style={{ ...inputStyle, border: scanColour ? '1px solid var(--border)' : '2px solid rgba(107,30,46,0.3)' }}>
                    <option value="">Select colour...</option>
                    {COLOURS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div style={{ marginBottom:'12px' }}>
                  <label style={labelStyle}>Notes</label>
                  <input value={scanNotes} onChange={e => setScanNotes(e.target.value)} placeholder="Optional note" style={inputStyle} />
                </div>
                <button onClick={saveScanEntry} disabled={scanSaving} style={{ width:'100%', background:'var(--wine)', color:'var(--white)', border:'none', padding:'12px', fontFamily:'DM Mono, monospace', fontSize:'11px', cursor:scanSaving?'wait':'pointer', letterSpacing:'0.12em', textTransform:'uppercase' }}>
                  {scanSaving ? 'Saving...' : 'Add to Studio'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {showAddModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(20,15,10,0.7)', zIndex:500, display:'flex', alignItems:'center', justifyContent:'center', padding:'20px' }}>
          <div style={{ background:'var(--white)', width:'100%', maxWidth:'600px', maxHeight:'90vh', overflowY:'auto', padding:'28px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:'20px' }}>
              <div style={{ fontFamily:'Cormorant Garamond, serif', fontSize:'22px', fontWeight:300 }}>Add Wine to Studio</div>
              <button onClick={() => setShowAddModal(false)} style={{ background:'none', border:'none', fontSize:'20px', cursor:'pointer', color:'var(--muted)' }}>×</button>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'14px', marginBottom:'14px' }}>
              <div style={{ gridColumn:'1 / -1' }}><label style={labelStyle}>Wine Name *</label><input value={addDescription} onChange={e => updateAddField('addDescription',e.target.value)} placeholder="e.g. Gevrey-Chambertin, Joseph Roty" style={inputStyle} /></div>
              <div><label style={labelStyle}>Producer / Maker</label><input value={addProducer} onChange={e => updateAddField('addProducer',e.target.value)} placeholder="e.g. Joseph Roty" style={inputStyle} /></div>
              <div><label style={labelStyle}>Vintage</label><input value={addVintage} onChange={e => updateAddField('addVintage',e.target.value)} placeholder="e.g. 2019" style={inputStyle} /></div>
              <div><label style={labelStyle}>Colour</label><select value={addColour} onChange={e => updateAddField('addColour',e.target.value)} style={inputStyle}><option value="">Select...</option>{COLOURS.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
              <div><label style={labelStyle}>Bottle Size</label><select value={addBottleSize} onChange={e => updateAddField('addBottleSize',e.target.value)} style={inputStyle}><option value="37.5">37.5cl Half</option><option value="75">75cl Bottle</option><option value="150">150cl Magnum</option><option value="300">300cl Double Magnum</option></select></div>
              <div><label style={labelStyle}>Region</label><input value={addRegion} onChange={e => updateAddField('addRegion',e.target.value)} placeholder="e.g. Burgundy" style={inputStyle} /></div>
              <div><label style={labelStyle}>Country</label><input value={addCountry} onChange={e => updateAddField('addCountry',e.target.value)} placeholder="e.g. France" style={inputStyle} /></div>
              <div><label style={labelStyle}>Quantity</label><input type="number" min="1" value={addQuantity} onChange={e => updateAddField('addQuantity',parseInt(e.target.value)||1)} style={inputStyle} /></div>
              <div><label style={labelStyle}>IB Price / btl £</label><input type="number" step="0.01" value={addIBPrice} onChange={e => updateAddField('addIBPrice',e.target.value)} placeholder="0.00" style={inputStyle} /></div>
              <div><label style={labelStyle}>Sale Price £</label><input type="number" step="0.01" value={addSalePrice} onChange={e => updateAddField('addSalePrice',e.target.value)} placeholder="0.00" style={inputStyle} /></div>
              <div><label style={labelStyle}>WS Ex-Duty Price / btl £</label><input type="number" step="0.01" value={addWsPrice} onChange={e => updateAddField('addWsPrice',e.target.value)} placeholder="0.00" style={inputStyle} /></div>
              <div style={{ gridColumn:'1 / -1' }}><label style={labelStyle}>Notes</label><input value={addNotes} onChange={e => updateAddField('addNotes',e.target.value)} placeholder="Optional delivery note" style={inputStyle} /></div>
              {addWineId && (<div style={{ gridColumn:'1 / -1' }}><label style={labelStyle}>Wine ID (auto-generated)</label><div style={{ fontFamily:'DM Mono, monospace', fontSize:'11px', color:'var(--muted)', padding:'6px 0' }}>{addWineId}</div></div>)}
            </div>
            {addIBPrice && (<div style={{ padding:'10px 14px', background:'var(--cream)', fontSize:'11px', fontFamily:'DM Mono, monospace', color:'var(--muted)', marginBottom:'14px' }}>DP = £{((parseFloat(addIBPrice) + dutyForSize(addBottleSize)) * 1.2).toFixed(2)}</div>)}
            <button onClick={saveNewWine} disabled={addSaving} style={{ width:'100%', background:'var(--wine)', color:'var(--white)', border:'none', padding:'12px', fontFamily:'DM Mono, monospace', fontSize:'11px', cursor:addSaving?'wait':'pointer', letterSpacing:'0.12em', textTransform:'uppercase' }}>
              {addSaving ? 'Saving...' : 'Add to Studio'}
            </button>
          </div>
        </div>
      )}
      {detail && <WineDetailPanel wine={detail.wine} studio={detail.studio} onClose={() => setDetail(null)} />}
    </div>
  )
}
