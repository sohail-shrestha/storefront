<template>
  <div class="max-w-lg mx-auto py-16 px-4 text-center">
    <div v-if="verifying" class="text-gray-500 text-sm">Verifying payment…</div>

    <div v-else-if="success" class="bg-green-50 border border-green-200 rounded-xl p-8">
      <p class="text-2xl font-bold text-green-700 mb-2">Payment successful</p>
      <p class="text-green-600 text-sm mb-6">Your invoice has been marked as paid.</p>
      <button
        class="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
        @click="router.push('/billing')"
      >
        Back to Billing
      </button>
    </div>

    <div v-else class="bg-red-50 border border-red-200 rounded-xl p-8">
      <p class="text-2xl font-bold text-red-700 mb-2">Payment failed</p>
      <p class="text-red-600 text-sm mb-6">{{ errorMsg }}</p>
      <button
        class="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700"
        @click="router.push('/billing')"
      >
        Back to Billing
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { apiFetch } from '../../composables/useApi'

const route = useRoute()
const router = useRouter()

const verifying = ref(true)
const success = ref(false)
const errorMsg = ref('Payment could not be verified. Please contact support.')

onMounted(async () => {
  const invoiceId = route.query['invoiceId'] as string | undefined
  const isSuccess = route.query['success'] === '1'
  const transactionUuid = route.query['transaction_uuid'] as string | undefined

  if (!isSuccess || !invoiceId || !transactionUuid) {
    verifying.value = false
    return
  }

  try {
    const result = await apiFetch<{ verified: boolean }>(
      `/staff/billing/esewa/verify?invoiceId=${invoiceId}&transaction_uuid=${transactionUuid}`,
    )
    success.value = result.verified
    if (!result.verified) errorMsg.value = 'eSewa reported payment as incomplete.'
  } catch {
    // success.value stays false
  } finally {
    verifying.value = false
  }
})
</script>
