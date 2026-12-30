/**
 * Proves to Google Search Console who owns this site. It must stay here for as long as Google's
 * branding check relies on it. A function rather than a file in public/, because Cloudflare Pages
 * redirects addresses ending in .html and Google wants the answer at exactly this one.
 */
export const onRequestGet = () =>
  new Response('google-site-verification: google1a94584f7f720fdb.html', { headers: { 'content-type': 'text/html; charset=utf-8' } })
