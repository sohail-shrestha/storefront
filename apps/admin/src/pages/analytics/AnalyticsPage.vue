<template>
  <div class="max-w-6xl mx-auto py-8 px-4">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Analytics</h1>

    <!-- Period selector -->
    <div class="flex gap-2 mb-6">
      <button
        v-for="d in [7, 30, 90]"
        :key="d"
        class="px-4 py-1.5 rounded text-sm font-medium border transition-colors"
        :class="
          days === d
            ? 'bg-indigo-600 border-indigo-600 text-white'
            : 'border-gray-300 text-gray-600 hover:border-indigo-400'
        "
        @click="days = d"
      >
        Last {{ d }} days
      </button>
    </div>

    <!-- Totals -->
    <div class="grid grid-cols-2 gap-4 mb-6">
      <div class="bg-white rounded-xl border border-gray-200 p-5">
        <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Unique Visitors</p>
        <p class="text-3xl font-bold text-gray-900">{{ fmt(stats?.totals.uniqueVisitors) }}</p>
      </div>
      <div class="bg-white rounded-xl border border-gray-200 p-5">
        <p class="text-xs text-gray-500 uppercase tracking-wide mb-1">Page Views</p>
        <p class="text-3xl font-bold text-gray-900">{{ fmt(stats?.totals.pageViews) }}</p>
      </div>
    </div>

    <!-- Current period usage -->
    <div v-if="usage" class="bg-white rounded-xl border border-gray-200 p-5 mb-6">
      <p class="text-sm font-semibold text-gray-700 mb-3">Current Month Usage</p>
      <div class="flex gap-8 text-sm">
        <div>
          <span class="text-gray-500">Unique Visitors:</span>
          <span class="ml-1 font-medium">{{ fmt(usage.uniqueVisitors) }}</span>
        </div>
        <div>
          <span class="text-gray-500">Page Views:</span>
          <span class="ml-1 font-medium">{{ fmt(usage.pageViews) }}</span>
        </div>
      </div>
    </div>

    <!-- Daily breakdown table -->
    <div class="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6">
      <div class="px-5 py-3 border-b border-gray-100">
        <p class="text-sm font-semibold text-gray-700">Daily Breakdown</p>
      </div>
      <div v-if="loading" class="p-8 text-center text-gray-400 text-sm">Loading…</div>
      <table v-else class="w-full text-sm">
        <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
          <tr>
            <th class="text-left px-5 py-2">Date</th>
            <th class="text-right px-5 py-2">Unique Visitors</th>
            <th class="text-right px-5 py-2">Page Views</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr
            v-for="row in [...(stats?.daily ?? [])].reverse()"
            :key="row.date"
            class="hover:bg-gray-50"
          >
            <td class="px-5 py-2 text-gray-700">{{ row.date }}</td>
            <td class="px-5 py-2 text-right text-gray-900">{{ fmt(row.uniqueVisitors) }}</td>
            <td class="px-5 py-2 text-right text-gray-900">{{ fmt(row.pageViews) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Top pages -->
    <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div class="px-5 py-3 border-b border-gray-100">
        <p class="text-sm font-semibold text-gray-700">Top Pages (last {{ days }} days)</p>
      </div>
      <div v-if="!topPages?.length" class="p-6 text-center text-gray-400 text-sm">
        No page view data yet.
      </div>
      <table v-else class="w-full text-sm">
        <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
          <tr>
            <th class="text-left px-5 py-2">Page</th>
            <th class="text-right px-5 py-2">Views</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="p in topPages" :key="p.path" class="hover:bg-gray-50">
            <td class="px-5 py-2 text-gray-700 font-mono text-xs">{{ p.path }}</td>
            <td class="px-5 py-2 text-right text-gray-900">{{ fmt(p.views) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { useApi } from '../../composables/useApi'

const { apiFetch } = useApi()

const days = ref(30)
const loading = ref(false)

interface DailyRow {
  date: string
  uniqueVisitors: number
  pageViews: number
}
interface Stats {
  daily: DailyRow[]
  totals: { uniqueVisitors: number; pageViews: number }
}
interface TopPage {
  path: string
  views: number
}
interface Usage {
  uniqueVisitors: number
  pageViews: number
}

const stats = ref<Stats | null>(null)
const topPages = ref<TopPage[]>([])
const usage = ref<Usage | null>(null)

function fmt(n?: number) {
  if (n === undefined || n === null) return '—'
  return n.toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const [s, t, u] = await Promise.all([
      apiFetch<Stats>(`/staff/analytics?days=${days.value}`),
      apiFetch<TopPage[]>(`/staff/analytics/top-pages?days=${days.value}`),
      apiFetch<Usage>('/staff/analytics/usage'),
    ])
    stats.value = s
    topPages.value = t
    usage.value = u
  } catch {
    // Error handled silently — user sees empty state
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(days, load)
</script>
