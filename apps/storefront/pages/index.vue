<template>
  <div>
    <!-- Hero banner -->
    <section class="bg-gradient-to-br from-primary to-blue-800 text-white py-20 px-4">
      <div class="max-w-4xl mx-auto text-center">
        <h1 class="text-4xl sm:text-5xl font-bold mb-4">{{ tenant?.name }}</h1>
        <p class="text-xl text-blue-100 mb-8">Discover our latest collection</p>
        <NuxtLink
          to="/search"
          class="inline-block bg-white text-primary font-semibold px-8 py-3 rounded-full hover:bg-blue-50 transition-colors"
        >
          Shop now
        </NuxtLink>
      </div>
    </section>

    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      <!-- Categories grid -->
      <section v-if="categories.length">
        <h2 class="text-2xl font-bold text-gray-900 mb-6">Shop by Category</h2>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          <NuxtLink
            v-for="cat in categories"
            :key="cat.id"
            :to="`/category/${cat.slug}`"
            class="group relative bg-gray-100 rounded-xl p-6 text-center hover:bg-primary hover:text-white transition-colors"
          >
            <p class="font-semibold">{{ cat.name }}</p>
            <p v-if="cat.children?.length" class="text-xs mt-1 opacity-70">
              {{ cat.children.length }} sub-categories
            </p>
          </NuxtLink>
        </div>
      </section>

      <!-- Latest products -->
      <section v-if="products.items.length">
        <div class="flex items-center justify-between mb-6">
          <h2 class="text-2xl font-bold text-gray-900">New Arrivals</h2>
          <NuxtLink to="/search" class="text-primary hover:underline text-sm font-medium">
            View all →
          </NuxtLink>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          <ProductCard v-for="p in products.items" :key="p.id" :product="p" />
        </div>
      </section>

      <!-- Empty state -->
      <section v-if="!categories.length && !products.items.length" class="text-center py-16">
        <p class="text-gray-400 text-lg">No products yet. Check back soon!</p>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
const tenant = useTenant()
const { apiFetch } = useApi()

interface Category {
  id: string
  name: string
  slug: string
  children?: { id: string; name: string; slug: string }[]
}

interface ProductItem {
  id: string
  slug: string
  name: string
  category?: { id: string; name: string; slug: string } | null
  images: { url: string; altText: string | null; sortOrder: number }[]
  variants: { price: number; currency: string; stockQty: number }[]
}

const { data } = await useAsyncData('home', async () => {
  const [cats, prods] = await Promise.all([
    apiFetch<Category[]>('/sf/categories'),
    apiFetch<{ items: ProductItem[] }>('/sf/products?limit=8&sort=newest'),
  ])
  return { categories: cats, products: prods }
})

const categories = computed(() => data.value?.categories ?? [])
const products = computed(() => data.value?.products ?? { items: [] })

useHead({
  title: tenant.value?.name ?? 'Store',
  meta: [
    { name: 'description', content: `Shop at ${tenant.value?.name ?? 'our store'}` },
    { property: 'og:title', content: tenant.value?.name ?? 'Store' },
  ],
})
</script>
