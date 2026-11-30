// Munbyn 4x6in thermal labels. Every label Cellar prints for a BOX lives here.
//
//   boxContentsLabelHtml  - customer box: who it is for, the wines and the quantities. No prices.
//   storageBoxLabelHtml   - a box kept in the Studio: wine, size, source, duty paid, WS average.
//   addressLabelHtml      - client address label.
//
// House rules: pure black only (thermal), Cormorant Garamond for content with lining
// numerals, DM Mono for small uppercase labels. Content is anchored to the TOP of the
// label with no top margin, because the printer adds its own, and is shrunk to fit.

import { splitDescription } from './pull-list'

const FROM_LINE = 'Belle Année Wines'
const FROM_ADDRESS = '25 Hillgate Street, London W8 7SP'

const FONTS = `@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=DM+Mono:wght@500&display=swap');`

const BASE_CSS = `${FONTS}
@page{size:4in 6in;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:4in;height:6in;background:#fff;color:#000;overflow:hidden}
body{font-family:'Cormorant Garamond',serif;font-variant-ligatures:none;font-variant-numeric:lining-nums;font-feature-settings:'lnum' 1}
.label{width:calc(4in / 0.86);zoom:0.86;padding:0.07in 0.3in 0;display:flex;flex-direction:column}
.mono{font-family:'DM Mono',monospace;font-weight:500;text-transform:uppercase}
.brand{font-weight:700;font-size:13.5pt;letter-spacing:0.24em;text-transform:uppercase;text-align:center;padding-bottom:8pt;border-bottom:2.25pt solid #000}
.foot{font-family:'DM Mono',monospace;font-weight:500;font-size:7.2pt;letter-spacing:0.08em;text-transform:uppercase;text-align:center;line-height:1.55}`

// Shrinks the label until everything sits in the top 4.5in of the page, so long
// boxes still fit on one label. Runs inside the label document before it prints.
const FIT_SCRIPT = `<script>
function fitLabel(){var l=document.querySelector('.label');if(!l)return;var z=0.86;var max=4.6*96;
while(z>0.4&&l.getBoundingClientRect().height>max){z-=0.02;l.style.zoom=z;l.style.width='calc(4in / '+z+')'}}
window.addEventListener('load',fitLabel);if(document.fonts&&document.fonts.ready){document.fonts.ready.then(fitLabel)}
</script>`

function esc(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function typographic(v) {
  return String(v || '').replace(/(^|[\s(])'/g, '$1‘').replace(/'/g, '’').replace(/(^|[\s(])"/g, '$1‘').replace(/"/g, '’')
}

function isMagnumSize(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  return s === '150' || s === '150cl' || s === '1500' || s === '1500ml' || s.includes('magnum')
}
function isDoubleMagnumSize(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  return s === '300' || s === '300cl' || s === '3000' || s === '3000ml' || s.includes('double')
}
function isHalfSize(size) {
  const s = String(size || '').toLowerCase().replace(/\s/g, '')
  return s === '37.5' || s === '37.5cl' || s === '375' || s === '375ml' || s.includes('half')
}
export function labelSizeText(size) {
  if (isDoubleMagnumSize(size)) return '300cl'
  if (isMagnumSize(size)) return '150cl'
  if (isHalfSize(size)) return '37.5cl'
  return '75cl'
}
function sizeWord(size) {
  if (isDoubleMagnumSize(size)) return 'DOUBLE MAGNUM'
  if (isMagnumSize(size)) return 'MAGNUM'
  if (isHalfSize(size)) return 'HALF BOTTLE'
  return ''
}
function dutyFor(size) { return isDoubleMagnumSize(size) ? 12 : isMagnumSize(size) ? 6 : 3 }

function longDate(d) {
  return (d || new Date()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// ───────────────────────────────────────────────────────── customer box label
// box: { buyer_name }   items: box_items rows (wine_description, wine_vintage,
// wine_bottle_size, wine_colour, wine_region, quantity)
export function boxContentsLabelHtml(box, items, date) {
  const name = String(box?.buyer_name || '').trim()
  const words = name.split(/\s+/).filter(Boolean)
  const last = words.length > 1 ? words[words.length - 1] : ''
  const first = words.length > 1 ? words.slice(0, -1).join(' ') : name

  const total = items.reduce((s, i) => s + (i.quantity || 1), 0)
  const uniq = (arr) => [...new Set(arr.map(v => String(v || '').trim()).filter(Boolean))]
  const colours = uniq(items.map(i => i.wine_colour))
  const regions = uniq(items.map(i => i.wine_region))
  const sizes = uniq(items.map(i => labelSizeText(i.wine_bottle_size)))
  const what = [colours.length === 1 ? colours[0] : '', regions.length === 1 ? regions[0] : ''].filter(Boolean).join(' ')
  const right = [what, sizes.length === 1 ? sizes[0] : 'Mixed sizes'].filter(Boolean).join(' · ')

  const rows = items.map(i => {
    const { wine, producer } = splitDescription(i.wine_description)
    let prod = producer
    const region = String(i.wine_region || '').trim()
    if (region && prod.toLowerCase().endsWith(', ' + region.toLowerCase())) prod = prod.slice(0, -(region.length + 2)).trim()
    const big = sizeWord(i.wine_bottle_size)
    return `<div class="item"><div class="qty">${i.quantity || 1}<span class="x">×</span></div>
      <div class="txt"><div class="wine">${esc(typographic(wine))}</div>
      <div class="prod">${esc(typographic(prod))}${i.wine_vintage ? ` <span class="vint">${esc(i.wine_vintage)}</span>` : ''}${big ? ` <span class="vint">· ${big}</span>` : ''}</div></div></div>`
  }).join('')

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Box label - ${esc(name)}</title><style>${BASE_CSS}
.for{font-family:'DM Mono',monospace;font-weight:500;font-size:9pt;letter-spacing:0.3em;text-transform:uppercase;margin-top:15pt}
.first{font-weight:600;font-size:30pt;line-height:1;margin-top:5pt}
.last{font-weight:700;font-size:46pt;line-height:0.98;letter-spacing:0.03em;text-transform:uppercase}
.summary{margin-top:14pt;padding:6.5pt 0 6pt;border-top:2.25pt solid #000;border-bottom:1pt solid #000;font-family:'DM Mono',monospace;font-weight:500;font-size:9.5pt;letter-spacing:0.12em;text-transform:uppercase;display:flex;justify-content:space-between;gap:10pt}
.items{margin-bottom:9pt}
.item{display:flex;align-items:flex-start;padding:9.5pt 0 8.5pt;border-bottom:1pt solid #000}
.qty{width:0.52in;flex-shrink:0;font-weight:700;font-size:31pt;line-height:0.9;white-space:nowrap}
.qty .x{font-size:17pt;font-weight:700;margin-left:2pt;position:relative;top:-4.5pt}
.wine{font-weight:700;font-size:15.5pt;line-height:1.1}
.prod{font-weight:600;font-size:13.5pt;line-height:1.2;margin-top:2pt}
.vint{font-weight:700;margin-left:5pt}
.many .first{font-size:20pt}.many .last{font-size:30pt}.many .for{margin-top:9pt}.many .summary{margin-top:8pt}
.many .item{padding:5pt 0 4pt}.many .qty{font-size:19pt;width:0.4in}.many .qty .x{font-size:11pt;top:-2.5pt}
.many .wine{font-size:13pt}.many .prod{font-size:11.5pt;margin-top:1pt}
</style></head><body>
<div class="label${items.length > 5 ? ' many' : ''}">
  <div class="brand">Belle Année Wines</div>
  <div class="for">For</div>
  ${last ? `<div class="first">${esc(first)}</div><div class="last">${esc(last)}</div>` : `<div class="last">${esc(first)}</div>`}
  <div class="summary"><span>${total} bottle${total === 1 ? '' : 's'}</span><span>${esc(right)}</span></div>
  <div class="items">${rows}</div>
  <div class="foot">Packed ${longDate(date)} · ${FROM_LINE}<br>${FROM_ADDRESS}</div>
</div>${FIT_SCRIPT}
</body></html>`
}

// ───────────────────────────────────────────────────────── studio storage box label
// s: a studio row with its joined wines record (select '*, wines(*)').
// Shows at a glance: what the wine is, bottle size, who it came from, duty paid
// cost and the Wine Searcher average (duty paid).
export function storageBoxLabelHtml(s, date) {
  const w = s.wines || {}
  const { wine, producer } = splitDescription(w.description || s.unlinked_description || '')
  const vintage = w.vintage || s.unlinked_vintage || ''
  const size = s.bottle_size || '75'
  const duty = dutyFor(size)
  const dp = s.dp_price ? parseFloat(s.dp_price)
    : w.purchase_price_per_bottle ? (parseFloat(w.purchase_price_per_bottle) + duty) * 1.2 : null
  const ws = w.ws_lowest_per_bottle ? parseFloat(w.ws_lowest_per_bottle) : null
  const wsDP = ws ? (ws + duty) * 1.2 : null
  const wsDate = w.ws_price_date
    ? new Date(w.ws_price_date + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
  const source = w.source && w.source !== 'Manual' ? w.source : ''
  const big = sizeWord(size)
  const money = (n) => (n == null ? '—' : '£' + n.toFixed(2))
  const ref = s.source_id || w.source_id || ''

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Studio box label</title><style>${BASE_CSS}
.banner{margin-top:10pt;border:2.25pt solid #000;text-align:center;font-weight:700;font-size:20pt;letter-spacing:0.2em;padding:3pt 0 2pt}
.vintage{font-weight:700;font-size:40pt;line-height:1;margin-top:12pt}
.wine{font-weight:700;font-size:24pt;line-height:1.05;margin-top:3pt}
.prod{font-weight:600;font-size:18pt;line-height:1.15;margin-top:4pt}
.facts{margin-top:14pt;border-top:2.25pt solid #000}
.row{display:flex;border-bottom:1pt solid #000}
.cell{flex:1;padding:8pt 0 7pt}
.cell + .cell{border-left:1pt solid #000;padding-left:10pt}
.k{font-family:'DM Mono',monospace;font-weight:500;font-size:8.5pt;letter-spacing:0.2em;text-transform:uppercase}
.v{font-weight:700;font-size:23pt;line-height:1.05;margin-top:3pt}
.v.money{font-size:30pt}
.sub{font-family:'DM Mono',monospace;font-weight:500;font-size:7.5pt;letter-spacing:0.08em;text-transform:uppercase;margin-top:2pt}
.blank{display:inline-block;width:1.3in;border-bottom:1.5pt solid #000;height:20pt}
.foot{margin-top:9pt}
</style></head><body>
<div class="label">
  <div class="brand">Belle Année Wines · Studio</div>
  ${big ? `<div class="banner">${big}</div>` : ''}
  ${vintage ? `<div class="vintage">${esc(vintage)}</div>` : ''}
  <div class="wine">${esc(typographic(wine))}</div>
  ${producer ? `<div class="prod">${esc(typographic(producer))}</div>` : ''}
  <div class="facts">
    <div class="row">
      <div class="cell"><div class="k">Size</div><div class="v">${labelSizeText(size)}</div></div>
      <div class="cell"><div class="k">From</div><div class="v">${source ? esc(source) : '<span class="blank"></span>'}</div></div>
    </div>
    <div class="row">
      <div class="cell"><div class="k">Duty paid</div><div class="v money">${money(dp)}</div></div>
      <div class="cell"><div class="k">WS average</div><div class="v money">${money(wsDP)}</div>${wsDate ? `<div class="sub">${wsDate}</div>` : ''}</div>
    </div>
  </div>
  <div class="foot">${ref ? esc(ref) + ' · ' : ''}Printed ${longDate(date)}</div>
</div>${FIT_SCRIPT}
</body></html>`
}

// ───────────────────────────────────────────────────────── client address label
// Unchanged from the version that lived on the Boxes page.
export function addressLabelHtml(contact) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
  <style>@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&display=swap');*{box-sizing:border-box;margin:0;padding:0}@page{size:101.6mm 152.4mm;margin:0}body{width:101.6mm;height:152.4mm;display:flex;align-items:center;justify-content:center;font-family:'DM Mono',monospace;background:#fff}.label{width:88mm;padding:0;display:flex;flex-direction:column;gap:8px}.name{font-size:22px;font-weight:500;color:#1a1008;letter-spacing:0.02em;line-height:1.2;border-bottom:1.5px solid #1a1008;padding-bottom:8px}.field{font-size:13px;color:#3a2a1a;line-height:1.6}.address{font-size:13px;color:#3a2a1a;line-height:1.7;white-space:pre-line}.from{margin-top:16px;padding-top:12px;border-top:1px solid #c8b89a;font-size:10px;color:#7a6652;letter-spacing:0.1em;text-transform:uppercase}</style></head><body>
  <div class="label"><div class="name">${contact.name}</div>${contact.address ? `<div class="address">${contact.address.replace(/,\s*/g, '\n')}</div>` : ''}${contact.phone ? `<div class="field">${contact.phone}</div>` : ''}${contact.email ? `<div class="field">${contact.email}</div>` : ''}<div class="from">Belle Annee Wines · 25 Hillgate Street, London W8 7SP</div></div></body></html>`
}
