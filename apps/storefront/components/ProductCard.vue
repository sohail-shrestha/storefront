<template>
  <NuxtLink
    :to="`/product/${product.slug}`"
    class="group block bg-white border border-gray-200 rounded-xl overflow-hidden hover:shadow-md transition-shadow"
  >
    <!-- Image -->
    <div class="aspect-square bg-gray-100 overflow-hidden">
      <img
        v-if="firstImage"
        :src="firstImage.url"
        :alt="firstImage.altText ?? product.name"
        class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        loading="lazy"
      />
      <div v-else class="w-full h-full flex items-center justify-center text-gray-300">
        <svg class="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1"
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      </div>
    </div>

    <!-- Info -->
    <div class="p-4">
      <p v-if="product.category" class="text-xs text-gray-400 uppercase tracking-wide mb-1">
        {{ product.category.name }}
      </p>
      <h3 class="text-sm font-medium text-gray-900 line-clamp-2 mb-2">{{ product.name }}</h3>
      <div class="flex items-center gap-2">
        <span class="text-base font-semibold text-gray-900">{{ formatPrice(lowestPrice) }}</span>
        <span v-if="isOutOfStock" class="text-xs text-red-500 ml-auto">Out of stock</span>
      </div>
    </div>
  </NuxtLink>
</template>

<script setup lang="ts">
import { formatMoney } from '@storefront/shared/dist/money.js'

interface ProductVariant {
  price: number
  currency: string
  stockQty: number
}

interface ProductImage {
  url: string
  altText: string | null
  sortOrder: number
}

interface Category {
  id: string
  name: string
  slug: string
}

interface Product {
  slug: string
  name: string
  category?: Category | null
  images: ProductImage[]
  variants: ProductVariant[]
}

const props = defineProps<{ product: Product }>()

const firstImage = computed(() => props.product.images[0] ?? null)
const lowestPrice = computed(() => {
  const prices = props.product.variants.map((v) => v.price)
  return prices.length ? Math.min(...prices) : 0
})
const isOutOfStock = computed(() => props.product.variants.every((v) => v.stockQty <= 0))

function formatPrice(paisa: number): string {
  return formatMoney(paisa, 'NPR', 'ne-NP')
}
</script>
