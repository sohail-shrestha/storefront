<template>
  <div class="max-w-2xl mx-auto py-8 px-6">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Platform Settings</h1>

    <div v-if="loading" class="text-gray-400 text-sm py-8 text-center">Loading…</div>

    <form v-else class="space-y-4" @submit.prevent="save">
      <div
        v-if="successMsg"
        class="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700"
      >
        {{ successMsg }}
      </div>
      <div
        v-if="errorMsg"
        class="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700"
      >
        {{ errorMsg }}
      </div>

      <div class="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <p class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          Grace Periods
        </p>

        <div>
          <label class="block text-xs font-medium text-gray-700 mb-1">Over-limit grace days</label>
          <input
            v-model="fields['over_limit_grace_days']"
            type="number"
            min="1"
            class="input max-w-[120px]"
          />
          <p class="text-xs text-gray-400 mt-1">
            Days before suspension after going over plan limit.
          </p>
        </div>

        <div>
          <label class="block text-xs font-medium text-gray-700 mb-1"
            >Unpaid invoice grace days</label
          >
          <input
            v-model="fields['unpaid_grace_days']"
            type="number"
            min="1"
            class="input max-w-[120px]"
          />
          <p class="text-xs text-gray-400 mt-1">Days after invoice due date before suspension.</p>
        </div>
      </div>

      <div class="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <p class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">
          eSewa Credentials (platform)
        </p>
        <div>
          <label class="block text-xs font-medium text-gray-700 mb-1">Merchant Code</label>
          <input
            v-model="fields['platform_esewa_merchant_code']"
            class="input"
            placeholder="EPAYTEST"
          />
        </div>
        <div>
          <label class="block text-xs font-medium text-gray-700 mb-1">Secret Key</label>
          <input
            v-model="fields['platform_esewa_secret_key']"
            type="password"
            class="input"
            placeholder="••••••••"
          />
        </div>
      </div>

      <div class="flex gap-2">
        <button type="submit" class="btn-primary" :disabled="saving">
          {{ saving ? 'Saving…' : 'Save settings' }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { saApiFetch } from '../composables/useApi'

const loading = ref(true)
const saving = ref(false)
const successMsg = ref('')
const errorMsg = ref('')

const KNOWN_KEYS = [
  'over_limit_grace_days',
  'unpaid_grace_days',
  'platform_esewa_merchant_code',
  'platform_esewa_secret_key',
]

const fields = ref<Record<string, string>>({
  over_limit_grace_days: '14',
  unpaid_grace_days: '7',
  platform_esewa_merchant_code: '',
  platform_esewa_secret_key: '',
})

onMounted(async () => {
  try {
    const all = await saApiFetch<Record<string, string>>('/superadmin/settings')
    for (const key of KNOWN_KEYS) {
      if (all[key] !== undefined) fields.value[key] = all[key]!
    }
  } finally {
    loading.value = false
  }
})

async function save() {
  saving.value = true
  successMsg.value = ''
  errorMsg.value = ''
  try {
    await saApiFetch('/superadmin/settings', {
      method: 'PATCH',
      body: JSON.stringify(fields.value),
    })
    successMsg.value = 'Settings saved.'
  } catch (e: unknown) {
    errorMsg.value = e instanceof Error ? e.message : 'Failed to save'
  } finally {
    saving.value = false
  }
}
</script>
