<template>
  <div class="max-w-5xl mx-auto py-8 px-6">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Audit Log</h1>

    <!-- Filters -->
    <div class="flex flex-wrap gap-3 mb-5">
      <input
        v-model="entityIdFilter"
        class="input max-w-xs"
        placeholder="Entity ID…"
        @keydown.enter="load"
      />
      <select v-model="entityTypeFilter" class="input max-w-[160px]" @change="load">
        <option value="">All types</option>
        <option value="tenant">Tenant</option>
        <option value="plan">Plan</option>
        <option value="invoice">Invoice</option>
        <option value="settings">Settings</option>
      </select>
      <button class="btn-secondary py-1 px-3 text-sm" @click="load">Search</button>
    </div>

    <div v-if="loading" class="text-gray-400 text-sm py-8 text-center">Loading…</div>

    <template v-else>
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table class="w-full text-sm">
          <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
            <tr>
              <th class="text-left px-5 py-3">Action</th>
              <th class="text-left px-5 py-3">Entity</th>
              <th class="text-left px-5 py-3">Admin</th>
              <th class="text-left px-5 py-3">When</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="entry in logs" :key="entry.id" class="hover:bg-gray-50">
              <td class="px-5 py-3 font-mono text-xs text-gray-800">{{ entry.action }}</td>
              <td class="px-5 py-3 text-xs text-gray-500">
                {{ entry.entityType
                }}<span v-if="entry.entityId" class="ml-1 text-gray-400">{{
                  entry.entityId.slice(0, 8)
                }}</span>
              </td>
              <td class="px-5 py-3 text-xs text-gray-600">{{ entry.admin.name }}</td>
              <td class="px-5 py-3 text-xs text-gray-400">{{ fmtDate(entry.createdAt) }}</td>
            </tr>
          </tbody>
        </table>

        <div v-if="!logs.length" class="text-center text-gray-400 text-sm py-8">
          No entries found.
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
import { saApiFetch } from '../composables/useApi'

interface AuditEntry {
  id: string
  action: string
  entityType: string
  entityId: string | null
  createdAt: string
  admin: { name: string; email: string }
}

const loading = ref(true)
const logs = ref<AuditEntry[]>([])
const total = ref(0)
const page = ref(1)
const limit = 50
const entityIdFilter = ref('')
const entityTypeFilter = ref('')

async function load() {
  loading.value = true
  try {
    const params = new URLSearchParams({ page: String(page.value), limit: String(limit) })
    if (entityTypeFilter.value) params.set('entityType', entityTypeFilter.value)
    if (entityIdFilter.value) params.set('entityId', entityIdFilter.value)
    const data = await saApiFetch<{ logs: AuditEntry[]; total: number }>(
      `/superadmin/audit-log?${params.toString()}`,
    )
    logs.value = data.logs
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
  return new Date(d).toLocaleString('en-NP')
}

onMounted(load)
</script>
