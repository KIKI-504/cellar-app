// Shared print helpers. One place for the mechanics so every page prints the same way.

// Print an HTML document through a hidden iframe. onload is attached BEFORE the
// document is written (attaching it afterwards can miss the event and print blank).
export function printHtml(html, onDone) {
  // iPhone and iPad cannot print from a hidden frame (nothing happens, above all in the
  // home-screen app), so open the document in its own tab there, the same way Studio
  // labels do, and print from the share menu.
  if (isAppleTouch()) { openHtmlTab(html); if (onDone) onDone(); return }
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;border:none;opacity:0;pointer-events:none;'
  document.body.appendChild(iframe)
  iframe.onload = () => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    setTimeout(() => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe)
      if (onDone) onDone()
    }, 3000)
  }
  iframe.contentDocument.open()
  iframe.contentDocument.write(html)
  iframe.contentDocument.close()
}

// Open an HTML document in a new tab via a blob URL and a hidden anchor.
// Used where window.open is blocked by Safari's popup policy (Studio labels).
export function openHtmlTab(html) {
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function isAppleTouch() {
  if (typeof navigator === 'undefined') return false
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
