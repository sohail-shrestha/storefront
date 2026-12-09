/**
 * Nitro server route — dynamic sitemap.xml per tenant.
 * Includes home, category, and product pages.
 */
interface Category {
  slug: string
}

interface ProductItem {
  slug: string
  updatedAt?: string
}

interface ProductListResponse {
  items: ProductItem[]
  total: number
  totalPages: number
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function urlEntry(loc: string, lastmod?: string, changefreq = 'weekly'): string {
  return [
    '  <url>',
    `    <loc>${escapeXml(loc)}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : '',
    `    <changefreq>${changefreq}</changefreq>`,
    '  </url>',
  ]
    .filter(Boolean)
    .join('\n')
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Content-Type', 'application/xml')

  const config = useRuntimeConfig(event)
  const baseUrl = getRequestURL(event).origin
  const apiBase = String(config.apiBaseUrl)

  // Get tenant slug from resolved context (set by middleware)
  const tenant = event.context['tenant'] as { slug: string } | undefined
  if (!tenant) {
    setResponseStatus(event, 404)
    return '<?xml version="1.0" encoding="UTF-8"?><urlset/>'
  }

  const fetchOpts = { headers: { 'X-Tenant-Slug': tenant.slug } }

  const urls: string[] = [`  <!-- Generated at ${new Date().toISOString()} -->`]

  // Home page
  urls.push(urlEntry(baseUrl + '/', undefined, 'daily'))

  try {
    // Categories
    const categories = await $fetch<Category[]>(`${apiBase}/sf/categories`, fetchOpts)
    for (const cat of categories) {
      urls.push(
        urlEntry(`${baseUrl}/category/${encodeURIComponent(cat.slug)}`, undefined, 'weekly'),
      )
    }

    // Products — paginate through all
    let page = 1
    let totalPages = 1
    while (page <= totalPages) {
      const result = await $fetch<ProductListResponse>(
        `${apiBase}/sf/products?page=${page}&limit=100&sort=newest`,
        fetchOpts,
      )
      totalPages = result.totalPages
      for (const product of result.items) {
        const lastmod = product.updatedAt ? product.updatedAt.slice(0, 10) : undefined
        urls.push(urlEntry(`${baseUrl}/product/${encodeURIComponent(product.slug)}`, lastmod))
      }
      page++
      if (page > 50) break // safety cap
    }
  } catch {
    // Return partial sitemap on API errors
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
  ].join('\n')
})
