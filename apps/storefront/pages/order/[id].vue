<template>
  <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <div v-if="pending" class="animate-pulse space-y-4">
      <div class="h-8 bg-gray-200 rounded w-1/3" />
      <div class="h-40 bg-gray-200 rounded" />
    </div>

    <div v-else-if="order">
      <!-- Header -->
      <div class="flex items-center justify-between mb-8">
        <div>
          <p class="text-sm text-gray-500">Order #{{ order.orderNumber }}</p>
          <h1 class="text-2xl font-bold text-gray-900">
            {{
              order.status === 'placed' || order.status === 'confirmed'
                ? 'Order Confirmed!'
                : 'Order #' + order.orderNumber
            }}
          </h1>
          <p class="text-sm text-gray-500 mt-1">
            {{ new Date(order.createdAt).toLocaleDateString() }}
          </p>
        </div>
        <span
          class="px-3 py-1 text-sm font-medium rounded-full"
          :class="statusClass(order.status)"
          >{{ order.status }}</span
        >
      </div>

      <!-- Items -->
      <section class="bg-white border border-gray-200 rounded-xl mb-6">
        <div class="p-6">
          <h2 class="font-semibold text-gray-900 mb-4">Items</h2>
          <ul class="divide-y divide-gray-100">
            <li v-for="item in order.items" :key="item.id" class="py-3 flex gap-4 items-center">
              <img
                v-if="item.imageUrl"
                :src="item.imageUrl"
                :alt="item.productName"
                class="w-14 h-14 object-cover rounded-lg bg-gray-100"
              />
              <div class="flex-1 min-w-0">
                <p class="font-medium text-gray-900 truncate">{{ item.productName }}</p>
                <p class="text-sm text-gray-500">{{ item.variantLabel }} × {{ item.qty }}</p>
              </div>
              <span class="text-sm font-medium text-gray-900">
                {{ formatMoney(item.total, item.currency) }}
              </span>
            </li>
          </ul>
          <div class="border-t border-gray-100 pt-4 mt-2 flex justify-between font-semibold">
            <span>Total</span>
            <span>{{ formatMoney(order.total, order.currency) }}</span>
          </div>
        </div>
      </section>

      <!-- Address + payment -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-6">
        <div class="bg-white border border-gray-200 rounded-xl p-6" v-if="order.address">
          <h2 class="font-semibold text-gray-900 mb-2">Shipping Address</h2>
          <p class="text-sm text-gray-600">{{ order.address.name }}</p>
          <p class="text-sm text-gray-600">{{ order.address.line1 }}</p>
          <p v-if="order.address.line2" class="text-sm text-gray-600">{{ order.address.line2 }}</p>
          <p class="text-sm text-gray-600">
            {{ order.address.city }}{{ order.address.state ? ', ' + order.address.state : '' }}
          </p>
        </div>
        <div class="bg-white border border-gray-200 rounded-xl p-6">
          <h2 class="font-semibold text-gray-900 mb-2">Payment</h2>
          <p class="text-sm text-gray-600 capitalize">
            {{ order.paymentMethod.replace('_', ' ') }}
          </p>
          <p class="text-sm mt-1">
            <span
              class="px-2 py-0.5 rounded-full text-xs font-medium"
              :class="
                order.paymentStatus === 'paid'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-yellow-100 text-yellow-700'
              "
              >{{ order.paymentStatus }}</span
            >
          </p>
        </div>
      </div>

      <!-- Shipment -->
      <div v-if="order.shipment" class="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <h2 class="font-semibold text-gray-900 mb-2">Shipment</h2>
        <p class="text-sm text-gray-600 capitalize">Status: {{ order.shipment.status }}</p>
        <p v-if="order.shipment.trackingNumber" class="text-sm text-gray-600">
          Tracking: {{ order.shipment.trackingNumber }}
        </p>
      </div>

      <!-- Timeline -->
      <div class="bg-white border border-gray-200 rounded-xl p-6">
        <h2 class="font-semibold text-gray-900 mb-4">Order History</h2>
        <ol class="relative border-l border-gray-200 space-y-4 ml-3">
          <li v-for="event in order.events" :key="event.id" class="ml-4">
            <div class="absolute -left-1.5 w-3 h-3 rounded-full bg-primary" />
            <p class="text-sm font-medium text-gray-900 capitalize">{{ event.status }}</p>
            <p class="text-xs text-gray-500">{{ new Date(event.createdAt).toLocaleString() }}</p>
            <p v-if="event.note" class="text-xs text-gray-500">{{ event.note }}</p>
          </li>
        </ol>
      </div>

      <div class="mt-6 flex gap-4">
        <NuxtLink to="/account/orders" class="text-primary text-sm hover:underline"
          >← All orders</NuxtLink
        >
        <NuxtLink to="/search" class="text-primary text-sm hover:underline"
          >Continue shopping →</NuxtLink
        >
      </div>
    </div>

    <div v-else class="text-center py-16">
      <p class="text-gray-500">Order not found.</p>
      <NuxtLink to="/account/orders" class="text-primary text-sm hover:underline mt-2 block"
        >Back to orders</NuxtLink
      >
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

const route = useRoute()
const { apiFetch } = useApi()

interface OrderEvent {
  id: string
  status: string
  actorType: string
  note: string | null
  createdAt: string
}

interface OrderItem {
  id: string
  productName: string
  variantLabel: string
  imageUrl: string | null
  unitPrice: number
  qty: number
  total: number
  currency: string
}

interface Order {
  id: string
  orderNumber: number
  status: string
  paymentStatus: string
  paymentMethod: string
  total: number
  currency: string
  createdAt: string
  address: {
    name: string
    line1: string
    line2: string | null
    city: string
    state: string | null
  } | null
  shipment: { status: string; trackingNumber: string | null } | null
  items: OrderItem[]
  events: OrderEvent[]
}

const { data: order, pending } = await useAsyncData(`order-${route.params['id'] as string}`, () =>
  apiFetch<Order>(`/customer/orders/${route.params['id'] as string}`).catch(() => null),
)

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

useHead({ title: order.value ? `Order #${order.value.orderNumber}` : 'Order' })
</script>
