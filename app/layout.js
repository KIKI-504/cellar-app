import './globals.css'

export const metadata = {
  title: 'Cellar',
  description: 'Wine portfolio management',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Cellar" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <meta name="theme-color" content="#140f0a" />
      </head>
      <body>
        {children}
        <script dangerouslySetInnerHTML={{ __html: `
          // iPhone/iPad zoom the whole page in when a small text field is tapped, which
          // makes everything jump about. Capping the scale stops that; pinch zoom still works.
          if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
            // No viewport-fit=cover: that slides the page under the phone's status bar and hides the nav bar.
            document.querySelectorAll('meta[name=viewport]').forEach(function(vp) {
              vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1');
            });
          }
          if ('serviceWorker' in navigator) {
            window.addEventListener('load', function() {
              navigator.serviceWorker.register('/sw.js').catch(function(err) {
                console.warn('SW registration failed:', err);
              });
            });
          }
        `}} />
      </body>
    </html>
  )
}
