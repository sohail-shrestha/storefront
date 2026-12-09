<template>
  <div class="max-w-6xl mx-auto py-8 px-6">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Tenants</h1>

    <!-- Filters -->
    <div class="flex flex-wrap gap-3 mb-5">
      <input
        v-model="search"
        type="search"
        class="input max-w-xs"
        placeholder="Search name or slug…"
        @input="debouncedLoad"
      />
      <select v-model="statusFilter" class="input max-w-[160px]" @change="load">
        <option value="">All statuses</option>
        <option value="active">Active</option>
        <option value="suspended">Suspended</option>
        <option value="cancelled">Cancelled</option>
      </select>
    </div>

    <div v-if="loading" class="text-gray-400 text-sm py-8 text-center">Loading…</div>

    <template v-else>
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table class="w-full text-sm">
          <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
            <tr>
              <th class="text-left px-5 py-3">Tenant</th>
              <th class="text-left px-5 py-3">Plan</th>
              <th class="text-center px-5 py-3">Status</th>
              <th class="text-center px-5 py-3">Invoice</th>
              <th class="text-left px-5 py-3">Created</th>
              <th class="px-5 py-3" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="t in tenants" :key="t.id" class="hover:bg-gray-50">
              <td class="px-5 py-3">
                <p class="font-medium text-gray-900">{{ t.name }}</p>
                <p class="text-xs text-gray-400">{{ t.slug }}</p>
              </td>
              <td class="px-5 py-3 text-gray-600">{{ t.subscription?.plan?.name ?? '—' }}</td>
              <td class="px-5 py-3 text-center">
                <span
                  class="inline-block px-2 py-0.5 rounded-full text-xs font-medium"
                  :class="{
                    'bg-green-100 text-green-700': t.status === 'active' && !t.overLimitSince,
                    'bg-yellow-100 text-yellow-700': t.status === 'active' && t.overLimitSince,
                    'bg-red-100 text-red-700': t.status === 'suspended',
                    'bg-gray-100 text-gray-500': t.status === 'cancelled',
                  }"
                >
                  {{ t.overLimitSince && t.status === 'active' ? 'over limit' : t.status }}
                </span>
              </td>
              <td class="px-5 py-3 text-center">
                <span v-if="t.hasUnpaidInvoice" class="text-xs text-red-600 font-medium"
                  >Unpaid</span
                >
                <span v-else class="text-xs text-gray-400">—</span>
              </td>
              <td class="px-5 py-3 text-gray-500 text-xs">{{ fmtDate(t.createdAt) }}</td>
              <td class="px-5 py-3 text-right">
                <RouterLink
                  :to="`/tenants/${t.id}`"
                  class="text-indigo-600 hover:text-indigo-800 text-xs font-medium"
                >
                  View
                </RouterLink>
              </td>
            </tr>
          </tbody>
        </table>

        <div v-if="!tenants.length" class="text-center text-gray-400 text-sm py-8">
          No tenants found.
        </div>
      </div>

      <!-- Pagination -->
      <div
        v-if="total > limit"
        class="flex justify-between items-center mt-4 text-sm text-gray-500"
      >
        <span
          >Showing {{ (page - 1) * limit + 1 }}–{{ Math.min(page * limit, total) }} of
          {{ total }}</span
        >
        <div class="flex gap-2">
          <button class="btn-secondary py-1 px-3" :disabled="page <= 1" @click="changePage(-1)">
            Prev
          </button>
          <button
            class="btn-secondary py-1 px-3"
            :disabled="page * limit >= total"
            @click="changePage(1)"
          >
            Next
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { saApiFetch } from '../composables/useApi'

interface TenantRow {
  id: string
  slug: string
  name: string
  status: string
  overLimitSince: string | null
  createdAt: string
  hasUnpaidInvoice: boolean
  subscription: {
    status: string
    plan: { id: string; name: string; priceNPR: number } | null
  } | null
}

const loading = ref(true)
const tenants = ref<TenantRow[]>([])
const total = ref(0)
const page = ref(1)
const limit = 20
const search = ref('')
const statusFilter = ref('')

let debounceTimer: ReturnType<typeof setTimeout> | null = null
function debouncedLoad() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    page.value = 1
    void load()
  }, 300)
}

async function load() {
  loading.value = true
  try {
    const params = new URLSearchParams({
      page: String(page.value),
      limit: String(limit),
    })
    if (statusFilter.value) params.set('status', statusFilter.value)
    if (search.value) params.set('search', search.value)

    const data = await saApiFetch<{ tenants: TenantRow[]; total: number }>(
      `/superadmin/tenants?${params.toString()}`,
    )
    tenants.value = data.tenants
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function changePage(dir: number) {
  page.value += dir
  void load()
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-NP', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

onMounted(load)
</script>
