<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">Shopping Cart</h1>

    <div v-if="cartStore.items.length" class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- Cart items list -->
      <div class="lg:col-span-2 space-y-4">
        <div
          v-for="item in cartStore.items"
          :key="item.variantId"
          class="flex gap-4 bg-white border border-gray-200 rounded-xl p-4"
        >
          <!-- Image -->
          <div class="w-20 h-20 shrink-0 bg-gray-100 rounded-lg overflow-hidden">
            <img
              v-if="item.imageUrl"
              :src="item.imageUrl"
              :alt="item.productName"
              class="w-full h-full object-cover"
            />
          </div>

          <!-- Details -->
          <div class="flex-1 min-w-0">
            <NuxtLink
              :to="`/product/${item.productSlug}`"
              class="font-medium text-gray-900 hover:text-primary line-clamp-1"
            >
              {{ item.productName }}
            </NuxtLink>
            <p class="text-sm text-gray-500">{{ item.variantLabel }}</p>
            <p class="text-sm font-semibold text-gray-900 mt-1">{{ formatPrice(item.price) }}</p>
          </div>

          <!-- Qty + remove -->
          <div class="flex flex-col items-end gap-2 shrink-0">
            <div class="flex items-center border border-gray-200 rounded-lg">
              <button
                class="px-2 py-1 text-gray-500 hover:text-gray-900 disabled:opacity-30 text-lg leading-none"
                :disabled="item.qty <= 1"
                @click="cartStore.updateQty(item.variantId, item.qty - 1)"
              >
                −
              </button>
              <span class="px-3 py-1 text-sm font-medium">{{ item.qty }}</span>
              <button
                class="px-2 py-1 text-gray-500 hover:text-gray-900 disabled:opacity-30 text-lg leading-none"
                :disabled="item.qty >= item.stockQty"
                @click="cartStore.updateQty(item.variantId, item.qty + 1)"
              >
                +
              </button>
            </div>
            <button
              class="text-xs text-red-400 hover:text-red-600 transition-colors"
              @click="cartStore.removeItem(item.variantId)"
            >
              Remove
            </button>
          </div>
        </div>
      </div>

      <!-- Order summary -->
      <div class="lg:col-span-1">
        <div class="bg-gray-50 border border-gray-200 rounded-xl p-6 sticky top-20">
          <h2 class="font-semibold text-gray-900 mb-4">Order Summary</h2>

          <div class="space-y-2 text-sm text-gray-600 mb-4">
            <div class="flex justify-between">
              <span
                >Subtotal ({{ cartStore.totalQty }} item{{
                  cartStore.totalQty !== 1 ? 's' : ''
                }})</span
              >
              <span class="font-medium text-gray-900">{{ formatPrice(cartStore.subtotal) }}</span>
            </div>
            <div class="flex justify-between text-gray-400 italic text-xs">
              <span>Shipping</span>
              <span>Calculated at checkout</span>
            </div>
          </div>

          <div class="border-t border-gray-200 pt-3 mb-6">
            <div class="flex justify-between font-semibold text-gray-900">
              <span>Total</span>
              <span>{{ formatPrice(cartStore.subtotal) }}</span>
            </div>
          </div>

          <NuxtLink
            to="/checkout"
            class="block w-full bg-primary text-white text-center py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
          >
            Proceed to Checkout
          </NuxtLink>

          <NuxtLink
            to="/search"
            class="block w-full text-center text-sm text-gray-500 hover:text-primary mt-3 transition-colors"
          >
            Continue Shopping
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- Empty cart -->
    <div v-else class="text-center py-20">
      <svg
        class="w-16 h-16 text-gray-200 mx-auto mb-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
          d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
        />
      </svg>
      <h2 class="text-xl font-semibold text-gray-700 mb-2">Your cart is empty</h2>
      <p class="text-gray-400 mb-6">Start shopping to add items.</p>
      <NuxtLink
        to="/search"
        class="inline-block bg-primary text-white px-8 py-3 rounded-lg font-semibold hover:bg-primary-hover transition-colors"
      >
        Browse Products
      </NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatMoney } from '@storefront/shared/dist/money.js'

const cartStore = useCartStore()
const tenant = useTenant()

function formatPrice(paisa: number): string {
  return formatMoney(paisa, 'NPR', 'ne-NP')
}

useHead({
  title: computed(() => `Cart — ${tenant.value?.name ?? 'Store'}`),
})
</script>
