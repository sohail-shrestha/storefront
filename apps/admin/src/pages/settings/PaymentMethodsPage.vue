<template>
  <div class="max-w-4xl mx-auto px-4 py-8">
    <h1 class="text-2xl font-bold text-gray-900 mb-8">Payment Methods</h1>

    <div v-if="loading" class="text-gray-500 text-sm">Loading payment settings…</div>

    <div v-else class="space-y-6">
      <!-- Success / error banners -->
      <div
        v-if="successMsg"
        class="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm text-green-700"
      >
        {{ successMsg }}
      </div>
      <div
        v-if="errorMsg"
        class="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700"
      >
        {{ errorMsg }}
      </div>

      <!-- Cash on Delivery -->
      <section class="bg-white border border-gray-200 rounded-xl p-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h2 class="font-semibold text-gray-900">Cash on Delivery</h2>
            <p class="text-sm text-gray-500 mt-0.5">
              Customer pays in cash when the order is delivered.
            </p>
          </div>
          <label class="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" v-model="cod.enabled" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"
            ></div>
            <span class="ml-3 text-sm font-medium text-gray-700">{{
              cod.enabled ? 'Enabled' : 'Disabled'
            }}</span>
          </label>
        </div>
        <div class="flex justify-end">
          <button @click="saveCod" :disabled="cod.saving" class="btn-primary text-sm">
            {{ cod.saving ? 'Saving…' : 'Save' }}
          </button>
        </div>
      </section>

      <!-- eSewa -->
      <section class="bg-white border border-gray-200 rounded-xl p-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h2 class="font-semibold text-gray-900">eSewa</h2>
            <p class="text-sm text-gray-500 mt-0.5">Accept payments via eSewa digital wallet.</p>
          </div>
          <label class="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" v-model="esewa.enabled" class="sr-only peer" />
            <div
              class="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"
            ></div>
            <span class="ml-3 text-sm font-medium text-gray-700">{{
              esewa.enabled ? 'Enabled' : 'Disabled'
            }}</span>
          </label>
        </div>

        <div v-if="esewa.enabled" class="space-y-4 mb-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Merchant Code</label>
            <input
              v-model="esewa.merchantCode"
              type="text"
              placeholder="e.g. EPAYTEST"
              class="input w-full"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Secret Key</label>
            <div class="relative">
              <input
                v-model="esewa.secretKey"
                :type="showSecret ? 'text' : 'password'"
                placeholder="Enter secret key"
                class="input w-full pr-20"
              />
              <button
                type="button"
                @click="showSecret = !showSecret"
                class="absolute inset-y-0 right-0 px-3 text-xs text-gray-500 hover:text-gray-700"
              >
                {{ showSecret ? 'Hide' : 'Show' }}
              </button>
            </div>
          </div>
        </div>

        <div class="flex justify-end">
          <button @click="saveEsewa" :disabled="esewa.saving" class="btn-primary text-sm">
            {{ esewa.saving ? 'Saving…' : 'Save' }}
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { apiFetch } from '../../composables/useApi'

interface PaymentConfig {
  method: string
  isEnabled: boolean
  config?: { merchantCode?: string; secretKey?: string }
}

const loading = ref(true)
const successMsg = ref('')
const errorMsg = ref('')
const showSecret = ref(false)

const cod = reactive({ enabled: false, saving: false })
const esewa = reactive({ enabled: false, merchantCode: '', secretKey: '', saving: false })

function showSuccess(msg: string) {
  successMsg.value = msg
  errorMsg.value = ''
  setTimeout(() => {
    successMsg.value = ''
  }, 3000)
}

function showError(msg: string) {
  errorMsg.value = msg
  successMsg.value = ''
  setTimeout(() => {
    errorMsg.value = ''
  }, 3000)
}

onMounted(async () => {
  try {
    const configs = await apiFetch<PaymentConfig[]>('/staff/payment-configs')
    for (const c of configs) {
      if (c.method === 'cod') {
        cod.enabled = c.isEnabled
      } else if (c.method === 'esewa') {
        esewa.enabled = c.isEnabled
        esewa.merchantCode = c.config?.merchantCode ?? ''
        esewa.secretKey = c.config?.secretKey ?? ''
      }
    }
  } catch (err: unknown) {
    const e = err as Error
    showError(e.message ?? 'Failed to load payment settings')
  } finally {
    loading.value = false
  }
})

async function saveCod() {
  cod.saving = true
  try {
    await apiFetch('/staff/payment-configs', {
      method: 'PUT',
      body: JSON.stringify({ method: 'cod', isEnabled: cod.enabled }),
    })
    showSuccess('Cash on Delivery settings saved.')
  } catch (err: unknown) {
    const e = err as Error
    showError(e.message ?? 'Failed to save')
  } finally {
    cod.saving = false
  }
}

async function saveEsewa() {
  if (esewa.enabled) {
    if (!esewa.merchantCode.trim() || !esewa.secretKey.trim()) {
      showError('Merchant Code and Secret Key are required when eSewa is enabled.')
      return
    }
  }
  esewa.saving = true
  try {
    const body: Record<string, unknown> = { method: 'esewa', isEnabled: esewa.enabled }
    if (esewa.enabled) {
      body['config'] = {
        merchantCode: esewa.merchantCode.trim(),
        secretKey: esewa.secretKey.trim(),
      }
    }
    await apiFetch('/staff/payment-configs', {
      method: 'PUT',
      body: JSON.stringify(body),
    })
    showSuccess('eSewa settings saved.')
  } catch (err: unknown) {
    const e = err as Error
    showError(e.message ?? 'Failed to save')
  } finally {
    esewa.saving = false
  }
}
</script>
