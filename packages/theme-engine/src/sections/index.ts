import { z } from 'zod'

// ---------------------------------------------------------------------------
// Individual section schemas
// ---------------------------------------------------------------------------

export const heroSectionSchema = z.object({
  type: z.literal('hero'),
  id: z.string(),
  heading: z.string().default('Welcome to our store'),
  subheading: z.string().default(''),
  ctaText: z.string().default('Shop now'),
  ctaUrl: z.string().default('/search'),
  imageKey: z.string().nullable().default(null),
  layout: z.enum(['centered', 'left', 'right']).default('centered'),
  overlay: z.boolean().default(true),
})

export const featuredProductsSectionSchema = z.object({
  type: z.literal('featured_products'),
  id: z.string(),
  heading: z.string().default('Featured Products'),
  productIds: z.array(z.string()).default([]),
  limit: z.number().int().min(1).max(12).default(4),
})

export const categoryGridSectionSchema = z.object({
  type: z.literal('category_grid'),
  id: z.string(),
  heading: z.string().default('Shop by Category'),
  categoryIds: z.array(z.string()).default([]),
  columns: z.number().int().min(2).max(5).default(3),
})

export const bannerSectionSchema = z.object({
  type: z.literal('banner'),
  id: z.string(),
  text: z.string().default(''),
  ctaText: z.string().default(''),
  ctaUrl: z.string().default(''),
  backgroundColor: z.string().default('#1a73e8'),
  textColor: z.string().default('#ffffff'),
})

export const imageTextSectionSchema = z.object({
  type: z.literal('image_text'),
  id: z.string(),
  heading: z.string().default(''),
  body: z.string().default(''),
  imageKey: z.string().nullable().default(null),
  imagePosition: z.enum(['left', 'right']).default('left'),
  ctaText: z.string().default(''),
  ctaUrl: z.string().default(''),
})

export const testimonialsSectionSchema = z.object({
  type: z.literal('testimonials'),
  id: z.string(),
  heading: z.string().default('What our customers say'),
  items: z
    .array(
      z.object({
        id: z.string(),
        author: z.string(),
        role: z.string().default(''),
        quote: z.string(),
        rating: z.number().int().min(1).max(5).default(5),
      }),
    )
    .default([]),
})

export const richTextSectionSchema = z.object({
  type: z.literal('rich_text'),
  id: z.string(),
  content: z.string().default(''),
})

export const newsletterSectionSchema = z.object({
  type: z.literal('newsletter'),
  id: z.string(),
  heading: z.string().default('Stay in the loop'),
  subheading: z.string().default('Subscribe to our newsletter for the latest updates.'),
  buttonText: z.string().default('Subscribe'),
})

// ---------------------------------------------------------------------------
// Union type for any section
// ---------------------------------------------------------------------------

export const anySectionSchema = z.discriminatedUnion('type', [
  heroSectionSchema,
  featuredProductsSectionSchema,
  categoryGridSectionSchema,
  bannerSectionSchema,
  imageTextSectionSchema,
  testimonialsSectionSchema,
  richTextSectionSchema,
  newsletterSectionSchema,
])

export type AnySection = z.infer<typeof anySectionSchema>
export type HeroSection = z.infer<typeof heroSectionSchema>
export type FeaturedProductsSection = z.infer<typeof featuredProductsSectionSchema>
export type CategoryGridSection = z.infer<typeof categoryGridSectionSchema>
export type BannerSection = z.infer<typeof bannerSectionSchema>
export type ImageTextSection = z.infer<typeof imageTextSectionSchema>
export type TestimonialsSection = z.infer<typeof testimonialsSectionSchema>
export type RichTextSection = z.infer<typeof richTextSectionSchema>
export type NewsletterSection = z.infer<typeof newsletterSectionSchema>

// ---------------------------------------------------------------------------
// Section type registry (used by admin editor form builder)
// ---------------------------------------------------------------------------

export const SECTION_TYPES = [
  'hero',
  'featured_products',
  'category_grid',
  'banner',
  'image_text',
  'testimonials',
  'rich_text',
  'newsletter',
] as const

export type SectionType = (typeof SECTION_TYPES)[number]

export const SECTION_LABELS: Record<SectionType, string> = {
  hero: 'Hero Banner',
  featured_products: 'Featured Products',
  category_grid: 'Category Grid',
  banner: 'Announcement Banner',
  image_text: 'Image + Text',
  testimonials: 'Testimonials',
  rich_text: 'Rich Text',
  newsletter: 'Newsletter Signup',
}

// ---------------------------------------------------------------------------
// Template presets
// ---------------------------------------------------------------------------

function uid(prefix: string): string {
  return `${prefix}-default`
}

/** Classic storefront: hero → category grid → featured products → newsletter */
export const TEMPLATE_DEFAULT_SECTIONS: AnySection[] = [
  heroSectionSchema.parse({
    type: 'hero',
    id: uid('hero'),
    heading: 'Welcome to our store',
    subheading: 'Discover our latest collection',
    ctaText: 'Shop now',
    ctaUrl: '/search',
    layout: 'centered',
  }),
  categoryGridSectionSchema.parse({
    type: 'category_grid',
    id: uid('cats'),
    heading: 'Shop by Category',
    columns: 3,
  }),
  featuredProductsSectionSchema.parse({
    type: 'featured_products',
    id: uid('feat'),
    heading: 'Featured Products',
    limit: 4,
  }),
  newsletterSectionSchema.parse({
    type: 'newsletter',
    id: uid('news'),
  }),
]

/** Boutique / minimal: hero (left-aligned) → image+text → featured products */
export const TEMPLATE_BOUTIQUE_SECTIONS: AnySection[] = [
  heroSectionSchema.parse({
    type: 'hero',
    id: uid('hero'),
    heading: 'Curated with care',
    subheading: 'Handpicked pieces for every occasion',
    ctaText: 'Explore',
    ctaUrl: '/search',
    layout: 'left',
  }),
  imageTextSectionSchema.parse({
    type: 'image_text',
    id: uid('img'),
    heading: 'Our Story',
    body: 'Share your brand story here.',
    imagePosition: 'right',
  }),
  featuredProductsSectionSchema.parse({
    type: 'featured_products',
    id: uid('feat'),
    heading: 'New Arrivals',
    limit: 6,
  }),
]

/** Bold / vivid: announcement banner → hero → featured products → testimonials */
export const TEMPLATE_BOLD_SECTIONS: AnySection[] = [
  bannerSectionSchema.parse({
    type: 'banner',
    id: uid('ban'),
    text: 'Free shipping on orders over NPR 2000!',
    backgroundColor: '#1a73e8',
  }),
  heroSectionSchema.parse({
    type: 'hero',
    id: uid('hero'),
    heading: 'Big deals. Bold style.',
    subheading: 'New drops every week',
    ctaText: 'View all',
    ctaUrl: '/search',
    layout: 'centered',
  }),
  featuredProductsSectionSchema.parse({
    type: 'featured_products',
    id: uid('feat'),
    heading: 'Hot right now',
    limit: 8,
  }),
  testimonialsSectionSchema.parse({
    type: 'testimonials',
    id: uid('test'),
  }),
]

export const TEMPLATE_PRESETS: Record<string, AnySection[]> = {
  default: TEMPLATE_DEFAULT_SECTIONS,
  boutique: TEMPLATE_BOUTIQUE_SECTIONS,
  bold: TEMPLATE_BOLD_SECTIONS,
}

export const TEMPLATE_IDS = ['default', 'boutique', 'bold'] as const
export type TemplateId = (typeof TEMPLATE_IDS)[number]

export const TEMPLATE_LABELS: Record<TemplateId, string> = {
  default: 'Classic',
  boutique: 'Boutique',
  bold: 'Bold',
}
