<template>
  <div class="max-w-4xl mx-auto px-4 py-8">
    <div class="flex items-center justify-between mb-8">
      <h1 class="text-2xl font-bold text-gray-900">Theme Settings</h1>
      <div class="flex gap-3">
        <a :href="storefrontUrl" target="_blank" rel="noopener" class="btn-secondary text-sm"
          >View store ↗</a
        >
        <a
          v-if="previewToken"
          :href="`${storefrontUrl}?preview=${previewToken}`"
          target="_blank"
          rel="noopener"
          class="btn-secondary text-sm"
          >Preview draft ↗</a
        >
        <button
          v-else
          @click="getPreviewToken"
          :disabled="loadingPreview"
          class="btn-secondary text-sm"
        >
          {{ loadingPreview ? 'Loading…' : 'Preview draft' }}
        </button>
        <button @click="publish" :disabled="publishing" class="btn-primary text-sm">
          {{ publishing ? 'Publishing…' : 'Publish' }}
        </button>
      </div>
    </div>

    <div v-if="loading" class="text-gray-500 text-sm">Loading theme settings…</div>

    <div v-else class="space-y-8">
      <!-- Success / error messages -->
      <div
        v-if="successMsg"
        class="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm text-green-700"
      >
        {{ successMsg }}
      </div>
      <div
        v-if="errorMsg"
        class="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700"
      >
        {{ errorMsg }}
      </div>

      <!-- Template selection -->
      <section class="bg-white border border-gray-200 rounded-xl p-6">
        <h2 class="font-semibold text-gray-900 mb-4">Template</h2>
        <div class="grid grid-cols-3 gap-4">
          <div
            v-for="tmpl in templates"
            :key="tmpl.id"
            class="relative flex flex-col border-2 rounded-xl overflow-hidden transition-colors cursor-pointer"
            :class="
              templateId === tmpl.id ? 'border-indigo-500' : 'border-gray-200 hover:border-gray-400'
            "
            @click="templateId = tmpl.id"
          >
            <!-- SVG thumbnail -->
            <div class="relative bg-gray-50">
              <!-- Classic -->
              <svg
                v-if="tmpl.id === 'default'"
                viewBox="0 0 240 140"
                class="w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="240" height="140" fill="#f9fafb" />
                <rect x="0" y="0" width="240" height="22" fill="#ffffff" />
                <rect x="8" y="7" width="40" height="8" rx="2" fill="#6366f1" />
                <rect x="160" y="8" width="22" height="6" rx="2" fill="#d1d5db" />
                <rect x="188" y="8" width="22" height="6" rx="2" fill="#d1d5db" />
                <rect x="216" y="8" width="16" height="6" rx="2" fill="#d1d5db" />
                <rect x="0" y="22" width="240" height="48" fill="#6366f1" />
                <rect x="60" y="34" width="120" height="10" rx="3" fill="#ffffff" opacity="0.9" />
                <rect x="85" y="49" width="70" height="7" rx="2" fill="#ffffff" opacity="0.6" />
                <rect x="8" y="80" width="52" height="48" rx="4" fill="#ffffff" />
                <rect x="8" y="80" width="52" height="28" rx="4" fill="#e5e7eb" />
                <rect x="12" y="112" width="30" height="5" rx="2" fill="#374151" />
                <rect x="68" y="80" width="52" height="48" rx="4" fill="#ffffff" />
                <rect x="68" y="80" width="52" height="28" rx="4" fill="#e5e7eb" />
                <rect x="72" y="112" width="30" height="5" rx="2" fill="#374151" />
                <rect x="128" y="80" width="52" height="48" rx="4" fill="#ffffff" />
                <rect x="128" y="80" width="52" height="28" rx="4" fill="#e5e7eb" />
                <rect x="132" y="112" width="30" height="5" rx="2" fill="#374151" />
                <rect x="188" y="80" width="44" height="48" rx="4" fill="#ffffff" />
                <rect x="188" y="80" width="44" height="28" rx="4" fill="#e5e7eb" />
                <rect x="192" y="112" width="26" height="5" rx="2" fill="#374151" />
              </svg>

              <!-- Boutique -->
              <svg
                v-else-if="tmpl.id === 'boutique'"
                viewBox="0 0 240 140"
                class="w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="240" height="140" fill="#f9fafb" />
                <rect x="0" y="0" width="240" height="12" fill="#6366f1" />
                <rect x="85" y="3" width="70" height="5" rx="2" fill="#ffffff" opacity="0.7" />
                <rect x="0" y="12" width="240" height="30" fill="#ffffff" />
                <rect x="85" y="19" width="70" height="10" rx="3" fill="#374151" />
                <rect x="55" y="34" width="28" height="4" rx="2" fill="#9ca3af" />
                <rect x="90" y="34" width="28" height="4" rx="2" fill="#9ca3af" />
                <rect x="125" y="34" width="28" height="4" rx="2" fill="#9ca3af" />
                <rect x="160" y="34" width="28" height="4" rx="2" fill="#9ca3af" />
                <rect x="0" y="42" width="240" height="40" fill="#f3f4f6" />
                <rect x="70" y="51" width="100" height="8" rx="3" fill="#374151" />
                <rect x="90" y="63" width="60" height="5" rx="2" fill="#9ca3af" />
                <rect x="12" y="90" width="58" height="42" rx="4" fill="#ffffff" />
                <rect x="12" y="90" width="58" height="26" rx="4" fill="#e5e7eb" />
                <rect x="16" y="120" width="38" height="4" rx="2" fill="#374151" />
                <rect x="82" y="90" width="58" height="42" rx="4" fill="#ffffff" />
                <rect x="82" y="90" width="58" height="26" rx="4" fill="#e5e7eb" />
                <rect x="86" y="120" width="38" height="4" rx="2" fill="#374151" />
                <rect x="152" y="90" width="58" height="42" rx="4" fill="#ffffff" />
                <rect x="152" y="90" width="58" height="26" rx="4" fill="#e5e7eb" />
                <rect x="156" y="120" width="38" height="4" rx="2" fill="#374151" />
              </svg>

              <!-- Bold -->
              <svg
                v-else-if="tmpl.id === 'bold'"
                viewBox="0 0 240 140"
                class="w-full"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="240" height="140" fill="#111827" />
                <rect x="0" y="0" width="240" height="24" fill="#111827" />
                <rect x="8" y="8" width="44" height="9" rx="2" fill="#ffffff" />
                <rect x="160" y="10" width="20" height="5" rx="2" fill="#6b7280" />
                <rect x="186" y="10" width="20" height="5" rx="2" fill="#6b7280" />
                <rect x="212" y="10" width="20" height="5" rx="2" fill="#6b7280" />
                <rect x="0" y="24" width="240" height="52" fill="#1f2937" />
                <rect x="8" y="34" width="140" height="14" rx="3" fill="#ffffff" />
                <rect x="8" y="52" width="90" height="8" rx="2" fill="#9ca3af" />
                <rect x="8" y="64" width="60" height="8" rx="4" fill="#6366f1" />
                <rect x="8" y="84" width="52" height="48" rx="4" fill="#1f2937" />
                <rect x="8" y="84" width="52" height="28" rx="4" fill="#374151" />
                <rect x="12" y="116" width="32" height="5" rx="2" fill="#d1d5db" />
                <rect x="68" y="84" width="52" height="48" rx="4" fill="#1f2937" />
                <rect x="68" y="84" width="52" height="28" rx="4" fill="#374151" />
                <rect x="72" y="116" width="32" height="5" rx="2" fill="#d1d5db" />
                <rect x="128" y="84" width="52" height="48" rx="4" fill="#1f2937" />
                <rect x="128" y="84" width="52" height="28" rx="4" fill="#374151" />
                <rect x="132" y="116" width="32" height="5" rx="2" fill="#d1d5db" />
                <rect x="188" y="84" width="44" height="48" rx="4" fill="#1f2937" />
                <rect x="188" y="84" width="44" height="28" rx="4" fill="#374151" />
                <rect x="192" y="116" width="28" height="5" rx="2" fill="#d1d5db" />
              </svg>

              <!-- Selected checkmark badge -->
              <div
                v-if="templateId === tmpl.id"
                class="absolute top-2 right-2 w-5 h-5 rounded-full bg-indigo-500 flex items-center justify-center"
              >
                <svg
                  class="w-3 h-3 text-white"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="3"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
            </div>

            <!-- Label row -->
            <div class="flex items-center justify-between px-3 py-2 bg-white">
              <span class="text-sm font-medium text-gray-700">{{ tmpl.label }}</span>
              <a
                v-if="previewToken"
                :href="`${storefrontUrl}?preview=${previewToken}&template=${tmpl.id}`"
                target="_blank"
                rel="noopener"
                class="text-xs text-indigo-600 hover:underline"
                @click.stop
                >Preview ↗</a
              >
            </div>
          </div>
        </div>
      </section>

      <!-- Colors -->
      <section class="bg-white border border-gray-200 rounded-xl p-6">
        <h2 class="font-semibold text-gray-900 mb-4">Colors</h2>
        <div class="grid grid-cols-2 md:grid-cols-3 gap-6">
          <div v-for="field in colorFields" :key="field.key" class="space-y-1">
            <label class="text-sm font-medium text-gray-700">{{ field.label }}</label>
            <div class="flex items-center gap-3">
              <input
                type="color"
                :value="tokens[field.key as keyof typeof tokens] as string"
                @input="
                  (tokens as Record<string, unknown>)[field.key] = (
                    $event.target as HTMLInputElement
                  ).value
                "
                class="w-10 h-10 rounded cursor-pointer border border-gray-200 p-0.5"
              />
              <input
                type="text"
                :value="tokens[field.key as keyof typeof tokens] as string"
                @change="
                  (tokens as Record<string, unknown>)[field.key] = (
                    $event.target as HTMLInputElement
                  ).value
                "
                class="input flex-1 text-sm font-mono"
                pattern="^#[0-9a-fA-F]{6}$"
                maxlength="7"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Typography + UI -->
      <section class="bg-white border border-gray-200 rounded-xl p-6">
        <h2 class="font-semibold text-gray-900 mb-4">Typography & Style</h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Font family</label>
            <select v-model="tokens.fontFamily" class="input w-full">
              <option v-for="font in availableFonts" :key="font" :value="font">{{ font }}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Button radius</label>
            <select v-model="tokens.radiusButton" class="input w-full">
              <option value="0">Square</option>
              <option value="0.25rem">Slightly rounded</option>
              <option value="0.375rem">Rounded (default)</option>
              <option value="0.75rem">More rounded</option>
              <option value="9999px">Pill</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Button style</label>
            <select v-model="tokens.buttonStyle" class="input w-full">
              <option value="solid">Solid</option>
              <option value="outline">Outline</option>
              <option value="ghost">Ghost</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Save draft button -->
      <div class="flex justify-end">
        <button @click="saveDraft" :disabled="saving" class="btn-primary">
          {{ saving ? 'Saving…' : 'Save draft' }}
        </button>
      </div>

      <!-- Version history -->
      <section v-if="versions.length" class="bg-white border border-gray-200 rounded-xl p-6">
        <h2 class="font-semibold text-gray-900 mb-4">Version History</h2>
        <ul class="space-y-2">
          <li v-for="v in versions" :key="v.id" class="flex items-center justify-between text-sm">
            <span class="text-gray-600"
              >Published {{ formatDate(v.publishedAt) }} — {{ v.templateId }}</span
            >
            <button @click="restoreVersion(v.id)" class="text-primary hover:underline text-xs">
              Restore
            </button>
          </li>
        </ul>
      </section>

      <!-- Page builder -->
      <section class="bg-white border border-gray-200 rounded-xl p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="font-semibold text-gray-900">Page Builder</h2>
          <span
            v-if="!pageBuilderEnabled"
            class="text-xs bg-amber-100 text-amber-700 px-2 py-1 rounded-full"
            >Pro plan required</span
          >
        </div>

        <div v-if="!pageBuilderEnabled" class="text-center py-8 text-gray-400">
          <p class="text-sm mb-2">
            The page builder lets you create and edit custom pages with sections.
          </p>
          <p class="text-sm">Upgrade to Pro to unlock this feature.</p>
        </div>

        <div v-else>
          <router-link to="/theme/pages" class="btn-secondary text-sm">Manage pages →</router-link>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { useApi } from '../../composables/useApi.js'

const { apiFetch } = useApi()

const STOREFRONT_URL = import.meta.env['VITE_STOREFRONT_URL'] ?? 'http://localhost:3000'
const storefrontUrl = STOREFRONT_URL

const AVAILABLE_FONTS = [
  'Inter',
  'Poppins',
  'Roboto',
  'Open Sans',
  'Lato',
  'Nunito',
  'Montserrat',
  'Raleway',
]

const templates = [
  { id: 'default', label: 'Classic' },
  { id: 'boutique', label: 'Boutique' },
  { id: 'bold', label: 'Bold' },
]

const colorFields = [
  { key: 'colorPrimary', label: 'Primary color' },
  { key: 'colorSecondary', label: 'Secondary color' },
  { key: 'colorAccent', label: 'Accent color' },
  { key: 'colorBackground', label: 'Background' },
  { key: 'colorText', label: 'Text color' },
]

const availableFonts = AVAILABLE_FONTS

// State
const loading = ref(true)
const saving = ref(false)
const publishing = ref(false)
const loadingPreview = ref(false)
const successMsg = ref('')
const errorMsg = ref('')
const previewToken = ref<string | null>(null)
const templateId = ref('default')
const pageBuilderEnabled = ref(false)
const versions = ref<{ id: string; templateId: string; publishedAt: string }[]>([])

const tokens = reactive({
  colorPrimary: '#1a73e8',
  colorSecondary: '#f8fafc',
  colorAccent: '#f59e0b',
  colorBackground: '#ffffff',
  colorText: '#111827',
  fontFamily: 'Inter',
  radiusButton: '0.375rem',
  buttonStyle: 'solid' as 'solid' | 'outline' | 'ghost',
  logoKey: null as string | null,
  faviconKey: null as string | null,
})

function showSuccess(msg: string) {
  successMsg.value = msg
  errorMsg.value = ''
  setTimeout(() => {
    successMsg.value = ''
  }, 3000)
}

function showError(msg: string) {
  errorMsg.value = msg
  successMsg.value = ''
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString()
}

onMounted(async () => {
  try {
    const [data, tokenData] = await Promise.all([
      apiFetch<{
        templateId: string
        draftTokens: Record<string, unknown>
        pageBuilderEnabled: boolean
        versions: { id: string; templateId: string; publishedAt: string }[]
      }>('/staff/theme'),
      apiFetch<{ previewToken: string }>('/staff/theme/preview-token').catch(() => null),
    ])

    templateId.value = data.templateId
    pageBuilderEnabled.value = data.pageBuilderEnabled
    versions.value = data.versions

    const t = data.draftTokens as typeof tokens
    Object.assign(tokens, t)

    if (tokenData) previewToken.value = tokenData.previewToken
  } catch {
    showError('Failed to load theme settings.')
  } finally {
    loading.value = false
  }
})

async function saveDraft() {
  saving.value = true
  try {
    await apiFetch('/staff/theme', {
      method: 'PUT',
      body: JSON.stringify({ templateId: templateId.value, tokens }),
    })
    showSuccess('Draft saved.')
  } catch {
    showError('Failed to save draft.')
  } finally {
    saving.value = false
  }
}

async function publish() {
  publishing.value = true
  try {
    // Save current state (template + tokens) to draft first, then publish
    await apiFetch('/staff/theme', {
      method: 'PUT',
      body: JSON.stringify({ templateId: templateId.value, tokens }),
    })
    await apiFetch('/staff/theme/publish', { method: 'POST' })
    showSuccess('Theme published successfully!')
  } catch {
    showError('Failed to publish theme.')
  } finally {
    publishing.value = false
  }
}

async function getPreviewToken() {
  loadingPreview.value = true
  try {
    const data = await apiFetch<{ previewToken: string }>('/staff/theme/preview-token')
    previewToken.value = data.previewToken
    showSuccess('Preview link ready.')
  } catch {
    showError('Failed to generate preview link.')
  } finally {
    loadingPreview.value = false
  }
}

async function restoreVersion(versionId: string) {
  if (!confirm('Restore this version to your draft?')) return
  try {
    await apiFetch(`/staff/theme/restore/${versionId}`, { method: 'POST' })
    showSuccess('Version restored to draft.')
    // Reload the page data
    window.location.reload()
  } catch {
    showError('Failed to restore version.')
  }
}
</script>
