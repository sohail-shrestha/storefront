<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <!-- Search header -->
    <div class="mb-8">
      <form class="flex gap-3" @submit.prevent="doSearch">
        <input
          v-model="queryInput"
          type="search"
          placeholder="Search products…"
          autofocus
          class="flex-1 border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          class="bg-primary text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors"
        >
          Search
        </button>
      </form>
      <p v-if="q" class="mt-3 text-gray-500 text-sm">
        <span v-if="!pending"
          >{{ safeProducts.total }} result{{ safeProducts.total !== 1 ? 's' : '' }} for</span
        >
        <span v-else>Searching for</span>
        "<strong class="text-gray-900">{{ q }}</strong
        >"
      </p>
    </div>

    <!-- Sort -->
    <div class="flex items-center gap-3 mb-6">
      <span class="text-sm text-gray-600">Sort by:</span>
      <select
        v-model="sort"
        class="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <option value="newest">Newest</option>
        <option value="price_asc">Price: Low → High</option>
        <option value="price_desc">Price: High → Low</option>
        <option value="name_asc">Name A–Z</option>
      </select>
    </div>

    <!-- Results -->
    <div v-if="pending" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
      <div v-for="i in 8" :key="i" class="aspect-square bg-gray-100 rounded-xl animate-pulse" />
    </div>

    <template v-else>
      <div
        v-if="safeProducts.items.length"
        class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6"
      >
        <ProductCard v-for="p in safeProducts.items" :key="p.id" :product="p" />
      </div>
      <div v-else-if="q" class="py-16 text-center text-gray-400">
        <p class="text-lg mb-2">No results found</p>
        <p class="text-sm">Try different keywords or browse by category.</p>
      </div>
      <div v-else class="py-16 text-center text-gray-400">
        <p>Enter a search term above to find products.</p>
      </div>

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
</template>

<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const tenant = useTenant()
const { apiFetch } = useApi()

interface ProductItem {
  id: string
  slug: string
  name: string
  category?: { id: string; name: string; slug: string } | null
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

const q = computed(() => (route.query.q as string) ?? '')
const page = ref(1)
const sort = ref<'newest' | 'price_asc' | 'price_desc' | 'name_asc'>('newest')
const queryInput = ref(q.value)

function doSearch() {
  page.value = 1
  void router.push({ path: '/search', query: { q: queryInput.value.trim() } })
}

const { data: products, pending } = await useAsyncData(
  computed(() => `search-${q.value}-${page.value}-${sort.value}`),
  async () => {
    if (!q.value) return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 } as ProductList
    const params = new URLSearchParams({
      q: q.value,
      page: String(page.value),
      limit: '20',
      sort: sort.value,
    })
    return apiFetch<ProductList>(`/sf/search?${params.toString()}`)
  },
)

const safeProducts = computed(
  () => products.value ?? { items: [], total: 0, page: 1, limit: 20, totalPages: 0 },
)

// Sync query input when navigating with back/forward
watch(q, (v) => {
  queryInput.value = v
  page.value = 1
})
watch(sort, () => {
  page.value = 1
})

useHead({
  title: computed(() =>
    q.value
      ? `"${q.value}" — ${tenant.value?.name ?? 'Search'}`
      : `Search — ${tenant.value?.name ?? 'Store'}`,
  ),
})
</script>
