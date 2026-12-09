<template>
  <div class="p-6 max-w-5xl mx-auto">
    <div class="flex items-center gap-3 mb-6">
      <RouterLink to="/catalog/products" class="text-sm text-gray-500 hover:text-gray-900">
        ← Products
      </RouterLink>
      <h1 class="text-2xl font-semibold text-gray-900">
        {{ isNew ? 'New Product' : 'Edit Product' }}
      </h1>
    </div>

    <div v-if="error" class="mb-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{{ error }}</div>

    <div class="grid grid-cols-3 gap-6">
      <!-- Main form -->
      <div class="col-span-2 space-y-6">
        <!-- Basic info -->
        <section class="bg-white border border-gray-200 rounded-lg p-5 space-y-4">
          <h2 class="font-medium text-gray-900">Basic Info</h2>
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
            <label class="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea
              v-model="form.description"
              rows="4"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Tags</label>
            <input
              v-model="tagsInput"
              type="text"
              placeholder="comma-separated"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
        </section>

        <!-- Pricing -->
        <section class="bg-white border border-gray-200 rounded-lg p-5 space-y-4">
          <h2 class="font-medium text-gray-900">Pricing</h2>
          <div class="flex gap-4">
            <div class="flex-1">
              <label class="block text-sm font-medium text-gray-700 mb-1">Base Price (paisa)</label>
              <input
                v-model.number="form.basePrice"
                type="number"
                min="0"
                class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              />
              <p class="text-xs text-gray-400 mt-1">
                = NPR {{ (form.basePrice / 100).toFixed(2) }}
              </p>
            </div>
          </div>
        </section>

        <!-- Options & Variant generation (only on edit) -->
        <section v-if="!isNew" class="bg-white border border-gray-200 rounded-lg p-5 space-y-4">
          <h2 class="font-medium text-gray-900">Options & Variants</h2>
          <p class="text-sm text-gray-500">
            Select attributes to generate variants from their value combinations. Saving will
            regenerate all variants.
          </p>

          <div class="space-y-2">
            <label
              v-for="attr in allAttributes"
              :key="attr.id"
              class="flex items-center gap-2 text-sm"
            >
              <input
                type="checkbox"
                :checked="selectedAttrIds.has(attr.id)"
                @change="toggleAttr(attr.id)"
              />
              {{ attr.name }}
              <span class="text-xs text-gray-400 capitalize">({{ attr.type }})</span>
              <span class="text-xs text-gray-400">{{ attr.values?.length ?? 0 }} values</span>
            </label>
          </div>

          <button
            class="px-4 py-2 bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700"
            :disabled="savingOptions"
            @click="saveOptions"
          >
            {{ savingOptions ? 'Generating…' : 'Save Options & Generate Variants' }}
          </button>
          <p v-if="optionsResult" class="text-sm text-green-600">
            Generated {{ optionsResult.variants }} variant(s).
          </p>

          <!-- Variant table -->
          <div v-if="variants.length > 0" class="mt-4 overflow-x-auto">
            <table class="min-w-full text-sm divide-y divide-gray-200">
              <thead>
                <tr class="bg-gray-50 text-xs font-medium text-gray-500 uppercase">
                  <th class="px-3 py-2 text-left">SKU</th>
                  <th
                    v-for="opt in currentOptions"
                    :key="opt.attributeId"
                    class="px-3 py-2 text-left"
                  >
                    {{ opt.attribute.name }}
                  </th>
                  <th class="px-3 py-2 text-left">Price (paisa)</th>
                  <th class="px-3 py-2 text-left">Stock</th>
                  <th class="px-3 py-2 text-left">Active</th>
                  <th class="px-3 py-2" />
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                <tr v-for="v in variants" :key="v.id">
                  <td class="px-3 py-2 font-mono text-xs">{{ v.sku }}</td>
                  <td v-for="opt in currentOptions" :key="opt.attributeId" class="px-3 py-2">
                    {{ getVariantValue(v, opt.attributeId) }}
                  </td>
                  <td class="px-3 py-2">
                    <input
                      v-model.number="v._price"
                      type="number"
                      min="0"
                      class="w-24 border border-gray-300 rounded px-2 py-1 text-xs"
                    />
                  </td>
                  <td class="px-3 py-2">
                    <input
                      v-model.number="v._stock"
                      type="number"
                      min="0"
                      class="w-20 border border-gray-300 rounded px-2 py-1 text-xs"
                    />
                  </td>
                  <td class="px-3 py-2">
                    <input v-model="v._active" type="checkbox" />
                  </td>
                  <td class="px-3 py-2">
                    <button class="text-xs text-indigo-600 hover:underline" @click="saveVariant(v)">
                      Save
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Image upload -->
        <section v-if="!isNew" class="bg-white border border-gray-200 rounded-lg p-5">
          <h2 class="font-medium text-gray-900 mb-3">Images</h2>
          <div class="flex flex-wrap gap-3 mb-3">
            <div v-for="img in productImages" :key="img.id" class="relative">
              <img :src="img.url" class="w-20 h-20 rounded object-cover bg-gray-100" />
              <button
                class="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 text-xs leading-5 text-center"
                @click="deleteImage(img.id)"
              >
                ×
              </button>
            </div>
          </div>
          <label
            class="cursor-pointer inline-flex items-center gap-2 px-4 py-2 border border-dashed border-gray-300 rounded-md text-sm text-gray-500 hover:border-indigo-400 hover:text-indigo-600"
          >
            <span>Upload image</span>
            <input type="file" accept="image/*" class="hidden" @change="uploadImage" />
          </label>
        </section>
      </div>

      <!-- Sidebar -->
      <div class="space-y-6">
        <!-- Status -->
        <section class="bg-white border border-gray-200 rounded-lg p-5">
          <h2 class="font-medium text-gray-900 mb-3">Status</h2>
          <select
            v-model="form.status"
            class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
          >
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </section>

        <!-- Category -->
        <section class="bg-white border border-gray-200 rounded-lg p-5">
          <h2 class="font-medium text-gray-900 mb-3">Category</h2>
          <select
            v-model="form.categoryId"
            class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
          >
            <option value="">— Uncategorised —</option>
            <option v-for="cat in categories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
        </section>

        <!-- SEO -->
        <section class="bg-white border border-gray-200 rounded-lg p-5 space-y-3">
          <h2 class="font-medium text-gray-900">SEO</h2>
          <div>
            <label class="block text-xs text-gray-500 mb-1">Title</label>
            <input
              v-model="form.seoTitle"
              type="text"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label class="block text-xs text-gray-500 mb-1">Description</label>
            <textarea
              v-model="form.seoDescription"
              rows="2"
              class="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
          </div>
        </section>

        <!-- Save -->
        <button
          class="w-full py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-md hover:bg-indigo-700"
          :disabled="saving"
          @click="save"
        >
          {{ saving ? 'Saving…' : isNew ? 'Create Product' : 'Save Changes' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, reactive } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { apiFetch } from '../../composables/useApi.js'

const route = useRoute()
const router = useRouter()
const isNew = computed(() => route.params['id'] === 'new')
const productId = computed(() => (isNew.value ? '' : (route.params['id'] as string)))

interface Attribute {
  id: string
  name: string
  type: string
  values: { id: string; value: string; colorHex?: string }[]
}
interface Category {
  id: string
  name: string
}
interface ProductOption {
  attributeId: string
  attribute: Attribute
}
interface VariantOptionRow {
  attributeValueId: string
  attributeValue: { id: string; value: string }
}
interface Variant {
  id: string
  sku: string
  price?: number | null
  stockQty: number
  isActive: boolean
  options: VariantOptionRow[]
  // local editing state
  _price: number
  _stock: number
  _active: boolean
}
interface ProductImage {
  id: string
  storageKey: string
  url: string
}

const form = reactive({
  name: '',
  slug: '',
  description: '',
  categoryId: '',
  status: 'draft' as string,
  basePrice: 0,
  currency: 'NPR',
  seoTitle: '',
  seoDescription: '',
  seoKeywords: '',
})
const tagsInput = ref('')
const saving = ref(false)
const error = ref('')

const categories = ref<Category[]>([])
const allAttributes = ref<Attribute[]>([])
const selectedAttrIds = ref<Set<string>>(new Set())
const savingOptions = ref(false)
const optionsResult = ref<{ variants: number } | null>(null)
const variants = ref<Variant[]>([])
const currentOptions = ref<ProductOption[]>([])
const productImages = ref<ProductImage[]>([])

function autoSlug() {
  if (isNew.value) {
    form.slug = form.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }
}

function toggleAttr(id: string) {
  if (selectedAttrIds.value.has(id)) selectedAttrIds.value.delete(id)
  else selectedAttrIds.value.add(id)
}

function getVariantValue(variant: Variant, attributeId: string): string {
  const opt = variant.options.find((o) =>
    allAttributes.value
      .find((a) => a.id === attributeId)
      ?.values.some((v) => v.id === o.attributeValueId),
  )
  return opt?.attributeValue.value ?? '—'
}

async function loadProduct() {
  if (isNew.value) return
  const p = await apiFetch<{
    name: string
    slug: string
    description?: string
    categoryId?: string
    status: string
    basePrice: number
    currency: string
    seoTitle?: string
    seoDescription?: string
    seoKeywords?: string
    tags: string[]
    options: ProductOption[]
    variants: Variant[]
    images: ProductImage[]
  }>(`/catalog/products/${productId.value}`)

  form.name = p.name
  form.slug = p.slug
  form.description = p.description ?? ''
  form.categoryId = p.categoryId ?? ''
  form.status = p.status
  form.basePrice = p.basePrice
  form.currency = p.currency
  form.seoTitle = p.seoTitle ?? ''
  form.seoDescription = p.seoDescription ?? ''
  form.seoKeywords = p.seoKeywords ?? ''
  tagsInput.value = p.tags.join(', ')

  currentOptions.value = p.options
  selectedAttrIds.value = new Set(p.options.map((o: ProductOption) => o.attributeId))

  variants.value = (p.variants ?? []).map((v) => ({
    ...v,
    _price: v.price ?? 0,
    _stock: v.stockQty,
    _active: v.isActive,
  }))

  productImages.value = p.images ?? []
}

async function save() {
  saving.value = true
  error.value = ''
  try {
    const body = {
      name: form.name,
      slug: form.slug,
      description: form.description || undefined,
      categoryId: form.categoryId || undefined,
      status: form.status,
      basePrice: form.basePrice,
      currency: form.currency,
      seoTitle: form.seoTitle || undefined,
      seoDescription: form.seoDescription || undefined,
      seoKeywords: form.seoKeywords || undefined,
      tags: tagsInput.value
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    }

    if (isNew.value) {
      const created = await apiFetch<{ id: string }>('/catalog/products', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      await router.push(`/catalog/products/${created.id}`)
    } else {
      await apiFetch(`/catalog/products/${productId.value}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      })
    }
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

async function saveOptions() {
  savingOptions.value = true
  optionsResult.value = null
  try {
    const result = await apiFetch<{ variants: number }>(
      `/catalog/products/${productId.value}/options`,
      {
        method: 'PUT',
        body: JSON.stringify({ attributeIds: [...selectedAttrIds.value] }),
      },
    )
    optionsResult.value = result
    await loadProduct()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    savingOptions.value = false
  }
}

async function saveVariant(v: Variant) {
  try {
    await apiFetch(`/catalog/products/${productId.value}/variants/${v.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        price: v._price || null,
        stockQty: v._stock,
        isActive: v._active,
      }),
    })
  } catch (e) {
    error.value = (e as Error).message
  }
}

async function uploadImage(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const fd = new FormData()
  fd.append('file', file)

  const { useAuthStore } = await import('../../stores/auth.js')
  const auth = useAuthStore()
  const headers: Record<string, string> = {}
  if (auth.accessToken) headers['Authorization'] = `Bearer ${auth.accessToken}`

  const BASE_URL = import.meta.env['VITE_API_BASE_URL'] ?? 'http://localhost:3001'
  const res = await fetch(`${BASE_URL}/catalog/products/${productId.value}/images`, {
    method: 'POST',
    headers,
    body: fd,
  })
  if (res.ok) {
    const img = await res.json()
    productImages.value.push(img)
  } else {
    error.value = 'Image upload failed'
  }
}

async function deleteImage(imageId: string) {
  if (!confirm('Delete this image?')) return
  try {
    await apiFetch(`/catalog/products/${productId.value}/images/${imageId}`, {
      method: 'DELETE',
    })
    productImages.value = productImages.value.filter((i) => i.id !== imageId)
  } catch (e) {
    error.value = (e as Error).message
  }
}

onMounted(async () => {
  await Promise.all([
    apiFetch<Category[]>('/catalog/categories').then((data) => {
      categories.value = data
    }),
    apiFetch<Attribute[]>('/catalog/attributes').then((data) => {
      allAttributes.value = data
    }),
    loadProduct(),
  ])
})
</script>
