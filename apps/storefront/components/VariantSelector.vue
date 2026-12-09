<template>
  <div class="space-y-4">
    <!-- One option group per attribute -->
    <div v-for="option in product.options" :key="option.attribute.id" class="space-y-2">
      <div class="flex items-center gap-2">
        <span class="text-sm font-medium text-gray-700">{{ option.attribute.name }}</span>
        <span v-if="selectedValues[option.attribute.id]" class="text-sm text-gray-500">
          — {{ labelFor(option.attribute.id) }}
        </span>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="value in option.attribute.values"
          :key="value.id"
          type="button"
          :disabled="!isAvailable(option.attribute.id, value.id)"
          :class="[
            'relative px-4 py-2 text-sm border rounded-lg transition-all',
            selectedValues[option.attribute.id] === value.id
              ? 'border-primary bg-primary text-white'
              : 'border-gray-300 text-gray-700 hover:border-primary',
            !isAvailable(option.attribute.id, value.id)
              ? 'opacity-40 cursor-not-allowed line-through'
              : 'cursor-pointer',
          ]"
          @click="selectValue(option.attribute.id, value.id)"
        >
          <!-- Color swatch -->
          <span
            v-if="value.colorHex"
            :style="{ backgroundColor: value.colorHex }"
            class="inline-block w-4 h-4 rounded-full border border-gray-300 mr-1 align-middle"
          />
          {{ value.value }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface AttributeValue {
  id: string
  value: string
  colorHex: string | null
}

interface Attribute {
  id: string
  name: string
  values: AttributeValue[]
}

interface ProductOption {
  attribute: Attribute
}

interface VariantOptionEntry {
  attributeValue: {
    id: string
    attributeId: string
  }
}

interface Variant {
  id: string
  price: number
  currency: string
  compareAtPrice: number | null
  stockQty: number
  isActive: boolean
  images: { url: string; altText: string | null }[]
  options: VariantOptionEntry[]
}

interface Product {
  options: ProductOption[]
  variants: Variant[]
}

const props = defineProps<{ product: Product }>()
const emit = defineEmits<{
  (e: 'select', variant: Variant | null): void
}>()

// { attributeId → selectedAttributeValueId }
const selectedValues = ref<Record<string, string>>({})

// Pre-select the first value for each attribute
onMounted(() => {
  for (const option of props.product.options) {
    const firstAvail = option.attribute.values.find((v) => isAvailable(option.attribute.id, v.id))
    if (firstAvail) {
      selectedValues.value[option.attribute.id] = firstAvail.id
    }
  }
  emitSelection()
})

// Find a variant that matches ALL currently selected values
const selectedVariant = computed<Variant | null>(() => {
  const sel = selectedValues.value
  if (Object.keys(sel).length !== props.product.options.length) return null

  return (
    props.product.variants.find((v) =>
      v.options.every((o) => sel[o.attributeValue.attributeId] === o.attributeValue.id),
    ) ?? null
  )
})

// A value is "available" if selecting it (keeping the other current selections)
// results in at least one active variant with stock.
function isAvailable(attributeId: string, valueId: string): boolean {
  const hypothetical = { ...selectedValues.value, [attributeId]: valueId }

  return props.product.variants.some((v) => {
    if (!v.isActive) return false
    // Check this variant matches all hypothetical selected values (ignoring axes
    // where no selection has been made yet)
    return v.options.every((o) => {
      const sel = hypothetical[o.attributeValue.attributeId]
      return !sel || sel === o.attributeValue.id
    })
  })
}

function labelFor(attributeId: string): string {
  const selId = selectedValues.value[attributeId]
  if (!selId) return ''
  for (const option of props.product.options) {
    if (option.attribute.id !== attributeId) continue
    return option.attribute.values.find((v) => v.id === selId)?.value ?? ''
  }
  return ''
}

function selectValue(attributeId: string, valueId: string) {
  selectedValues.value = { ...selectedValues.value, [attributeId]: valueId }
  emitSelection()
}

function emitSelection() {
  emit('select', selectedVariant.value)
}

watch(selectedVariant, (v) => emit('select', v))
</script>
