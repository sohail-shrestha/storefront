<template>
  <div class="p-6 max-w-4xl mx-auto">
    <div class="flex items-center justify-between mb-6">
      <h1 class="text-2xl font-semibold text-gray-900">Categories</h1>
      <button
        class="inline-flex items-center px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700"
        @click="openCreate()"
      >
        + New Category
      </button>
    </div>

    <div v-if="error" class="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{{ error }}</div>
    <div v-if="loading" class="text-gray-500 text-sm">Loading…</div>

    <div v-else class="border border-gray-200 rounded-lg divide-y">
      <template v-for="cat in topLevel" :key="cat.id">
        <CategoryRow :cat="cat" :depth="0" @edit="openEdit" @delete="deleteCat" />
      </template>
      <p v-if="!topLevel.length" class="p-4 text-gray-400 text-sm">No categories yet.</p>
    </div>

    <!-- Create / Edit modal -->
    <div
      v-if="form.open"
      class="fixed inset-0 bg-black/40 flex items-center justify-center z-50"
      @click.self="form.open = false"
    >
      <div class="bg-white rounded-lg shadow-lg p-6 w-full max-w-md">
        <h2 class="text-lg font-semibold mb-4">
          {{ form.id ? 'Edit Category' : 'New Category' }}
        </h2>
        <div class="space-y-3">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              v-model="form.name"
              type="text"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              @input="autoSlug"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <input
              v-model="form.slug"
              type="text"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1"
              >Parent category (optional)</label
            >
            <select
              v-model="form.parentId"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            >
              <option value="">— None (top level) —</option>
              <option v-for="cat in flatCategories" :key="cat.id" :value="cat.id">
                {{ '—'.repeat(cat.depth) }} {{ cat.name }}
              </option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              v-model="form.description"
              rows="2"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
          <label class="flex items-center gap-2 text-sm">
            <input v-model="form.isActive" type="checkbox" class="rounded" />
            Active
          </label>
        </div>
        <div class="flex justify-end gap-2 mt-5">
          <button
            class="px-3 py-2 text-sm text-gray-600 hover:text-gray-900"
            @click="form.open = false"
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
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, reactive } from 'vue'
import { apiFetch } from '../../composables/useApi.js'

interface Category {
  id: string
  name: string
  slug: string
  description?: string
  parentId?: string
  isActive: boolean
  children: Category[]
}

interface FlatCategory {
  id: string
  name: string
  depth: number
}

// Inline recursive row component
const CategoryRow = {
  name: 'CategoryRow',
  props: ['cat', 'depth'],
  emits: ['edit', 'delete'],
  template: `
    <div>
      <div class="flex items-center justify-between p-3" :style="{ paddingLeft: (depth * 20 + 12) + 'px' }">
        <div class="flex items-center gap-2">
          <span class="font-medium text-sm text-gray-900">{{ cat.name }}</span>
          <span class="text-xs text-gray-400 font-mono">/{{ cat.slug }}</span>
          <span v-if="!cat.isActive" class="text-xs text-orange-500 bg-orange-50 px-1.5 rounded">inactive</span>
        </div>
        <div class="flex gap-2">
          <button class="text-xs text-indigo-600 hover:underline" @click="$emit('edit', cat)">Edit</button>
          <button class="text-xs text-red-600 hover:underline" @click="$emit('delete', cat.id)">Delete</button>
        </div>
      </div>
      <template v-if="cat.children?.length">
        <CategoryRow v-for="child in cat.children" :key="child.id" :cat="child" :depth="depth + 1" @edit="$emit('edit', $event)" @delete="$emit('delete', $event)" />
      </template>
    </div>
  `,
}

const categories = ref<Category[]>([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')

const form = reactive({
  open: false,
  id: '',
  name: '',
  slug: '',
  description: '',
  parentId: '',
  isActive: true,
})

const topLevel = computed(() => categories.value.filter((c) => !c.parentId))

const flatCategories = computed<FlatCategory[]>(() => {
  const result: FlatCategory[] = []
  function flatten(cats: Category[], depth: number) {
    for (const c of cats) {
      if (c.id !== form.id) {
        result.push({ id: c.id, name: c.name, depth })
        if (c.children?.length) flatten(c.children, depth + 1)
      }
    }
  }
  flatten(
    categories.value.filter((c) => !c.parentId),
    0,
  )
  return result
})

function autoSlug() {
  if (!form.id) {
    form.slug = form.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    categories.value = await apiFetch<Category[]>('/catalog/categories')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function openCreate(parentId?: string) {
  form.open = true
  form.id = ''
  form.name = ''
  form.slug = ''
  form.description = ''
  form.parentId = parentId ?? ''
  form.isActive = true
}

function openEdit(cat: Category) {
  form.open = true
  form.id = cat.id
  form.name = cat.name
  form.slug = cat.slug
  form.description = cat.description ?? ''
  form.parentId = cat.parentId ?? ''
  form.isActive = cat.isActive
}

async function save() {
  saving.value = true
  try {
    const body = {
      name: form.name,
      slug: form.slug,
      description: form.description || undefined,
      parentId: form.parentId || undefined,
      isActive: form.isActive,
    }
    if (form.id) {
      await apiFetch(`/catalog/categories/${form.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
    } else {
      await apiFetch('/catalog/categories', { method: 'POST', body: JSON.stringify(body) })
    }
    form.open = false
    await load()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

async function deleteCat(id: string) {
  if (!confirm('Delete this category?')) return
  try {
    await apiFetch(`/catalog/categories/${id}`, { method: 'DELETE' })
    await load()
  } catch (e) {
    error.value = (e as Error).message
  }
}

onMounted(load)
</script>
