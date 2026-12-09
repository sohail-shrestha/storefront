<template>
  <div class="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4">
    <div class="max-w-md w-full text-center">
      <div v-if="error.statusCode === 503">
        <h1 class="text-4xl font-bold text-gray-800 mb-4">Temporarily Unavailable</h1>
        <p class="text-gray-500 mb-8">
          This store is temporarily unavailable. Please try again later.
        </p>
      </div>
      <div v-else-if="error.statusCode === 404">
        <h1 class="text-4xl font-bold text-gray-800 mb-4">Store Not Found</h1>
        <p class="text-gray-500 mb-8">The store you're looking for doesn't exist or has moved.</p>
      </div>
      <div v-else>
        <h1 class="text-4xl font-bold text-gray-800 mb-4">Something went wrong</h1>
        <p class="text-gray-500 mb-8">An unexpected error occurred. Please try again later.</p>
      </div>
      <p class="text-sm text-gray-400">Error {{ error.statusCode }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const { error } = toRefs(props)
useHead({ title: `Error ${error.value.statusCode}` })
</script>
