<template>
  <div class="max-w-4xl mx-auto px-4 py-8">
    <div class="flex items-center justify-between mb-6">
      <div>
        <router-link to="/theme" class="text-sm text-gray-500 hover:text-gray-700"
          >← Theme</router-link
        >
        <h1 class="text-2xl font-bold text-gray-900 mt-1">Pages</h1>
      </div>
      <button @click="showCreate = true" class="btn-primary text-sm">+ New page</button>
    </div>

    <div v-if="loading" class="text-gray-500 text-sm">Loading pages…</div>

    <div v-else-if="!pages.length" class="text-center py-16 text-gray-400">
      <p class="mb-4">No custom pages yet.</p>
      <button @click="showCreate = true" class="btn-primary text-sm">Create your first page</button>
    </div>

    <ul v-else class="space-y-3">
      <li
        v-for="page in pages"
        :key="page.id"
        class="bg-white border border-gray-200 rounded-xl p-5 flex items-center justify-between"
      >
        <div>
          <p class="font-medium text-gray-900">/{{ page.slug }}</p>
          <p class="text-sm text-gray-500">{{ page.title }}</p>
          <span
            class="inline-block mt-1 text-xs px-2 py-0.5 rounded-full"
            :class="page.isPublished ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'"
            >{{ page.isPublished ? 'Published' : 'Draft' }}</span
          >
        </div>
        <div class="flex gap-3">
          <router-link :to="`/theme/pages/${page.id}`" class="text-sm text-primary hover:underline"
            >Edit</router-link
          >
          <button @click="publishPage(page.id)" class="text-sm text-gray-500 hover:text-gray-700">
            Publish
          </button>
          <button @click="deletePage(page.id)" class="text-sm text-red-500 hover:text-red-700">
            Delete
          </button>
        </div>
      </li>
    </ul>

    <!-- Create page modal -->
    <div v-if="showCreate" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl">
        <h2 class="font-semibold text-gray-900 mb-4">New Page</h2>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Title</label>
            <input
              v-model="newPage.title"
              type="text"
              class="input w-full"
              placeholder="About Us"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <div class="flex items-center border border-gray-300 rounded-lg overflow-hidden">
              <span class="px-3 py-2 bg-gray-50 text-gray-500 text-sm border-r border-gray-300"
                >/</span
              >
              <input
                v-model="newPage.slug"
                type="text"
                class="flex-1 px-3 py-2 text-sm focus:outline-none"
                placeholder="about-us"
              />
            </div>
            <p class="text-xs text-gray-400 mt-1">Lowercase letters, numbers and hyphens only.</p>
          </div>
        </div>
        <div class="flex gap-3 mt-6">
          <button @click="showCreate = false" class="btn-secondary flex-1">Cancel</button>
          <button @click="createPage" :disabled="creating" class="btn-primary flex-1">
            {{ creating ? 'Creating…' : 'Create' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useApi } from '../../composables/useApi.js'

const { apiFetch } = useApi()
const router = useRouter()

interface PageSummary {
  id: string
  slug: string
  title: string
  isPublished: boolean
  updatedAt: string
}

const loading = ref(true)
const showCreate = ref(false)
const creating = ref(false)
const pages = ref<PageSummary[]>([])

const newPage = reactive({ title: '', slug: '' })

onMounted(async () => {
  await loadPages()
})

async function loadPages() {
  try {
    pages.value = await apiFetch<PageSummary[]>('/staff/pages')
  } finally {
    loading.value = false
  }
}

async function createPage() {
  if (!newPage.title || !newPage.slug) return
  creating.value = true
  try {
    const result = await apiFetch<{ id: string }>('/staff/pages', {
      method: 'POST',
      body: JSON.stringify({ title: newPage.title, slug: newPage.slug }),
    })
    showCreate.value = false
    newPage.title = ''
    newPage.slug = ''
    await router.push(`/theme/pages/${result.id}`)
  } catch {
    // ignore — TODO: show error
  } finally {
    creating.value = false
  }
}

async function publishPage(id: string) {
  await apiFetch(`/staff/pages/${id}/publish`, { method: 'POST' })
  await loadPages()
}

async function deletePage(id: string) {
  if (!confirm('Delete this page? This cannot be undone.')) return
  await apiFetch(`/staff/pages/${id}`, { method: 'DELETE' })
  await loadPages()
}
</script>
