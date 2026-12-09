<template>
  <div class="max-w-5xl mx-auto py-8 px-6">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Dashboard</h1>

    <div v-if="loading" class="text-gray-400 text-sm">Loading…</div>

    <template v-else-if="stats">
      <!-- Tenant stats -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div
          v-for="card in tenantCards"
          :key="card.label"
          class="bg-white rounded-xl border border-gray-200 p-4"
        >
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">{{ card.label }}</p>
          <p class="text-3xl font-bold" :class="card.color">{{ card.value }}</p>
        </div>
      </div>

      <!-- MRR + invoices -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">MRR</p>
          <p class="text-2xl font-bold text-gray-900">{{ fmtNPR(stats.mrrNPR) }}</p>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Unpaid Invoices</p>
          <p
            class="text-2xl font-bold"
            :class="stats.unpaidInvoices > 0 ? 'text-red-600' : 'text-gray-900'"
          >
            {{ stats.unpaidInvoices }}
          </p>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-5">
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Over Limit</p>
          <p
            class="text-2xl font-bold"
            :class="stats.tenants.overLimit > 0 ? 'text-yellow-600' : 'text-gray-900'"
          >
            {{ stats.tenants.overLimit }}
          </p>
        </div>
      </div>

      <!-- Platform traffic -->
      <div class="bg-white rounded-xl border border-gray-200 p-5">
        <p class="text-sm font-semibold text-gray-700 mb-3">Platform Traffic</p>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <p class="text-gray-500">Unique Visitors (30d)</p>
            <p class="font-bold text-gray-900">
              {{ fmtNum(stats.traffic.last30Days.uniqueVisitors) }}
            </p>
          </div>
          <div>
            <p class="text-gray-500">Page Views (30d)</p>
            <p class="font-bold text-gray-900">{{ fmtNum(stats.traffic.last30Days.pageViews) }}</p>
          </div>
          <div>
            <p class="text-gray-500">Unique Visitors (MTD)</p>
            <p class="font-bold text-gray-900">
              {{ fmtNum(stats.traffic.thisMonth.uniqueVisitors) }}
            </p>
          </div>
          <div>
            <p class="text-gray-500">Page Views (MTD)</p>
            <p class="font-bold text-gray-900">{{ fmtNum(stats.traffic.thisMonth.pageViews) }}</p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { saApiFetch } from '../composables/useApi'

interface DashboardStats {
  tenants: {
    active: number
    suspended: number
    cancelled: number
    overLimit: number
    total: number
  }
  mrrNPR: number
  unpaidInvoices: number
  traffic: {
    last30Days: { uniqueVisitors: number; pageViews: number }
    thisMonth: { uniqueVisitors: number; pageViews: number }
  }
}

const loading = ref(true)
const stats = ref<DashboardStats | null>(null)

const tenantCards = computed(() =>
  stats.value
    ? [
        { label: 'Active', value: stats.value.tenants.active, color: 'text-green-600' },
        { label: 'Suspended', value: stats.value.tenants.suspended, color: 'text-red-600' },
        { label: 'Cancelled', value: stats.value.tenants.cancelled, color: 'text-gray-500' },
        { label: 'Total', value: stats.value.tenants.total, color: 'text-gray-900' },
      ]
    : [],
)

function fmtNPR(paisa: number) {
  return 'NPR ' + (paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })
}

function fmtNum(n: number) {
  return n.toLocaleString()
}

onMounted(async () => {
  try {
    stats.value = await saApiFetch<DashboardStats>('/superadmin/dashboard')
  } finally {
    loading.value = false
  }
})
</script>
