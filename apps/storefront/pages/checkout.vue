<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <h1 class="text-2xl font-bold text-gray-900 mb-8">Checkout</h1>

    <!-- Redirect if not logged in -->
    <div v-if="!customerStore.isLoggedIn" class="text-center py-16">
      <p class="text-gray-500 mb-4">Please log in to complete your purchase.</p>
      <NuxtLink to="/account/login?redirect=/checkout" class="btn-primary">Log in</NuxtLink>
    </div>

    <!-- Empty cart -->
    <div v-else-if="!checkoutItems.length" class="text-center py-16">
      <p class="text-gray-500 mb-4">Your cart is empty.</p>
      <NuxtLink to="/search" class="btn-primary">Continue shopping</NuxtLink>
    </div>

    <div
      v-else-if="customerStore.isLoggedIn && checkoutItems.length"
      class="grid grid-cols-1 lg:grid-cols-3 gap-8"
    >
      <!-- Left: form -->
      <div class="lg:col-span-2 space-y-8">
        <!-- Shipping address -->
        <section>
          <h2 class="text-lg font-semibold text-gray-900 mb-4">Shipping Address</h2>

          <!-- Saved addresses -->
          <div v-if="savedAddresses.length" class="space-y-3 mb-4">
            <label
              v-for="addr in savedAddresses"
              :key="addr.id"
              class="flex items-start gap-3 p-4 border rounded-xl cursor-pointer"
              :class="
                selectedAddressId === addr.id ? 'border-primary bg-primary/5' : 'border-gray-200'
              "
            >
              <input
                type="radio"
                name="address"
                :value="addr.id"
                v-model="selectedAddressId"
                class="mt-1 text-primary"
              />
              <div class="text-sm">
                <p class="font-medium">{{ addr.label ?? addr.line1 }}</p>
                <p class="text-gray-500">
                  {{ addr.line1 }}{{ addr.line2 ? ', ' + addr.line2 : '' }}, {{ addr.city
                  }}{{ addr.state ? ', ' + addr.state : '' }} {{ addr.postalCode }}
                </p>
              </div>
            </label>
            <label
              class="flex items-start gap-3 p-4 border rounded-xl cursor-pointer"
              :class="
                selectedAddressId === 'new' ? 'border-primary bg-primary/5' : 'border-gray-200'
              "
            >
              <input
                type="radio"
                name="address"
                value="new"
                v-model="selectedAddressId"
                class="mt-1 text-primary"
              />
              <span class="text-sm font-medium">Use a different address</span>
            </label>
          </div>

          <!-- New address form -->
          <div v-if="!savedAddresses.length || selectedAddressId === 'new'" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Full name *</label>
                <input v-model="newAddress.name" type="text" class="input w-full" required />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input v-model="newAddress.phone" type="tel" class="input w-full" />
              </div>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Address line 1 *</label>
              <input v-model="newAddress.line1" type="text" class="input w-full" required />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Address line 2</label>
              <input v-model="newAddress.line2" type="text" class="input w-full" />
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">City *</label>
                <input v-model="newAddress.city" type="text" class="input w-full" required />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">State / Province</label>
                <input v-model="newAddress.state" type="text" class="input w-full" />
              </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Postal code</label>
                <input v-model="newAddress.postalCode" type="text" class="input w-full" />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Country</label>
                <input v-model="newAddress.country" type="text" class="input w-full" />
              </div>
            </div>
          </div>
        </section>

        <!-- Payment method -->
        <section>
          <h2 class="text-lg font-semibold text-gray-900 mb-4">Payment Method</h2>
          <div v-if="!paymentMethods.length" class="text-gray-500 text-sm">
            No payment methods available. Please contact the store.
          </div>
          <div v-else class="space-y-3">
            <label
              v-if="paymentMethods.some((m) => m.method === 'cod')"
              class="flex items-center gap-3 p-4 border rounded-xl cursor-pointer"
              :class="paymentMethod === 'cod' ? 'border-primary bg-primary/5' : 'border-gray-200'"
            >
              <input
                type="radio"
                name="payment"
                value="cod"
                v-model="paymentMethod"
                class="text-primary"
              />
              <div>
                <p class="font-medium text-sm">Cash on Delivery</p>
                <p class="text-xs text-gray-500">Pay when your order arrives</p>
              </div>
            </label>
            <label
              v-if="paymentMethods.some((m) => m.method === 'esewa')"
              class="flex items-center gap-3 p-4 border rounded-xl cursor-pointer"
              :class="paymentMethod === 'esewa' ? 'border-primary bg-primary/5' : 'border-gray-200'"
            >
              <input
                type="radio"
                name="payment"
                value="esewa"
                v-model="paymentMethod"
                class="text-primary"
              />
              <div>
                <p class="font-medium text-sm">eSewa</p>
                <p class="text-xs text-gray-500">Pay securely with eSewa digital wallet</p>
              </div>
            </label>
          </div>
        </section>

        <!-- Notes -->
        <section>
          <label class="block text-sm font-medium text-gray-700 mb-1">Order notes (optional)</label>
          <textarea
            v-model="notes"
            rows="3"
            class="input w-full"
            placeholder="Any special instructions…"
          />
        </section>

        <!-- Error -->
        <p v-if="error" class="text-red-600 text-sm">{{ error }}</p>
      </div>

      <!-- Right: order summary -->
      <div class="lg:col-span-1">
        <div class="bg-gray-50 rounded-2xl p-6 sticky top-24">
          <h2 class="text-lg font-semibold text-gray-900 mb-4">Order Summary</h2>
          <ul class="space-y-3 mb-6">
            <li v-for="item in checkoutItems" :key="item.variantId" class="flex gap-3 text-sm">
              <div class="flex-1">
                <p class="font-medium text-gray-900">{{ item.productName }}</p>
                <p class="text-gray-500">{{ item.variantLabel }} × {{ item.qty }}</p>
              </div>
              <span class="font-medium">{{
                formatMoney(item.price * item.qty, item.currency)
              }}</span>
            </li>
          </ul>
          <div class="border-t border-gray-200 pt-4 flex justify-between font-semibold">
            <span>Total</span>
            <span>{{ formatMoney(checkoutSubtotal, 'NPR') }}</span>
          </div>
          <button
            @click="placeOrder"
            :disabled="placing || !paymentMethod"
            class="mt-6 w-full btn-primary disabled:opacity-50"
          >
            {{
              placing
                ? 'Placing order…'
                : paymentMethod === 'esewa'
                  ? 'Pay with eSewa'
                  : 'Place Order'
            }}
          </button>
        </div>
      </div>
    </div>

    <!-- Hidden eSewa form (auto-submitted via JS) -->
    <form v-if="esewaForm" :action="esewaForm.actionUrl" method="POST" ref="esewaFormEl">
      <input
        v-for="(val, key) in esewaForm.fields"
        :key="key"
        type="hidden"
        :name="key"
        :value="val"
      />
    </form>
  </div>
</template>

<script setup lang="ts">
import { useCustomerStore } from '~/stores/customer'
import { useCartStore } from '~/stores/cart'

definePageMeta({ middleware: 'auth' })

const { apiFetch } = useApi()
const customerStore = useCustomerStore()
const cartStore = useCartStore()
const router = useRouter()
const route = useRoute()
const esewaFormEl = ref<HTMLFormElement | null>(null)

function formatMoney(paisa: number, currency: string) {
  return `${currency} ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })}`
}

// ---- Resolve which items are being checked out ---------------------------
const selectedVariantIds = computed<string[] | null>(() => {
  const param = route.query.items
  if (!param) return null
  const raw = Array.isArray(param) ? param[0] : param
  if (!raw) return null
  const ids = raw.split(',').filter(Boolean)
  return ids.length ? ids : null
})

const checkoutItems = computed(() => {
  if (!selectedVariantIds.value) return cartStore.items
  const set = new Set(selectedVariantIds.value)
  return cartStore.items.filter((i) => set.has(i.variantId))
})

// ---- Data ----------------------------------------------------------------
interface SavedAddress {
  id: string
  label: string | null
  line1: string
  line2: string | null
  city: string
  state: string | null
  postalCode: string | null
}
interface PaymentMethodItem {
  method: string
  isEnabled: boolean
}

const { data: pageData } = await useAsyncData('checkout-init', async () => {
  const [addrs, methods] = await Promise.all([
    apiFetch<SavedAddress[]>('/customer/addresses').catch(() => [] as SavedAddress[]),
    apiFetch<PaymentMethodItem[]>('/sf/payment-methods').catch(() => [] as PaymentMethodItem[]),
  ])
  return { addresses: addrs, paymentMethods: methods }
})

const savedAddresses = computed(() => pageData.value?.addresses ?? [])
const paymentMethods = computed(() => pageData.value?.paymentMethods ?? [])

// ---- Form state ----------------------------------------------------------
const checkoutSubtotal = computed(() =>
  checkoutItems.value.reduce((s, i) => s + i.price * i.qty, 0),
)

const selectedAddressId = ref(savedAddresses.value[0]?.id ?? 'new')
const paymentMethod = ref<'cod' | 'esewa' | null>(
  (paymentMethods.value[0]?.method as 'cod' | 'esewa' | null) ?? null,
)
const newAddress = reactive({
  name: customerStore.profile?.name ?? '',
  phone: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'NP',
})
const notes = ref('')
const placing = ref(false)
const error = ref('')
const esewaForm = ref<{ actionUrl: string; fields: Record<string, string> } | null>(null)

// ---- Helpers -------------------------------------------------------------
function resolveAddress() {
  if (selectedAddressId.value !== 'new') {
    const saved = savedAddresses.value.find((a) => a.id === selectedAddressId.value)
    if (saved) {
      return {
        name: customerStore.profile?.name ?? 'Customer',
        line1: saved.line1,
        line2: saved.line2 ?? undefined,
        city: saved.city,
        state: saved.state ?? undefined,
        postalCode: saved.postalCode ?? undefined,
        country: 'NP',
      }
    }
  }
  return {
    name: newAddress.name,
    phone: newAddress.phone || undefined,
    line1: newAddress.line1,
    line2: newAddress.line2 || undefined,
    city: newAddress.city,
    state: newAddress.state || undefined,
    postalCode: newAddress.postalCode || undefined,
    country: newAddress.country || 'NP',
  }
}

// ---- Place order ---------------------------------------------------------
async function placeOrder() {
  if (!paymentMethod.value) {
    error.value = 'Please select a payment method.'
    return
  }
  const addr = resolveAddress()
  if (!addr.name || !addr.line1 || !addr.city) {
    error.value = 'Please fill in all required address fields.'
    return
  }
  error.value = ''
  placing.value = true

  try {
    const origin = window.location.origin
    const result = await apiFetch<{
      orderId: string
      orderNumber: number
      paymentInit: {
        immediate?: boolean
        formFields?: Record<string, string>
        actionUrl?: string
      }
    }>('/sf/checkout', {
      method: 'POST',
      body: {
        paymentMethod: paymentMethod.value,
        address: addr,
        notes: notes.value || undefined,
        successUrl: `${origin}/checkout/esewa-return?status=success`,
        failureUrl: `${origin}/checkout/esewa-return?status=failure`,
        variantIds: selectedVariantIds.value ?? undefined,
      },
    })

    // Sync client cart with server (checked-out items have been removed server-side)
    await cartStore.loadFromApi()

    if (result.paymentInit.immediate) {
      // COD — go to order confirmation
      await router.push(`/order/${result.orderId}`)
    } else if (result.paymentInit.formFields && result.paymentInit.actionUrl) {
      // eSewa — store orderId in sessionStorage then auto-submit form
      sessionStorage.setItem('pendingOrderId', result.orderId)
      esewaForm.value = {
        actionUrl: result.paymentInit.actionUrl,
        fields: result.paymentInit.formFields,
      }
      await nextTick()
      esewaFormEl.value?.submit()
    }
  } catch (err: unknown) {
    error.value = (err as { data?: { error?: string } })?.data?.error ?? 'Failed to place order.'
  } finally {
    placing.value = false
  }
}
</script>
