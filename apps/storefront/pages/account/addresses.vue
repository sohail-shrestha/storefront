<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <div class="flex items-center gap-4 mb-8">
      <NuxtLink to="/account" class="text-gray-400 hover:text-gray-600">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M15 19l-7-7 7-7"
          />
        </svg>
      </NuxtLink>
      <h1 class="text-3xl font-bold text-gray-900">Addresses</h1>
    </div>

    <!-- Add new address form -->
    <div class="bg-white border border-gray-200 rounded-xl p-6 mb-8">
      <h2 class="font-semibold text-gray-900 mb-4">
        {{ editingId ? 'Edit Address' : 'Add New Address' }}
      </h2>
      <form class="grid grid-cols-1 sm:grid-cols-2 gap-4" @submit.prevent="saveAddress">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Label (optional)</label>
          <input
            v-model="form.label"
            type="text"
            placeholder="e.g. Home, Office"
            class="input-field"
          />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Address line 1 *</label>
          <input v-model="form.line1" type="text" required class="input-field" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Address line 2</label>
          <input v-model="form.line2" type="text" class="input-field" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">City *</label>
          <input v-model="form.city" type="text" required class="input-field" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">State / Province *</label>
          <input v-model="form.state" type="text" required class="input-field" />
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Postal code *</label>
          <input v-model="form.postalCode" type="text" required class="input-field" />
        </div>
        <div class="sm:col-span-2 flex items-center gap-2">
          <input
            id="isDefault"
            v-model="form.isDefault"
            type="checkbox"
            class="rounded border-gray-300 text-primary"
          />
          <label for="isDefault" class="text-sm text-gray-700">Set as default address</label>
        </div>
        <p v-if="formError" class="sm:col-span-2 text-sm text-red-500">{{ formError }}</p>
        <div class="sm:col-span-2 flex gap-3">
          <button
            type="submit"
            :disabled="saving"
            class="bg-primary text-white px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-primary-hover transition-colors disabled:opacity-60"
          >
            {{ saving ? 'Saving…' : editingId ? 'Update' : 'Add Address' }}
          </button>
          <button
            v-if="editingId"
            type="button"
            class="border border-gray-300 px-6 py-2.5 rounded-lg text-sm font-medium hover:border-primary text-gray-600"
            @click="cancelEdit"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>

    <!-- Saved addresses -->
    <div v-if="addresses.length" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div
        v-for="addr in addresses"
        :key="addr.id"
        :class="[
          'bg-white border rounded-xl p-5',
          addr.isDefault ? 'border-primary' : 'border-gray-200',
        ]"
      >
        <div class="flex justify-between items-start mb-2">
          <span class="text-sm font-semibold text-gray-900">
            {{ addr.label ?? 'Address' }}
          </span>
          <span
            v-if="addr.isDefault"
            class="text-xs text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-full"
          >
            Default
          </span>
        </div>
        <address class="not-italic text-sm text-gray-600 leading-relaxed mb-4">
          {{ addr.line1 }}<br />
          <span v-if="addr.line2">{{ addr.line2 }}<br /></span>
          {{ addr.city }}, {{ addr.state }} {{ addr.postalCode }}<br />
          {{ addr.country }}
        </address>
        <div class="flex gap-3 text-xs">
          <button
            v-if="!addr.isDefault"
            class="text-gray-400 hover:text-primary transition-colors"
            @click="setDefault(addr.id)"
          >
            Set default
          </button>
          <button
            class="text-gray-400 hover:text-primary transition-colors"
            @click="startEdit(addr)"
          >
            Edit
          </button>
          <button
            class="text-gray-400 hover:text-red-500 transition-colors"
            @click="deleteAddress(addr.id)"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
    <p v-else class="text-sm text-gray-400 text-center py-8">No addresses saved yet.</p>
  </div>
</template>

<script setup lang="ts">
import type { CustomerAddress } from '~/stores/customer'

definePageMeta({ middleware: 'auth' })

const { apiFetch } = useApi()
const tenant = useTenant()

interface AddressForm {
  label: string
  line1: string
  line2: string
  city: string
  state: string
  postalCode: string
  isDefault: boolean
}

const addresses = ref<CustomerAddress[]>([])
const editingId = ref<string | null>(null)
const saving = ref(false)
const formError = ref('')

const form = reactive<AddressForm>({
  label: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  isDefault: false,
})

function resetForm() {
  form.label = ''
  form.line1 = ''
  form.line2 = ''
  form.city = ''
  form.state = ''
  form.postalCode = ''
  form.isDefault = false
  editingId.value = null
  formError.value = ''
}

function startEdit(addr: CustomerAddress) {
  editingId.value = addr.id
  form.label = addr.label ?? ''
  form.line1 = addr.line1
  form.line2 = addr.line2 ?? ''
  form.city = addr.city
  form.state = addr.state
  form.postalCode = addr.postalCode
  form.isDefault = addr.isDefault
}

function cancelEdit() {
  resetForm()
}

async function fetchAddresses() {
  addresses.value = await apiFetch<CustomerAddress[]>('/customer/addresses')
}

async function saveAddress() {
  saving.value = true
  formError.value = ''
  try {
    if (editingId.value) {
      await apiFetch(`/customer/addresses/${editingId.value}`, {
        method: 'PATCH',
        body: form,
      })
    } else {
      await apiFetch('/customer/addresses', {
        method: 'POST',
        body: form,
      })
    }
    await fetchAddresses()
    resetForm()
  } catch (err: unknown) {
    const e = err as { data?: { error?: string }; message?: string }
    formError.value = e?.data?.error ?? e?.message ?? 'Failed to save address.'
  } finally {
    saving.value = false
  }
}

async function deleteAddress(id: string) {
  if (!confirm('Delete this address?')) return
  await apiFetch(`/customer/addresses/${id}`, { method: 'DELETE' })
  await fetchAddresses()
}

async function setDefault(id: string) {
  await apiFetch(`/customer/addresses/${id}/default`, { method: 'PUT' })
  await fetchAddresses()
}

onMounted(() => void fetchAddresses())

useHead({
  title: computed(() => `Addresses — ${tenant.value?.name ?? 'Store'}`),
})
</script>

<style scoped>
.input-field {
  @apply w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary;
}
</style>
