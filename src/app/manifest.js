export default function manifest() {
  return {
    name: 'FamilyDoc',
    short_name: 'FamilyDoc',
    description: 'Your family health companion',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: '#f3f9fa',
    theme_color: '#0891b2',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
