<template>
  <div class="p-6 max-w-6xl mx-auto">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-semibold text-gray-900">Orders</h1>
    </div>

    <!-- Filters -->
    <div class="flex gap-3 mb-5 flex-wrap">
      <input
        v-model="search"
        type="text"
        placeholder="Search by customer…"
        class="border border-gray-300 rounded-md px-3 py-2 text-sm w-56"
        @input="debouncedLoad"
      />
      <select
        v-model="statusFilter"
        class="border border-gray-300 rounded-md px-3 py-2 text-sm"
        @change="load"
      >
        <option value="">All statuses</option>
        <option value="placed">Placed</option>
        <option value="confirmed">Confirmed</option>
        <option value="processing">Processing</option>
        <option value="shipped">Shipped</option>
        <option value="delivered">Delivered</option>
        <option value="cancelled">Cancelled</option>
        <option value="refunded">Refunded</option>
      </select>
      <select
        v-model="paymentStatusFilter"
        class="border border-gray-300 rounded-md px-3 py-2 text-sm"
        @change="load"
      >
        <option value="">All payment statuses</option>
        <option value="unpaid">Unpaid</option>
        <option value="paid">Paid</option>
        <option value="refunded">Refunded</option>
        <option value="failed">Failed</option>
      </select>
    </div>

    <div v-if="error" class="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{{ error }}</div>

    <!-- Table -->
    <div class="border border-gray-200 rounded-lg overflow-hidden">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Order</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Customer
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Items</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Payment</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          <tr v-if="loading">
            <td colspan="8" class="px-4 py-6 text-center text-gray-400 text-sm">Loading…</td>
          </tr>
          <tr v-else-if="!orders.length">
            <td colspan="8" class="px-4 py-6 text-center text-gray-400 text-sm">
              No orders found.
            </td>
          </tr>
          <tr v-for="o in orders" :key="o.id" class="hover:bg-gray-50">
            <td class="px-4 py-3 text-sm font-mono text-gray-900">#{{ o.orderNumber }}</td>
            <td class="px-4 py-3 text-sm text-gray-900">
              <div>{{ o.customer.name }}</div>
              <div class="text-xs text-gray-400">{{ o.customer.email }}</div>
            </td>
            <td class="px-4 py-3 text-sm text-gray-600">
              <span>{{ o.items[0]?.productName ?? '—' }}</span>
              <span v-if="o.items.length > 1" class="text-xs text-gray-400 ml-1"
                >+{{ o.items.length - 1 }} more</span
              >
            </td>
            <td class="px-4 py-3 text-sm text-gray-900">{{ formatMoney(o.total, o.currency) }}</td>
            <td class="px-4 py-3">
              <span
                class="inline-block text-xs px-2 py-0.5 rounded-full font-medium"
                :class="orderStatusClass(o.status)"
              >
                {{ o.status }}
              </span>
            </td>
            <td class="px-4 py-3">
              <span
                class="inline-block text-xs px-2 py-0.5 rounded-full font-medium"
                :class="paymentStatusClass(o.paymentStatus)"
              >
                {{ o.paymentStatus }}
              </span>
            </td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ formatDate(o.createdAt) }}</td>
            <td class="px-4 py-3 text-right">
              <RouterLink :to="`/orders/${o.id}`" class="text-sm text-indigo-600 hover:underline">
                View
              </RouterLink>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div class="flex items-center justify-between mt-4 text-sm text-gray-600">
      <span>{{ total }} orders</span>
      <div class="flex gap-2">
        <button
          class="px-3 py-1 border rounded disabled:opacity-40"
          :disabled="page <= 1"
          @click="goPage(page - 1)"
        >
          Prev
        </button>
        <span class="px-3 py-1">{{ page }} / {{ totalPages }}</span>
        <button
          class="px-3 py-1 border rounded disabled:opacity-40"
          :disabled="page >= totalPages"
          @click="goPage(page + 1)"
        >
          Next
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { apiFetch } from '../../composables/useApi.js'

interface OrderItem {
  productName: string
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
  customer: { id: string; name: string; email: string }
  items: OrderItem[]
  address: { city: string; country: string } | null
  shipment: { status: string; trackingNumber: string | null } | null
}

const orders = ref<Order[]>([])
const loading = ref(true)
const error = ref('')
const search = ref('')
const statusFilter = ref('')
const paymentStatusFilter = ref('')
const page = ref(1)
const total = ref(0)
const totalPages = ref(1)

function formatMoney(paisa: number, currency: string) {
  return `${currency} ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })}`
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function orderStatusClass(status: string) {
  return {
    'bg-blue-100 text-blue-700': status === 'placed',
    'bg-indigo-100 text-indigo-700': status === 'confirmed',
    'bg-yellow-100 text-yellow-700': status === 'processing',
    'bg-purple-100 text-purple-700': status === 'shipped',
    'bg-green-100 text-green-700': status === 'delivered',
    'bg-red-100 text-red-700': status === 'cancelled',
    'bg-gray-100 text-gray-500': status === 'refunded',
  }
}

function paymentStatusClass(status: string) {
  return {
    'bg-yellow-100 text-yellow-700': status === 'unpaid',
    'bg-green-100 text-green-700': status === 'paid',
    'bg-red-100 text-red-700': status === 'failed',
    'bg-gray-100 text-gray-500': status === 'refunded',
  }
}

let debounceTimer: ReturnType<typeof setTimeout>
function debouncedLoad() {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => load(), 300)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ page: String(page.value), limit: '20' })
    if (search.value) params.set('search', search.value)
    if (statusFilter.value) params.set('status', statusFilter.value)
    if (paymentStatusFilter.value) params.set('paymentStatus', paymentStatusFilter.value)

    const data = await apiFetch<{ items: Order[]; total: number; totalPages: number }>(
      `/staff/orders?${params}`,
    )
    orders.value = data.items
    total.value = data.total
    totalPages.value = data.totalPages
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function goPage(n: number) {
  page.value = n
  load()
}

onMounted(load)
</script>
