// Shared pull list pieces, used by the single-box Pull List and the Combined Pull List
// on the Boxes page. Change the look here and both documents follow.

export const PULL_LIST_CSS = `@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=DM+Mono:wght@400;500&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Cormorant Garamond',serif;color:#1a1008;background:#fff;padding:40px 44px;font-variant-ligatures:none}
@media print{body{padding:24px 28px;font-size:12pt} @page{margin:0.8cm}}
table{width:100%;border-collapse:collapse}`

export function pullListSizeBadge(size) {
  if (!size) return '75cl'
  const s = String(size)
  if (s === '150' || s.toLowerCase().includes('magnum')) return '150cl'
  if (s === '37.5') return '37.5cl'
  if (s === '300') return '300cl'
  if (s === '75') return '75cl'
  return s + 'cl'
}

// Split "Wine name, Producer" at the first comma.
export function splitDescription(description) {
  const fd = description || ''
  const ci = fd.indexOf(',')
  return { wine: ci > -1 ? fd.slice(0, ci).trim() : fd, producer: ci > -1 ? fd.slice(ci + 1).trim() : '' }
}

// Notes block: producer note first, women in wine second, then JB Tasting Notes.
function notesHtml(item) {
  const noteText = item.tasting_note || item.buyer_note
  const parts = []
  if (item.wine_producer_note) parts.push(`<div style="font-family:'Cormorant Garamond',serif;font-size:13px;font-style:italic;color:#3a2a1a;line-height:1.65;margin-top:8px;">${item.wine_producer_note}</div>`)
  if (item.women_note) parts.push(`<div style="font-family:'Cormorant Garamond',serif;font-size:14px;font-style:italic;color:#9b3a4a;line-height:1.65;margin-top:6px;">&#9792; ${item.women_note}</div>`)
  if (noteText) parts.push(`<div style="font-family:'Cormorant Garamond',serif;font-size:14px;color:#1a1008;line-height:1.65;margin-top:6px;"><span style="font-family:'DM Mono',monospace;font-size:9px;letter-spacing:0.12em;text-transform:uppercase;font-style:normal;color:#6b4a2a;vertical-align:middle;">JB Tasting Notes: </span><span style="font-style:italic;">${noteText}</span></div>`)
  return parts.join('')
}

// One wine row. Pass dotColour to show the colour dot (single-box list); omit it for
// the combined list, which has no dot and no indent.
export function pullListRowHtml(item, dotColour) {
  const { wine: wp, producer: pp } = splitDescription(item.wine_description)
  const qty = item.quantity || 1
  const meta = [qty + (qty === 1 ? ' bottle' : ' bottles'), item.wine_vintage, pullListSizeBadge(item.wine_bottle_size)].filter(Boolean).join(' · ')
  const price = item.sale_price ? `£${parseFloat(item.sale_price).toFixed(2)}` : ''
  const notes = notesHtml(item)
  const indent = dotColour ? 'padding-left:15px;' : ''
  const nameSpan = `<span style="font-family:'Cormorant Garamond',serif;font-size:20px;font-weight:500;color:#1a1008;line-height:1.2;">${wp}</span>`
  const nameBlock = dotColour
    ? `<div style="display:flex;align-items:center;gap:8px;">
            <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${dotColour};flex-shrink:0;"></span>
            ${nameSpan}
          </div>`
    : `<div style="font-family:'Cormorant Garamond',serif;font-size:20px;font-weight:500;color:#1a1008;line-height:1.2;">${wp}</div>`
  return `<tr>
        <td style="padding:18px 16px 18px 0;border-bottom:1px solid #e0d8cc;vertical-align:top;">
          ${nameBlock}
          ${pp ? `<div style="font-family:'Cormorant Garamond',serif;font-size:15px;color:#1a1008;margin-top:3px;${indent}">${pp}</div>` : ''}
          <div style="font-family:'Cormorant Garamond',serif;font-size:14px;color:#6b4a2a;margin-top:4px;${indent}">${meta}</div>
          ${notes ? `<div${indent ? ` style="${indent}"` : ''}>${notes}</div>` : ''}
        </td>
        <td style="padding:18px 0 18px 16px;border-bottom:1px solid #e0d8cc;vertical-align:top;text-align:right;width:80px;white-space:nowrap;">
          ${price ? `<div style="font-family:'Cormorant Garamond',serif;font-size:20px;font-weight:600;color:#6b1e2e;line-height:1;">${price}</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:13px;color:#6b4a2a;margin-top:2px;">per bottle</div>` : ''}
        </td>
      </tr>`
}
