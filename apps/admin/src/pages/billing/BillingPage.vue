<template>
  <div class="max-w-4xl mx-auto py-8 px-4">
    <h1 class="text-2xl font-bold text-gray-900 mb-6">Billing</h1>

    <!-- Suspension banner -->
    <div
      v-if="summary?.tenant.status === 'suspended'"
      class="bg-red-50 border border-red-200 rounded-xl p-5 mb-6"
    >
      <p class="font-semibold text-red-800">Your store is suspended</p>
      <p class="text-red-700 text-sm mt-1">{{ summary.tenant.suspensionReason }}</p>
      <p class="text-red-600 text-sm mt-1">Pay any outstanding invoice below to reactivate.</p>
    </div>

    <!-- Over-limit warning -->
    <div
      v-else-if="summary?.tenant.overLimitSince"
      class="bg-yellow-50 border border-yellow-200 rounded-xl p-5 mb-6"
    >
      <p class="font-semibold text-yellow-800">Usage over plan limit</p>
      <p class="text-yellow-700 text-sm mt-1">
        Over limit since {{ fmtDate(summary.tenant.overLimitSince) }}. Upgrade your plan to avoid
        suspension.
      </p>
    </div>

    <!-- Current plan -->
    <div class="bg-white rounded-xl border border-gray-200 p-6 mb-6">
      <div class="flex items-center justify-between mb-4">
        <div>
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-0.5">Current plan</p>
          <p class="text-2xl font-bold text-gray-900">{{ summary?.plan?.name ?? '—' }}</p>
          <p class="text-sm text-gray-500 mt-0.5">{{ summary?.plan?.description ?? '' }}</p>
        </div>
        <div class="text-right">
          <p class="text-2xl font-bold text-gray-900">
            {{ summary?.plan ? fmtNPR(summary.plan.priceNPR) : '—' }}
          </p>
          <p class="text-xs text-gray-400">per month</p>
        </div>
      </div>

      <!-- Usage vs limits -->
      <div v-if="summary?.plan" class="grid grid-cols-2 gap-4 mt-4">
        <div>
          <div class="flex justify-between text-xs text-gray-500 mb-1">
            <span>Unique Visitors</span>
            <span
              >{{ fmtNum(summary.usage.uniqueVisitors) }} /
              {{ fmtNum(summary.plan.visitorLimit) }}</span
            >
          </div>
          <div class="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              class="h-full rounded-full transition-all"
              :class="
                visitorPct > 90 ? 'bg-red-500' : visitorPct > 70 ? 'bg-yellow-400' : 'bg-indigo-500'
              "
              :style="{ width: Math.min(visitorPct, 100) + '%' }"
            />
          </div>
        </div>
        <div>
          <div class="flex justify-between text-xs text-gray-500 mb-1">
            <span>Page Views</span>
            <span>{{ fmtNum(summary.usage.pageViews) }}</span>
          </div>
          <div class="h-2 bg-indigo-100 rounded-full" />
        </div>
      </div>
    </div>

    <!-- Invoice list -->
    <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div class="px-5 py-3 border-b border-gray-100">
        <p class="text-sm font-semibold text-gray-700">Invoice History</p>
      </div>

      <div v-if="loading" class="p-8 text-center text-gray-400 text-sm">Loading…</div>
      <div v-else-if="!invoices.length" class="p-6 text-center text-gray-400 text-sm">
        No invoices yet.
      </div>
      <table v-else class="w-full text-sm">
        <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
          <tr>
            <th class="text-left px-5 py-2">Period</th>
            <th class="text-right px-5 py-2">Amount</th>
            <th class="text-center px-5 py-2">Status</th>
            <th class="text-center px-5 py-2">Due</th>
            <th class="px-5 py-2" />
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="inv in invoices" :key="inv.id" class="hover:bg-gray-50">
            <td class="px-5 py-3 text-gray-700">
              {{ fmtMonth(inv.periodStart) }}
            </td>
            <td class="px-5 py-3 text-right font-medium">{{ fmtNPR(inv.amount) }}</td>
            <td class="px-5 py-3 text-center">
              <span
                class="inline-block px-2 py-0.5 rounded-full text-xs font-medium"
                :class="{
                  'bg-green-100 text-green-700': inv.status === 'paid',
                  'bg-yellow-100 text-yellow-700': inv.status === 'open',
                  'bg-gray-100 text-gray-500': inv.status === 'void',
                  'bg-red-100 text-red-700': inv.status === 'uncollectible',
                }"
              >
                {{ inv.status }}
              </span>
            </td>
            <td class="px-5 py-3 text-center text-gray-500">{{ fmtDate(inv.dueDate) }}</td>
            <td class="px-5 py-3 text-right">
              <button
                v-if="inv.status === 'open'"
                class="text-indigo-600 hover:text-indigo-800 text-xs font-medium"
                :disabled="paying === inv.id"
                @click="payWithEsewa(inv.id, inv.amount)"
              >
                {{ paying === inv.id ? 'Redirecting…' : 'Pay with eSewa' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Hidden eSewa form (auto-submitted) -->
  <form ref="esewaForm" method="POST" :action="esewaAction" style="display: none">
    <input v-for="(val, key) in esewaParams" :key="key" type="hidden" :name="key" :value="val" />
  </form>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useApi } from '../../composables/useApi'

const { apiFetch } = useApi()

const loading = ref(false)
const paying = ref<string | null>(null)
const esewaForm = ref<HTMLFormElement | null>(null)
const esewaAction = ref('https://rc-epay.esewa.com.np/api/epay/main/v2/form')
const esewaParams = ref<Record<string, string>>({})

interface Plan {
  name: string
  description: string
  priceNPR: number
  visitorLimit: number
  pageBuilderEnabled: boolean
}
interface BillingSummary {
  plan: Plan | null
  subscription: { status: string; currentPeriodStart: string; currentPeriodEnd: string } | null
  usage: { uniqueVisitors: number; pageViews: number; salesTotal: number; periodStart: string }
  tenant: { status: string; overLimitSince: string | null; suspensionReason: string | null }
}
interface Invoice {
  id: string
  amount: number
  status: string
  periodStart: string
  periodEnd: string
  dueDate: string
  paidAt: string | null
  paymentMethod: string | null
}

const summary = ref<BillingSummary | null>(null)
const invoices = ref<Invoice[]>([])

const visitorPct = computed(() => {
  if (!summary.value?.plan) return 0
  return Math.round((summary.value.usage.uniqueVisitors / summary.value.plan.visitorLimit) * 100)
})

function fmtNPR(paisa: number) {
  return 'NPR ' + (paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })
}

function fmtNum(n: number) {
  return n.toLocaleString()
}

function fmtDate(d: string | null) {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-NP', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function fmtMonth(d: string) {
  return new Date(d).toLocaleDateString('en-NP', { year: 'numeric', month: 'long' })
}

async function load() {
  loading.value = true
  try {
    const [s, i] = await Promise.all([
      apiFetch<BillingSummary>('/staff/billing'),
      apiFetch<Invoice[]>('/staff/billing/invoices'),
    ])
    summary.value = s
    invoices.value = i
  } catch {
    // empty state
  } finally {
    loading.value = false
  }
}

async function payWithEsewa(invoiceId: string, _amount: number) {
  paying.value = invoiceId
  try {
    const origin = window.location.origin
    const params = await apiFetch<Record<string, string>>(
      `/staff/billing/invoices/${invoiceId}/pay/esewa`,
      {
        method: 'POST',
        body: JSON.stringify({
          successUrl: `${origin}/billing/esewa-return?invoiceId=${invoiceId}&success=1`,
          failureUrl: `${origin}/billing?payment=failed`,
        }),
      },
    )
    esewaParams.value = params
    await new Promise((r) => setTimeout(r, 50)) // allow DOM update
    esewaForm.value?.submit()
  } catch {
    paying.value = null
  }
}

onMounted(load)
</script>
