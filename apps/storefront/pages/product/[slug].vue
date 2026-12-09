<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <div v-if="product">
      <!-- Breadcrumb -->
      <nav class="text-sm text-gray-500 mb-6">
        <NuxtLink to="/" class="hover:text-primary">Home</NuxtLink>
        <span class="mx-2">/</span>
        <NuxtLink
          v-if="product.category"
          :to="`/category/${product.category.slug}`"
          class="hover:text-primary"
        >
          {{ product.category.name }}
        </NuxtLink>
        <span v-if="product.category" class="mx-2">/</span>
        <span class="text-gray-900 font-medium">{{ product.name }}</span>
      </nav>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-10 lg:gap-16">
        <!-- Image gallery -->
        <div>
          <div class="aspect-square bg-gray-100 rounded-2xl overflow-hidden mb-3">
            <img
              v-if="displayImage"
              :src="displayImage.url"
              :alt="displayImage.altText ?? product.name"
              class="w-full h-full object-cover"
            />
            <div v-else class="w-full h-full flex items-center justify-center text-gray-300">
              <svg class="w-20 h-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1"
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            </div>
          </div>
          <!-- Thumbnails -->
          <div v-if="galleryImages.length > 1" class="flex gap-2 overflow-x-auto">
            <button
              v-for="(img, i) in galleryImages"
              :key="i"
              :class="[
                'shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors',
                selectedImageIdx === i ? 'border-primary' : 'border-transparent',
              ]"
              @click="selectedImageIdx = i"
            >
              <img :src="img.url" :alt="img.altText ?? ''" class="w-full h-full object-cover" />
            </button>
          </div>
        </div>

        <!-- Product info -->
        <div class="space-y-6">
          <div>
            <p v-if="product.category" class="text-sm text-gray-400 uppercase tracking-wide mb-1">
              {{ product.category.name }}
            </p>
            <h1 class="text-3xl font-bold text-gray-900">{{ product.name }}</h1>
          </div>

          <!-- Price -->
          <div class="flex items-baseline gap-3">
            <span class="text-3xl font-bold text-gray-900">
              {{ formatPrice(selectedVariant?.price ?? product.basePrice) }}
            </span>
            <span v-if="selectedVariant?.compareAtPrice" class="text-lg text-gray-400 line-through">
              {{ formatPrice(selectedVariant.compareAtPrice) }}
            </span>
          </div>

          <!-- Variant selector -->
          <VariantSelector
            v-if="product.options.length"
            :product="product"
            @select="onVariantSelected"
          />

          <!-- Stock status -->
          <div>
            <span
              v-if="selectedVariant && selectedVariant.stockQty > 0"
              class="inline-flex items-center gap-1.5 text-sm text-green-600"
            >
              <span class="w-2 h-2 rounded-full bg-green-500 inline-block" />
              In stock ({{ selectedVariant.stockQty }} available)
            </span>
            <span
              v-else-if="selectedVariant && selectedVariant.stockQty === 0"
              class="text-sm text-red-500"
            >
              Out of stock
            </span>
          </div>

          <!-- Add to cart -->
          <div class="flex gap-3">
            <div class="flex items-center border border-gray-300 rounded-lg">
              <button
                class="px-3 py-2 text-gray-500 hover:text-gray-900 disabled:opacity-30"
                :disabled="qty <= 1"
                @click="qty = Math.max(1, qty - 1)"
              >
                −
              </button>
              <span class="px-4 py-2 text-sm font-medium min-w-[2.5rem] text-center">{{
                qty
              }}</span>
              <button
                class="px-3 py-2 text-gray-500 hover:text-gray-900 disabled:opacity-30"
                :disabled="!selectedVariant || qty >= selectedVariant.stockQty"
                @click="qty = qty + 1"
              >
                +
              </button>
            </div>

            <button
              class="flex-1 bg-primary text-white py-3 px-6 rounded-lg font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              :disabled="!canAddToCart"
              @click="addToCart"
            >
              {{ addedToCart ? 'Added!' : 'Add to cart' }}
            </button>
          </div>

          <!-- Description -->
          <div
            v-if="product.description"
            class="prose prose-sm max-w-none text-gray-600 border-t border-gray-100 pt-6"
            v-html="product.description"
          />
        </div>
      </div>
    </div>

    <!-- 404 state (shouldn't happen — middleware catches it) -->
    <div v-else class="text-center py-16 text-gray-400">Product not found.</div>
  </div>
</template>

<script setup lang="ts">
import { formatMoney } from '@storefront/shared/dist/money.js'

const route = useRoute()
const slug = route.params.slug as string
const tenant = useTenant()
const { apiFetch } = useApi()
const cartStore = useCartStore()

interface AttributeValue {
  id: string
  value: string
  colorHex: string | null
  attributeId: string
}

interface Attribute {
  id: string
  name: string
  values: AttributeValue[]
}

interface ProductOption {
  attribute: Attribute
}

interface VariantOption {
  attributeValue: AttributeValue
}

interface Variant {
  id: string
  price: number
  currency: string
  compareAtPrice: number | null
  stockQty: number
  isActive: boolean
  images: { url: string; altText: string | null }[]
  options: VariantOption[]
}

interface ProductImage {
  url: string
  altText: string | null
}

interface Product {
  id: string
  slug: string
  name: string
  description: string | null
  basePrice: number
  currency: string
  category?: { id: string; name: string; slug: string } | null
  images: ProductImage[]
  options: ProductOption[]
  variants: Variant[]
}

const { data: product } = await useAsyncData(`product-${slug}`, () =>
  apiFetch<Product>(`/sf/products/${slug}`),
)

if (!product.value) {
  throw createError({ statusCode: 404, statusMessage: 'Product not found' })
}

// Variant state
const selectedVariant = ref<Variant | null>(null)
const qty = ref(1)
const addedToCart = ref(false)
const selectedImageIdx = ref(0)

function onVariantSelected(variant: Variant | null) {
  selectedVariant.value = variant
  qty.value = 1
  addedToCart.value = false
  // Show variant image if available
  if (variant?.images.length) selectedImageIdx.value = 0
}

// If no options, select the first (default) variant automatically
onMounted(() => {
  if (!product.value?.options.length && product.value?.variants.length) {
    selectedVariant.value = product.value.variants[0] ?? null
  }
})

// Gallery images: variant images first (if selected), else product images
const galleryImages = computed(() => {
  if (selectedVariant.value?.images.length) return selectedVariant.value.images
  return product.value?.images ?? []
})

const displayImage = computed(() => galleryImages.value[selectedImageIdx.value] ?? null)

const canAddToCart = computed(
  () => selectedVariant.value !== null && selectedVariant.value.stockQty > 0,
)

async function addToCart() {
  if (!selectedVariant.value || !product.value) return

  const variant = selectedVariant.value
  const variantLabel = variant.options.map((o) => o.attributeValue.value).join(' / ') || 'Default'
  const imageUrl = galleryImages.value[0]?.url ?? null

  await cartStore.addItem({
    variantId: variant.id,
    productId: product.value.id,
    productSlug: product.value.slug,
    productName: product.value.name,
    variantLabel,
    imageUrl,
    price: variant.price,
    currency: variant.currency,
    qty: qty.value,
    stockQty: variant.stockQty,
  })

  addedToCart.value = true
  setTimeout(() => {
    addedToCart.value = false
  }, 2000)
}

function formatPrice(paisa: number): string {
  return formatMoney(paisa, 'NPR', 'ne-NP')
}

useHead({
  title: computed(() => `${product.value?.name ?? slug} — ${tenant.value?.name ?? 'Store'}`),
  meta: [
    { name: 'description', content: product.value?.description?.slice(0, 160) ?? '' },
    { property: 'og:title', content: product.value?.name ?? slug },
    { property: 'og:image', content: product.value?.images[0]?.url ?? '' },
  ],
})
</script>
