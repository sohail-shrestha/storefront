<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">My Orders</h1>

    <div v-if="pending" class="space-y-4">
      <div v-for="i in 3" :key="i" class="h-24 bg-gray-100 rounded-xl animate-pulse" />
    </div>

    <div v-else-if="!orders.length" class="text-center py-16">
      <p class="text-gray-500 mb-4">You haven't placed any orders yet.</p>
      <NuxtLink to="/search" class="btn-primary">Start shopping</NuxtLink>
    </div>

    <ul v-else class="space-y-4">
      <li
        v-for="order in orders"
        :key="order.id"
        class="bg-white border border-gray-200 rounded-xl p-5 hover:shadow-sm transition-shadow"
      >
        <NuxtLink :to="`/order/${order.id}`" class="block">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="text-sm text-gray-500">Order #{{ order.orderNumber }}</p>
              <p class="font-semibold text-gray-900 mt-0.5">
                {{
                  order.items
                    .slice(0, 2)
                    .map((i) => i.productName)
                    .join(', ')
                }}
                <span v-if="order.items.length > 2" class="text-gray-500"
                  >+{{ order.items.length - 2 }} more</span
                >
              </p>
              <p class="text-sm text-gray-500 mt-1">
                {{ new Date(order.createdAt).toLocaleDateString() }}
              </p>
            </div>
            <div class="text-right flex-shrink-0">
              <span
                class="inline-block px-2 py-0.5 text-xs font-medium rounded-full"
                :class="statusClass(order.status)"
                >{{ order.status }}</span
              >
              <p class="text-sm font-semibold text-gray-900 mt-1">
                {{ formatMoney(order.total, order.currency) }}
              </p>
            </div>
          </div>
        </NuxtLink>
      </li>
    </ul>

    <!-- Pagination -->
    <div v-if="totalPages > 1" class="flex justify-center gap-2 mt-8">
      <button
        v-for="p in totalPages"
        :key="p"
        @click="page = p"
        class="px-3 py-1.5 text-sm rounded-lg"
        :class="
          p === page ? 'bg-primary text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
        "
      >
        {{ p }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

const { apiFetch } = useApi()
const page = ref(1)

interface OrderSummary {
  id: string
  orderNumber: number
  status: string
  paymentStatus: string
  total: number
  currency: string
  createdAt: string
  items: { productName: string }[]
}

const { data, pending, refresh } = await useAsyncData('my-orders', () =>
  apiFetch<{ items: OrderSummary[]; total: number; totalPages: number }>(
    `/customer/orders?page=${page.value}`,
  ).catch(() => ({ items: [], total: 0, totalPages: 0 })),
)

watch(page, () => refresh())

const orders = computed(() => data.value?.items ?? [])
const totalPages = computed(() => data.value?.totalPages ?? 1)

function formatMoney(paisa: number, currency: string) {
  return `${currency} ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })}`
}

function statusClass(status: string) {
  const map: Record<string, string> = {
    placed: 'bg-blue-100 text-blue-700',
    confirmed: 'bg-blue-100 text-blue-700',
    processing: 'bg-yellow-100 text-yellow-700',
    shipped: 'bg-purple-100 text-purple-700',
    delivered: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
    refunded: 'bg-gray-100 text-gray-700',
  }
  return map[status] ?? 'bg-gray-100 text-gray-700'
}

useHead({ title: 'My Orders' })
</script>
