<template>
  <div class="p-6 max-w-4xl mx-auto">
    <div class="flex items-center gap-3 mb-6">
      <RouterLink to="/orders" class="text-sm text-indigo-600 hover:underline">← Orders</RouterLink>
      <span class="text-gray-300">/</span>
      <h1 class="text-2xl font-semibold text-gray-900">Order #{{ order?.orderNumber ?? '…' }}</h1>
    </div>

    <div v-if="loadError" class="p-4 bg-red-50 text-red-700 rounded-md text-sm">
      {{ loadError }}
    </div>

    <div v-else-if="!order" class="text-gray-400 text-sm">Loading…</div>

    <div v-else class="space-y-6">
      <!-- Status bar -->
      <div
        class="flex flex-wrap items-center gap-3 p-4 bg-gray-50 border border-gray-200 rounded-lg"
      >
        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">Order status:</span>
          <span
            class="text-sm font-medium px-2 py-0.5 rounded-full"
            :class="orderStatusClass(order.status)"
          >
            {{ order.status }}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-sm text-gray-500">Payment:</span>
          <span
            class="text-sm font-medium px-2 py-0.5 rounded-full"
            :class="paymentStatusClass(order.paymentStatus)"
          >
            {{ order.paymentStatus }}
          </span>
          <span class="text-xs text-gray-400">({{ order.paymentMethod }})</span>
        </div>
        <div class="ml-auto flex items-center gap-2">
          <select v-model="newStatus" class="border border-gray-300 rounded-md px-3 py-1.5 text-sm">
            <option value="">Change status…</option>
            <option v-for="s in availableTransitions" :key="s" :value="s">{{ s }}</option>
          </select>
          <input
            v-model="statusNote"
            type="text"
            placeholder="Note (optional)"
            class="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-44"
          />
          <button
            :disabled="!newStatus || updatingStatus"
            class="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-40"
            @click="updateStatus"
          >
            {{ updatingStatus ? 'Saving…' : 'Update' }}
          </button>
        </div>
      </div>
      <div v-if="actionError" class="p-3 bg-red-50 text-red-700 rounded-md text-sm">
        {{ actionError }}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Order items -->
        <div class="border border-gray-200 rounded-lg overflow-hidden">
          <div class="px-4 py-3 bg-gray-50 border-b border-gray-200">
            <h2 class="text-sm font-semibold text-gray-700">Items</h2>
          </div>
          <table class="min-w-full divide-y divide-gray-100">
            <tbody>
              <tr v-for="item in order.items" :key="item.id" class="px-4 py-3">
                <td class="px-4 py-3 text-sm text-gray-900">
                  <div class="font-medium">{{ item.productName }}</div>
                  <div class="text-xs text-gray-400">
                    {{ item.variantLabel }} · SKU: {{ item.variantSku }}
                  </div>
                </td>
                <td class="px-4 py-3 text-sm text-gray-600 text-right">× {{ item.qty }}</td>
                <td class="px-4 py-3 text-sm text-gray-900 text-right font-medium">
                  {{ formatMoney(item.total, item.currency) }}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr class="border-t border-gray-200 bg-gray-50">
                <td colspan="2" class="px-4 py-3 text-sm font-semibold text-gray-700">Total</td>
                <td class="px-4 py-3 text-sm font-semibold text-gray-900 text-right">
                  {{ formatMoney(order.total, order.currency) }}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Delivery address + customer -->
        <div class="space-y-4">
          <!-- Customer -->
          <div class="border border-gray-200 rounded-lg p-4">
            <h2 class="text-sm font-semibold text-gray-700 mb-2">Customer</h2>
            <p class="text-sm text-gray-900">{{ order.customer.name }}</p>
            <p class="text-sm text-gray-500">{{ order.customer.email }}</p>
          </div>

          <!-- Delivery address -->
          <div class="border border-gray-200 rounded-lg p-4">
            <h2 class="text-sm font-semibold text-gray-700 mb-2">Delivery Address</h2>
            <div v-if="order.address" class="text-sm text-gray-700 space-y-0.5">
              <p class="font-medium">{{ order.address.name }}</p>
              <p v-if="order.address.phone" class="text-gray-500">{{ order.address.phone }}</p>
              <p>{{ order.address.line1 }}</p>
              <p v-if="order.address.line2">{{ order.address.line2 }}</p>
              <p>
                {{ order.address.city }}{{ order.address.state ? ', ' + order.address.state : '' }}
                {{ order.address.postalCode ?? '' }}
              </p>
              <p>{{ order.address.country }}</p>
            </div>
            <p v-else class="text-sm text-gray-400">No address recorded</p>
          </div>
        </div>
      </div>

      <!-- Shipment section -->
      <div class="border border-gray-200 rounded-lg">
        <div
          class="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between"
        >
          <h2 class="text-sm font-semibold text-gray-700">Shipment</h2>
          <button
            v-if="!order.shipment && canCreateShipment"
            class="text-sm text-indigo-600 hover:underline"
            @click="showShipmentForm = !showShipmentForm"
          >
            + Create shipment
          </button>
        </div>

        <!-- Create shipment form -->
        <div v-if="showShipmentForm" class="p-4 border-b border-gray-100 bg-indigo-50/40">
          <div class="flex gap-3 flex-wrap items-end">
            <div>
              <label class="block text-xs text-gray-600 mb-1">Tracking number (optional)</label>
              <input
                v-model="shipmentTracking"
                type="text"
                class="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-56"
              />
            </div>
            <div>
              <label class="block text-xs text-gray-600 mb-1">Note (optional)</label>
              <input
                v-model="shipmentNote"
                type="text"
                class="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-56"
              />
            </div>
            <button
              :disabled="creatingShipment"
              class="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-40"
              @click="createShipment"
            >
              {{ creatingShipment ? 'Creating…' : 'Create' }}
            </button>
            <button class="text-sm text-gray-500 hover:underline" @click="showShipmentForm = false">
              Cancel
            </button>
          </div>
        </div>

        <!-- Existing shipment -->
        <div v-if="order.shipment" class="p-4">
          <div class="flex flex-wrap items-center gap-4 mb-4">
            <div>
              <span class="text-xs text-gray-500">Status</span>
              <p class="text-sm font-medium text-gray-900">{{ order.shipment.status }}</p>
            </div>
            <div v-if="order.shipment.trackingNumber">
              <span class="text-xs text-gray-500">Tracking #</span>
              <p class="text-sm font-mono text-gray-900">{{ order.shipment.trackingNumber }}</p>
            </div>
          </div>
          <!-- Update shipment -->
          <div v-if="canUpdateShipment" class="flex gap-3 flex-wrap items-end">
            <div>
              <label class="block text-xs text-gray-600 mb-1">Update status</label>
              <select
                v-model="shipmentNewStatus"
                class="border border-gray-300 rounded-md px-3 py-1.5 text-sm"
              >
                <option value="">Change…</option>
                <option value="shipped">shipped</option>
                <option value="delivered">delivered</option>
                <option value="failed">failed</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-gray-600 mb-1">Tracking # (optional)</label>
              <input
                v-model="shipmentNewTracking"
                type="text"
                class="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-48"
                :placeholder="order.shipment.trackingNumber ?? ''"
              />
            </div>
            <button
              :disabled="(!shipmentNewStatus && !shipmentNewTracking) || updatingShipment"
              class="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-40"
              @click="updateShipment"
            >
              {{ updatingShipment ? 'Saving…' : 'Save' }}
            </button>
          </div>
        </div>

        <div v-else-if="!showShipmentForm" class="p-4 text-sm text-gray-400">No shipment yet.</div>
      </div>

      <!-- Order timeline -->
      <div class="border border-gray-200 rounded-lg">
        <div class="px-4 py-3 bg-gray-50 border-b border-gray-200">
          <h2 class="text-sm font-semibold text-gray-700">Timeline</h2>
        </div>
        <ul class="divide-y divide-gray-100">
          <li v-for="ev in order.events" :key="ev.id" class="px-4 py-3 flex items-start gap-3">
            <span class="mt-0.5 w-2 h-2 rounded-full bg-indigo-400 flex-shrink-0 mt-1.5" />
            <div class="text-sm">
              <span class="font-medium text-gray-900">{{ ev.status }}</span>
              <span v-if="ev.note" class="text-gray-500"> — {{ ev.note }}</span>
              <span class="text-xs text-gray-400 ml-2">{{ formatDate(ev.createdAt) }}</span>
            </div>
          </li>
          <li v-if="!order.events.length" class="px-4 py-3 text-sm text-gray-400">
            No events yet.
          </li>
        </ul>
      </div>

      <!-- Notes -->
      <div v-if="order.notes" class="border border-gray-200 rounded-lg p-4">
        <h2 class="text-sm font-semibold text-gray-700 mb-1">Customer Notes</h2>
        <p class="text-sm text-gray-700">{{ order.notes }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { apiFetch } from '../../composables/useApi.js'

interface OrderAddress {
  name: string
  phone: string | null
  line1: string
  line2: string | null
  city: string
  state: string | null
  postalCode: string | null
  country: string
}

interface OrderItem {
  id: string
  productName: string
  variantLabel: string
  variantSku: string
  qty: number
  unitPrice: number
  total: number
  currency: string
}

interface OrderEvent {
  id: string
  status: string
  actorType: string
  note: string | null
  createdAt: string
}

interface Shipment {
  id: string
  status: string
  trackingNumber: string | null
  events: { id: string; status: string; note: string | null; createdAt: string }[]
}

interface Order {
  id: string
  orderNumber: number
  status: string
  paymentStatus: string
  paymentMethod: string
  total: number
  currency: string
  notes: string | null
  createdAt: string
  customer: { id: string; name: string; email: string }
  items: OrderItem[]
  address: OrderAddress | null
  events: OrderEvent[]
  shipment: Shipment | null
}

const route = useRoute()
const order = ref<Order | null>(null)
const loadError = ref('')
const actionError = ref('')

// Status update
const newStatus = ref('')
const statusNote = ref('')
const updatingStatus = ref(false)

// Shipment
const showShipmentForm = ref(false)
const shipmentTracking = ref('')
const shipmentNote = ref('')
const creatingShipment = ref(false)
const shipmentNewStatus = ref('')
const shipmentNewTracking = ref('')
const updatingShipment = ref(false)

const TRANSITIONS: Record<string, string[]> = {
  placed: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
}

const availableTransitions = computed(() =>
  order.value ? (TRANSITIONS[order.value.status] ?? []) : [],
)

const canCreateShipment = computed(() =>
  order.value ? order.value.status === 'confirmed' || order.value.status === 'processing' : false,
)

const canUpdateShipment = computed(() =>
  order.value?.shipment ? !['delivered', 'failed'].includes(order.value.shipment.status) : false,
)

function formatMoney(paisa: number, currency: string) {
  return `${currency} ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })}`
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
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

async function loadOrder() {
  loadError.value = ''
  try {
    order.value = await apiFetch<Order>(`/staff/orders/${route.params.id}`)
  } catch (e) {
    loadError.value = (e as Error).message
  }
}

async function updateStatus() {
  if (!newStatus.value || !order.value) return
  updatingStatus.value = true
  actionError.value = ''
  try {
    await apiFetch(`/staff/orders/${order.value.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus.value, note: statusNote.value || undefined }),
    })
    newStatus.value = ''
    statusNote.value = ''
    await loadOrder()
  } catch (e) {
    actionError.value = (e as Error).message
  } finally {
    updatingStatus.value = false
  }
}

async function createShipment() {
  if (!order.value) return
  creatingShipment.value = true
  actionError.value = ''
  try {
    await apiFetch(`/staff/orders/${order.value.id}/shipment`, {
      method: 'POST',
      body: JSON.stringify({
        trackingNumber: shipmentTracking.value || undefined,
        note: shipmentNote.value || undefined,
      }),
    })
    showShipmentForm.value = false
    shipmentTracking.value = ''
    shipmentNote.value = ''
    await loadOrder()
  } catch (e) {
    actionError.value = (e as Error).message
  } finally {
    creatingShipment.value = false
  }
}

async function updateShipment() {
  if (!order.value) return
  updatingShipment.value = true
  actionError.value = ''
  try {
    const body: Record<string, string> = {}
    if (shipmentNewStatus.value) body['status'] = shipmentNewStatus.value
    if (shipmentNewTracking.value) body['trackingNumber'] = shipmentNewTracking.value
    await apiFetch(`/staff/orders/${order.value.id}/shipment`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    })
    shipmentNewStatus.value = ''
    shipmentNewTracking.value = ''
    await loadOrder()
  } catch (e) {
    actionError.value = (e as Error).message
  } finally {
    updatingShipment.value = false
  }
}

onMounted(loadOrder)
</script>
