<template>
  <div class="max-w-4xl mx-auto py-8 px-6">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-bold text-gray-900">Plans</h1>
      <button class="btn-primary" @click="openCreate">+ New Plan</button>
    </div>

    <div v-if="loading" class="text-gray-400 text-sm py-8 text-center">Loading…</div>

    <div v-else class="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <table class="w-full text-sm">
        <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
          <tr>
            <th class="text-left px-5 py-3">Name</th>
            <th class="text-right px-5 py-3">Price (NPR)</th>
            <th class="text-right px-5 py-3">Visitor Limit</th>
            <th class="text-center px-5 py-3">Page Builder</th>
            <th class="px-5 py-3" />
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="p in plans" :key="p.id" class="hover:bg-gray-50">
            <td class="px-5 py-3">
              <p class="font-medium text-gray-900">{{ p.name }}</p>
              <p class="text-xs text-gray-400">{{ p.description }}</p>
            </td>
            <td class="px-5 py-3 text-right font-medium">{{ fmtNPR(p.priceNPR) }}</td>
            <td class="px-5 py-3 text-right text-gray-600">
              {{ p.visitorLimit.toLocaleString() }}
            </td>
            <td class="px-5 py-3 text-center">
              <span :class="p.pageBuilderEnabled ? 'text-green-600' : 'text-gray-300'">
                {{ p.pageBuilderEnabled ? '✓' : '✗' }}
              </span>
            </td>
            <td class="px-5 py-3 text-right">
              <button
                class="text-indigo-600 hover:text-indigo-800 text-xs font-medium"
                @click="openEdit(p)"
              >
                Edit
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Modal -->
    <div
      v-if="showModal"
      class="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
    >
      <div class="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h2 class="text-lg font-bold mb-4">{{ editingId ? 'Edit Plan' : 'New Plan' }}</h2>

        <div
          v-if="formError"
          class="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 mb-4"
        >
          {{ formError }}
        </div>

        <form class="space-y-3" @submit.prevent="savePlan">
          <div>
            <label class="block text-xs font-medium text-gray-700 mb-1">Name</label>
            <input v-model="form.name" class="input" required />
          </div>
          <div>
            <label class="block text-xs font-medium text-gray-700 mb-1">Description</label>
            <input v-model="form.description" class="input" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-gray-700 mb-1">Price (paisa)</label>
              <input v-model.number="form.priceNPR" type="number" min="0" class="input" required />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-700 mb-1">Visitor Limit</label>
              <input
                v-model.number="form.visitorLimit"
                type="number"
                min="1"
                class="input"
                required
              />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-gray-700 mb-1">Max Staff Users</label>
              <input v-model.number="form.maxStaffUsers" type="number" min="1" class="input" />
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-700 mb-1">Max Products</label>
              <input v-model.number="form.maxProducts" type="number" min="1" class="input" />
            </div>
          </div>
          <div class="flex items-center gap-2">
            <input id="pb" v-model="form.pageBuilderEnabled" type="checkbox" class="rounded" />
            <label for="pb" class="text-sm text-gray-700">Page Builder enabled</label>
          </div>

          <div class="flex gap-2 pt-2">
            <button type="submit" class="btn-primary flex-1" :disabled="saving">
              {{ saving ? 'Saving…' : 'Save' }}
            </button>
            <button type="button" class="btn-secondary flex-1" @click="closeModal">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { saApiFetch } from '../composables/useApi'

interface Plan {
  id: string
  name: string
  description: string | null
  priceNPR: number
  visitorLimit: number
  pageBuilderEnabled: boolean
  maxStaffUsers: number
  maxProducts: number
  displayOrder: number
}

const loading = ref(true)
const saving = ref(false)
const plans = ref<Plan[]>([])
const showModal = ref(false)
const editingId = ref<string | null>(null)
const formError = ref('')

const defaultForm = () => ({
  name: '',
  description: '',
  priceNPR: 0,
  visitorLimit: 1000,
  pageBuilderEnabled: false,
  maxStaffUsers: 3,
  maxProducts: 100,
  displayOrder: 0,
})

const form = ref(defaultForm())

function fmtNPR(paisa: number) {
  return 'NPR ' + (paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })
}

async function load() {
  loading.value = true
  try {
    plans.value = await saApiFetch<Plan[]>('/superadmin/plans')
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  form.value = defaultForm()
  formError.value = ''
  showModal.value = true
}

function openEdit(plan: Plan) {
  editingId.value = plan.id
  form.value = {
    name: plan.name,
    description: plan.description ?? '',
    priceNPR: plan.priceNPR,
    visitorLimit: plan.visitorLimit,
    pageBuilderEnabled: plan.pageBuilderEnabled,
    maxStaffUsers: plan.maxStaffUsers,
    maxProducts: plan.maxProducts,
    displayOrder: plan.displayOrder,
  }
  formError.value = ''
  showModal.value = true
}

function closeModal() {
  showModal.value = false
}

async function savePlan() {
  saving.value = true
  formError.value = ''
  try {
    if (editingId.value) {
      await saApiFetch(`/superadmin/plans/${editingId.value}`, {
        method: 'PATCH',
        body: JSON.stringify(form.value),
      })
    } else {
      await saApiFetch('/superadmin/plans', {
        method: 'POST',
        body: JSON.stringify(form.value),
      })
    }
    closeModal()
    await load()
  } catch (e: unknown) {
    formError.value = e instanceof Error ? e.message : 'Failed to save plan'
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
