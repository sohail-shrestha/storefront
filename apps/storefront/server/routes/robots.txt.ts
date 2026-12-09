/**
 * Nitro server route — dynamic robots.txt per tenant.
 * Disallows crawling of cart, account, and checkout pages.
 */
export default defineEventHandler((event) => {
  setHeader(event, 'Content-Type', 'text/plain')
  const baseUrl = getRequestURL(event).origin

  return [
    'User-agent: *',
    'Disallow: /cart',
    'Disallow: /account',
    'Disallow: /checkout',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join('\n')
})
