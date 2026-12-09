<template>
  <div class="max-w-4xl mx-auto py-8 px-6">
    <div class="flex items-center gap-3 mb-6">
      <RouterLink to="/tenants" class="text-indigo-600 hover:text-indigo-800 text-sm"
        >← Tenants</RouterLink
      >
    </div>

    <div v-if="loading" class="text-gray-400 text-sm">Loading…</div>

    <template v-else-if="tenant">
      <!-- Header -->
      <div class="flex items-start justify-between mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">{{ tenant.name }}</h1>
          <p class="text-sm text-gray-500">{{ tenant.slug }}</p>
        </div>
        <span
          class="inline-block px-3 py-1 rounded-full text-xs font-medium mt-1"
          :class="{
            'bg-green-100 text-green-700': tenant.status === 'active',
            'bg-red-100 text-red-700': tenant.status === 'suspended',
            'bg-gray-100 text-gray-500': tenant.status === 'cancelled',
          }"
        >
          {{ tenant.status }}
        </span>
      </div>

      <!-- Action banner -->
      <div
        v-if="actionError"
        class="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 mb-4"
      >
        {{ actionError }}
      </div>
      <div
        v-if="actionSuccess"
        class="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700 mb-4"
      >
        {{ actionSuccess }}
      </div>

      <!-- Owner + plan row -->
      <div class="grid grid-cols-2 gap-4 mb-6">
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-2">Owner</p>
          <template v-if="tenant.owner">
            <p class="font-medium text-gray-900 text-sm">{{ tenant.owner.name }}</p>
            <p class="text-xs text-gray-500">{{ tenant.owner.email }}</p>
          </template>
          <p v-else class="text-sm text-gray-400">—</p>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <p class="text-xs text-gray-500 uppercase tracking-wide mb-2">Plan</p>
          <p class="font-medium text-gray-900 text-sm">
            {{ tenant.subscription?.plan?.name ?? 'None' }}
          </p>
          <p v-if="tenant.subscription" class="text-xs text-gray-500">
            {{ tenant.subscription.status }}
          </p>
        </div>
      </div>

      <!-- Usage -->
      <div class="bg-white rounded-xl border border-gray-200 p-4 mb-4">
        <p class="text-xs text-gray-500 uppercase tracking-wide mb-2">Usage (this month)</p>
        <div class="flex gap-8 text-sm">
          <div>
            <span class="text-gray-500">Unique Visitors:</span>
            <span class="font-medium ml-1">{{ tenant.usage.uniqueVisitors.toLocaleString() }}</span>
            <span v-if="tenant.subscription?.plan?.visitorLimit" class="text-gray-400 ml-1">
              / {{ tenant.subscription.plan.visitorLimit.toLocaleString() }}
            </span>
          </div>
          <div>
            <span class="text-gray-500">Page Views:</span>
            <span class="font-medium ml-1">{{ tenant.usage.pageViews.toLocaleString() }}</span>
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div class="bg-white rounded-xl border border-gray-200 p-4 mb-6">
        <p class="text-xs text-gray-500 uppercase tracking-wide mb-3">Actions</p>
        <div class="flex flex-wrap gap-2">
          <!-- Change plan -->
          <div class="flex gap-2">
            <select v-model="newPlanId" class="input py-1 text-sm max-w-[200px]">
              <option value="">Select plan…</option>
              <option v-for="p in plans" :key="p.id" :value="p.id">{{ p.name }}</option>
            </select>
            <button
              class="btn-secondary py-1 px-3 text-xs"
              :disabled="!newPlanId || acting"
              @click="changePlan"
            >
              Assign Plan
            </button>
          </div>

          <button
            v-if="tenant.status === 'active'"
            class="btn-danger py-1 px-3 text-xs"
            :disabled="acting"
            @click="suspend"
          >
            Suspend
          </button>
          <button
            v-if="tenant.status === 'suspended'"
            class="btn-primary py-1 px-3 text-xs"
            :disabled="acting"
            @click="reactivate"
          >
            Reactivate
          </button>
        </div>
      </div>

      <!-- Invoices -->
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6">
        <div class="px-5 py-3 border-b border-gray-100">
          <p class="text-sm font-semibold text-gray-700">Invoices</p>
        </div>
        <table v-if="tenant.invoices.length" class="w-full text-sm">
          <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
            <tr>
              <th class="text-left px-5 py-2">Period</th>
              <th class="text-right px-5 py-2">Amount</th>
              <th class="text-center px-5 py-2">Status</th>
              <th class="px-5 py-2" />
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="inv in tenant.invoices" :key="inv.id">
              <td class="px-5 py-3 text-gray-600">{{ fmtMonth(inv.periodStart) }}</td>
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
              <td class="px-5 py-3 text-right">
                <button
                  v-if="inv.status === 'open'"
                  class="text-indigo-600 hover:text-indigo-800 text-xs font-medium"
                  :disabled="acting"
                  @click="markPaid(inv.id)"
                >
                  Mark paid
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <p v-else class="text-center text-gray-400 text-sm py-6">No invoices.</p>
      </div>

      <!-- Suspension log -->
      <div
        v-if="tenant.suspendedAt || tenant.overLimitSince"
        class="bg-white rounded-xl border border-gray-200 p-4 mb-6"
      >
        <p class="text-xs text-gray-500 uppercase tracking-wide mb-2">Suspension Info</p>
        <div class="text-sm space-y-1">
          <p v-if="tenant.suspendedAt">
            <span class="text-gray-500">Suspended at:</span>
            <span class="font-medium ml-1">{{ fmtDate(tenant.suspendedAt) }}</span>
          </p>
          <p v-if="tenant.suspensionReason">
            <span class="text-gray-500">Reason:</span>
            <span class="ml-1">{{ tenant.suspensionReason }}</span>
          </p>
          <p v-if="tenant.overLimitSince">
            <span class="text-gray-500">Over limit since:</span>
            <span class="font-medium ml-1">{{ fmtDate(tenant.overLimitSince) }}</span>
          </p>
        </div>
      </div>

      <!-- Audit log -->
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-5 py-3 border-b border-gray-100">
          <p class="text-sm font-semibold text-gray-700">Audit Log</p>
        </div>
        <table v-if="tenant.auditLog.length" class="w-full text-sm">
          <thead class="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
            <tr>
              <th class="text-left px-5 py-2">Action</th>
              <th class="text-left px-5 py-2">Admin</th>
              <th class="text-left px-5 py-2">When</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="entry in tenant.auditLog" :key="entry.id">
              <td class="px-5 py-2 font-mono text-xs text-gray-700">{{ entry.action }}</td>
              <td class="px-5 py-2 text-gray-600 text-xs">{{ entry.admin.name }}</td>
              <td class="px-5 py-2 text-gray-400 text-xs">{{ fmtDate(entry.createdAt) }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="text-center text-gray-400 text-sm py-6">No audit entries.</p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { saApiFetch } from '../composables/useApi'

const route = useRoute()
const tenantId = route.params['id'] as string

interface TenantDetail {
  id: string
  slug: string
  name: string
  status: string
  overLimitSince: string | null
  suspendedAt: string | null
  suspensionReason: string | null
  owner: { id: string; name: string; email: string } | null
  subscription: {
    status: string
    plan: { id: string; name: string; priceNPR: number; visitorLimit: number } | null
  } | null
  usage: { uniqueVisitors: number; pageViews: number }
  invoices: { id: string; amount: number; status: string; periodStart: string }[]
  auditLog: { id: string; action: string; createdAt: string; admin: { name: string } }[]
}

interface Plan {
  id: string
  name: string
  priceNPR: number
}

const loading = ref(true)
const acting = ref(false)
const tenant = ref<TenantDetail | null>(null)
const plans = ref<Plan[]>([])
const newPlanId = ref('')
const actionError = ref('')
const actionSuccess = ref('')

function fmtNPR(paisa: number) {
  return 'NPR ' + (paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2 })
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
    const [t, p] = await Promise.all([
      saApiFetch<TenantDetail>(`/superadmin/tenants/${tenantId}`),
      saApiFetch<Plan[]>('/superadmin/plans'),
    ])
    tenant.value = t
    plans.value = p
  } finally {
    loading.value = false
  }
}

async function runAction(fn: () => Promise<void>) {
  acting.value = true
  actionError.value = ''
  actionSuccess.value = ''
  try {
    await fn()
    actionSuccess.value = 'Action completed.'
    await load()
  } catch (e: unknown) {
    actionError.value = e instanceof Error ? e.message : 'Action failed'
  } finally {
    acting.value = false
  }
}

function changePlan() {
  void runAction(() =>
    saApiFetch(`/superadmin/tenants/${tenantId}/plan`, {
      method: 'PATCH',
      body: JSON.stringify({ planId: newPlanId.value }),
    }),
  )
}

function suspend() {
  const reason = prompt('Suspension reason:') ?? 'Suspended by admin'
  void runAction(() =>
    saApiFetch(`/superadmin/tenants/${tenantId}/suspend`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  )
}

function reactivate() {
  void runAction(() => saApiFetch(`/superadmin/tenants/${tenantId}/reactivate`, { method: 'POST' }))
}

function markPaid(invoiceId: string) {
  const notes = prompt('Notes (optional):') ?? undefined
  void runAction(() =>
    saApiFetch(`/superadmin/invoices/${invoiceId}/mark-paid`, {
      method: 'POST',
      body: JSON.stringify({ tenantId, notes }),
    }),
  )
}

onMounted(load)
</script>
