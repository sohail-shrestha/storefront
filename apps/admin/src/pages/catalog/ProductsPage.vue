<template>
  <div class="p-6 max-w-6xl mx-auto">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-semibold text-gray-900">Products</h1>
      <RouterLink
        to="/catalog/products/new"
        class="inline-flex items-center px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700"
      >
        + New Product
      </RouterLink>
    </div>

    <!-- Filters -->
    <div class="flex gap-3 mb-5 flex-wrap">
      <input
        v-model="search"
        type="text"
        placeholder="Search products…"
        class="border border-gray-300 rounded-md px-3 py-2 text-sm w-56"
        @input="debouncedLoad"
      />
      <select
        v-model="statusFilter"
        class="border border-gray-300 rounded-md px-3 py-2 text-sm"
        @change="load"
      >
        <option value="">All statuses</option>
        <option value="draft">Draft</option>
        <option value="active">Active</option>
        <option value="archived">Archived</option>
      </select>
    </div>

    <div v-if="error" class="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{{ error }}</div>

    <!-- Bulk action bar -->
    <div v-if="selected.size > 0" class="mb-4 flex items-center gap-3 p-3 bg-indigo-50 rounded-lg">
      <span class="text-sm text-indigo-700">{{ selected.size }} selected</span>
      <select v-model="bulkStatus" class="border border-indigo-300 rounded px-2 py-1 text-sm">
        <option value="">Change status to…</option>
        <option value="draft">Draft</option>
        <option value="active">Active</option>
        <option value="archived">Archived</option>
      </select>
      <button
        class="px-3 py-1 bg-indigo-600 text-white text-sm rounded hover:bg-indigo-700"
        :disabled="!bulkStatus"
        @click="applyBulkStatus"
      >
        Apply
      </button>
    </div>

    <!-- Table -->
    <div class="border border-gray-200 rounded-lg overflow-hidden">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left w-8">
              <input type="checkbox" :checked="allSelected" @change="toggleSelectAll" />
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Product</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Category
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
              Variants
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          <tr v-if="loading">
            <td colspan="6" class="px-4 py-6 text-center text-gray-400 text-sm">Loading…</td>
          </tr>
          <tr v-else-if="!products.length">
            <td colspan="6" class="px-4 py-6 text-center text-gray-400 text-sm">
              No products found.
            </td>
          </tr>
          <tr v-for="p in products" :key="p.id" class="hover:bg-gray-50">
            <td class="px-4 py-3">
              <input type="checkbox" :checked="selected.has(p.id)" @change="toggleSelect(p.id)" />
            </td>
            <td class="px-4 py-3">
              <div class="flex items-center gap-3">
                <img
                  v-if="p.images?.[0]"
                  :src="p.images[0].url"
                  class="w-9 h-9 rounded object-cover bg-gray-100"
                />
                <div
                  v-else
                  class="w-9 h-9 rounded bg-gray-100 flex items-center justify-center text-gray-400 text-xs"
                >
                  —
                </div>
                <div>
                  <div class="text-sm font-medium text-gray-900">{{ p.name }}</div>
                  <div class="text-xs text-gray-400 font-mono">{{ p.slug }}</div>
                </div>
              </div>
            </td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ p.category?.name ?? '—' }}</td>
            <td class="px-4 py-3 text-sm text-gray-600">{{ p._count?.variants ?? 0 }}</td>
            <td class="px-4 py-3">
              <span
                class="inline-block text-xs px-2 py-0.5 rounded-full font-medium"
                :class="{
                  'bg-yellow-100 text-yellow-700': p.status === 'draft',
                  'bg-green-100 text-green-700': p.status === 'active',
                  'bg-gray-100 text-gray-500': p.status === 'archived',
                }"
              >
                {{ p.status }}
              </span>
            </td>
            <td class="px-4 py-3 text-right">
              <RouterLink
                :to="`/catalog/products/${p.id}`"
                class="text-sm text-indigo-600 hover:underline mr-3"
              >
                Edit
              </RouterLink>
              <button class="text-sm text-red-600 hover:underline" @click="deleteProduct(p.id)">
                Delete
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div class="flex items-center justify-between mt-4 text-sm text-gray-600">
      <span>{{ total }} products</span>
      <div class="flex gap-2">
        <button
          class="px-3 py-1 border rounded disabled:opacity-40"
          :disabled="page <= 1"
          @click="goPage(page - 1)"
        >
          Prev
        </button>
        <span class="px-3 py-1">{{ page }} / {{ totalPages }}</span>
        <button
          class="px-3 py-1 border rounded disabled:opacity-40"
          :disabled="page >= totalPages"
          @click="goPage(page + 1)"
        >
          Next
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { apiFetch } from '../../composables/useApi.js'

interface Product {
  id: string
  name: string
  slug: string
  status: string
  category?: { id: string; name: string } | null
  images?: { url: string }[]
  _count?: { variants: number }
}

const products = ref<Product[]>([])
const loading = ref(true)
const error = ref('')
const search = ref('')
const statusFilter = ref('')
const page = ref(1)
const total = ref(0)
const totalPages = ref(1)
const selected = ref<Set<string>>(new Set())
const bulkStatus = ref('')

const allSelected = computed(
  () => products.value.length > 0 && products.value.every((p) => selected.value.has(p.id)),
)

function toggleSelectAll() {
  if (allSelected.value) {
    products.value.forEach((p) => selected.value.delete(p.id))
  } else {
    products.value.forEach((p) => selected.value.add(p.id))
  }
}

function toggleSelect(id: string) {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}

let debounceTimer: ReturnType<typeof setTimeout>
function debouncedLoad() {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => load(), 300)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const params = new URLSearchParams({ page: String(page.value), pageSize: '20' })
    if (search.value) params.set('search', search.value)
    if (statusFilter.value) params.set('status', statusFilter.value)

    const data = await apiFetch<{
      items: Product[]
      total: number
      totalPages: number
    }>(`/catalog/products?${params}`)

    products.value = data.items
    total.value = data.total
    totalPages.value = data.totalPages
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function goPage(n: number) {
  page.value = n
  load()
}

async function deleteProduct(id: string) {
  if (!confirm('Delete this product and all its variants?')) return
  try {
    await apiFetch(`/catalog/products/${id}`, { method: 'DELETE' })
    await load()
  } catch (e) {
    error.value = (e as Error).message
  }
}

async function applyBulkStatus() {
  if (!bulkStatus.value || selected.value.size === 0) return
  try {
    await apiFetch('/catalog/products/bulk-status', {
      method: 'POST',
      body: JSON.stringify({ ids: [...selected.value], status: bulkStatus.value }),
    })
    selected.value.clear()
    bulkStatus.value = ''
    await load()
  } catch (e) {
    error.value = (e as Error).message
  }
}

onMounted(load)
</script>
