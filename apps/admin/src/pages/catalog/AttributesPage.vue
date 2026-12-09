<template>
  <div class="p-6 max-w-4xl mx-auto">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-semibold text-gray-900">Attributes</h1>
      <button
        class="inline-flex items-center px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700"
        @click="openCreate"
      >
        + New Attribute
      </button>
    </div>

    <div v-if="error" class="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{{ error }}</div>

    <div v-if="loading" class="text-gray-500 text-sm">Loading…</div>

    <div v-else class="space-y-4">
      <div v-for="attr in attributes" :key="attr.id" class="border border-gray-200 rounded-lg p-4">
        <div class="flex items-center justify-between">
          <div>
            <span class="font-medium text-gray-900">{{ attr.name }}</span>
            <span class="ml-2 text-xs text-gray-500 capitalize bg-gray-100 px-2 py-0.5 rounded">{{
              attr.type
            }}</span>
          </div>
          <div class="flex gap-2">
            <button class="text-sm text-indigo-600 hover:underline" @click="openEdit(attr)">
              Edit
            </button>
            <button class="text-sm text-red-600 hover:underline" @click="deleteAttr(attr.id)">
              Delete
            </button>
          </div>
        </div>

        <!-- Attribute values -->
        <div class="mt-3">
          <div class="flex flex-wrap gap-2">
            <span
              v-for="val in attr.values"
              :key="val.id"
              class="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 rounded text-xs"
            >
              <span
                v-if="val.colorHex"
                class="inline-block w-3 h-3 rounded-full border border-gray-300"
                :style="{ background: val.colorHex }"
              />
              {{ val.value }}
              <button
                class="text-gray-400 hover:text-red-500 ml-1"
                @click="deleteValue(attr.id, val.id)"
              >
                ×
              </button>
            </span>
            <button class="text-xs text-indigo-600 hover:underline" @click="openAddValue(attr)">
              + Value
            </button>
          </div>
        </div>
      </div>

      <p v-if="!attributes.length" class="text-gray-400 text-sm">No attributes yet.</p>
    </div>

    <!-- Create / Edit attribute modal -->
    <div
      v-if="modal.open"
      class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      @click.self="modal.open = false"
    >
      <div class="bg-white rounded-lg shadow-lg p-6 w-full max-w-sm">
        <h2 class="text-lg font-semibold mb-4">
          {{ modal.id ? 'Edit Attribute' : 'New Attribute' }}
        </h2>
        <div class="space-y-3">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              v-model="modal.name"
              type="text"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select
              v-model="modal.type"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            >
              <option value="text">Text</option>
              <option value="color">Color</option>
              <option value="number">Number</option>
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-5">
          <button
            class="px-3 py-2 text-sm text-gray-600 hover:text-gray-900"
            @click="modal.open = false"
          >
            Cancel
          </button>
          <button
            class="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700"
            :disabled="saving"
            @click="save"
          >
            {{ saving ? 'Saving…' : 'Save' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Add value modal -->
    <div
      v-if="valueModal.open"
      class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      @click.self="valueModal.open = false"
    >
      <div class="bg-white rounded-lg shadow-lg p-6 w-full max-w-sm">
        <h2 class="text-lg font-semibold mb-4">Add Value to "{{ valueModal.attrName }}"</h2>
        <div class="space-y-3">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Value</label>
            <input
              v-model="valueModal.value"
              type="text"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
          <div v-if="valueModal.showColor">
            <label class="block text-sm font-medium text-gray-700 mb-1">Color hex</label>
            <input
              v-model="valueModal.colorHex"
              type="color"
              class="w-10 h-8 border border-gray-300 rounded cursor-pointer"
            />
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-5">
          <button
            class="px-3 py-2 text-sm text-gray-600 hover:text-gray-900"
            @click="valueModal.open = false"
          >
            Cancel
          </button>
          <button
            class="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700"
            :disabled="saving"
            @click="saveValue"
          >
            {{ saving ? 'Saving…' : 'Add' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, reactive } from 'vue'
import { apiFetch } from '../../composables/useApi.js'

interface AttrValue {
  id: string
  value: string
  colorHex?: string
  sortOrder: number
}
interface Attribute {
  id: string
  name: string
  type: string
  values: AttrValue[]
}

const attributes = ref<Attribute[]>([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')

const modal = reactive({
  open: false,
  id: '',
  name: '',
  type: 'text',
})

const valueModal = reactive({
  open: false,
  attrId: '',
  attrName: '',
  showColor: false,
  value: '',
  colorHex: '#000000',
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    attributes.value = await apiFetch<Attribute[]>('/catalog/attributes')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function openCreate() {
  modal.open = true
  modal.id = ''
  modal.name = ''
  modal.type = 'text'
}

function openEdit(attr: Attribute) {
  modal.open = true
  modal.id = attr.id
  modal.name = attr.name
  modal.type = attr.type
}

async function save() {
  saving.value = true
  try {
    if (modal.id) {
      await apiFetch(`/catalog/attributes/${modal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: modal.name, type: modal.type }),
      })
    } else {
      await apiFetch('/catalog/attributes', {
        method: 'POST',
        body: JSON.stringify({ name: modal.name, type: modal.type }),
      })
    }
    modal.open = false
    await load()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

async function deleteAttr(id: string) {
  if (!confirm('Delete this attribute? This will remove all its values.')) return
  try {
    await apiFetch(`/catalog/attributes/${id}`, { method: 'DELETE' })
    await load()
  } catch (e) {
    error.value = (e as Error).message
  }
}

function openAddValue(attr: Attribute) {
  valueModal.open = true
  valueModal.attrId = attr.id
  valueModal.attrName = attr.name
  valueModal.showColor = attr.type === 'color'
  valueModal.value = ''
  valueModal.colorHex = '#000000'
}

async function saveValue() {
  saving.value = true
  try {
    await apiFetch(`/catalog/attributes/${valueModal.attrId}/values`, {
      method: 'POST',
      body: JSON.stringify({
        value: valueModal.value,
        ...(valueModal.showColor ? { colorHex: valueModal.colorHex } : {}),
      }),
    })
    valueModal.open = false
    await load()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

async function deleteValue(attrId: string, valueId: string) {
  if (!confirm('Delete this value?')) return
  try {
    await apiFetch(`/catalog/attributes/${attrId}/values/${valueId}`, { method: 'DELETE' })
    await load()
  } catch (e) {
    error.value = (e as Error).message
  }
}

onMounted(load)
</script>
