<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <!-- Breadcrumb -->
    <nav class="text-sm text-gray-500 mb-6">
      <NuxtLink to="/" class="hover:text-primary">Home</NuxtLink>
      <span class="mx-2">/</span>
      <span class="text-gray-900 font-medium">{{ category?.name ?? slug }}</span>
    </nav>

    <h1 class="text-3xl font-bold text-gray-900 mb-8">{{ category?.name ?? slug }}</h1>

    <div class="flex gap-8">
      <!-- Filters sidebar -->
      <aside class="hidden lg:block w-56 shrink-0">
        <div class="sticky top-20 space-y-6">
          <!-- Sort -->
          <div>
            <h3 class="font-semibold text-gray-700 mb-2 text-sm uppercase tracking-wide">Sort</h3>
            <select
              v-model="sort"
              class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low → High</option>
              <option value="price_desc">Price: High → Low</option>
              <option value="name_asc">Name A–Z</option>
            </select>
          </div>

          <!-- Price range -->
          <div>
            <h3 class="font-semibold text-gray-700 mb-2 text-sm uppercase tracking-wide">
              Price (Rs.)
            </h3>
            <div class="flex gap-2 items-center">
              <input
                v-model.number="minPrice"
                type="number"
                min="0"
                placeholder="Min"
                class="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <span class="text-gray-400">–</span>
              <input
                v-model.number="maxPrice"
                type="number"
                min="0"
                placeholder="Max"
                class="w-full border border-gray-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>
        </div>
      </aside>

      <!-- Product grid -->
      <div class="flex-1">
        <!-- Loading state -->
        <div v-if="pending" class="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div v-for="i in 6" :key="i" class="aspect-square bg-gray-100 rounded-xl animate-pulse" />
        </div>

        <template v-else>
          <div
            v-if="safeProducts.items.length"
            class="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6"
          >
            <ProductCard v-for="p in safeProducts.items" :key="p.id" :product="p" />
          </div>
          <p v-else class="text-gray-400 py-16 text-center">No products found in this category.</p>

          <!-- Pagination -->
          <div v-if="safeProducts.totalPages > 1" class="flex justify-center gap-2 mt-10">
            <button
              v-for="n in safeProducts.totalPages"
              :key="n"
              :class="[
                'px-3 py-1 rounded-lg text-sm border',
                n === page
                  ? 'bg-primary text-white border-primary'
                  : 'border-gray-300 hover:border-primary text-gray-600',
              ]"
              @click="page = n"
            >
              {{ n }}
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const slug = computed(() => route.params.slug as string)
const { apiFetch } = useApi()
const tenant = useTenant()

interface Category {
  id: string
  name: string
  slug: string
}

interface ProductItem {
  id: string
  slug: string
  name: string
  category?: Category | null
  images: { url: string; altText: string | null; sortOrder: number }[]
  variants: { price: number; currency: string; stockQty: number }[]
}

interface ProductList {
  items: ProductItem[]
  total: number
  page: number
  limit: number
  totalPages: number
}

const page = ref(1)
const sort = ref<'newest' | 'price_asc' | 'price_desc' | 'name_asc'>('newest')
const minPrice = ref<number | undefined>(undefined)
const maxPrice = ref<number | undefined>(undefined)

// Fetch category info
const { data: category } = await useAsyncData(`category-${slug.value}`, async () => {
  // Get categories and find the matching one
  const cats = await apiFetch<Category[]>('/sf/categories')
  return cats.find((c) => c.slug === slug.value) ?? null
})

// Fetch products reactively as filters change
const {
  data: products,
  pending,
  refresh,
} = await useAsyncData(
  computed(
    () =>
      `cat-products-${slug.value}-${page.value}-${sort.value}-${minPrice.value}-${maxPrice.value}`,
  ),
  async () => {
    const params = new URLSearchParams({
      categorySlug: slug.value,
      page: String(page.value),
      limit: '20',
      sort: sort.value,
    })
    if (minPrice.value) params.set('minPrice', String(minPrice.value * 100)) // convert Rs → paisa
    if (maxPrice.value) params.set('maxPrice', String(maxPrice.value * 100))
    return apiFetch<ProductList>(`/sf/products?${params.toString()}`)
  },
)

const safeProducts = computed(
  () => products.value ?? { items: [], total: 0, page: 1, limit: 20, totalPages: 0 },
)

watch([sort, minPrice, maxPrice], () => {
  page.value = 1
})

useHead({
  title: computed(() => `${category.value?.name ?? slug.value} — ${tenant.value?.name ?? 'Store'}`),
  meta: [
    {
      name: 'description',
      content: `Browse ${category.value?.name ?? slug.value} at ${tenant.value?.name ?? 'our store'}`,
    },
  ],
})
</script>
