<template>
  <div class="p-6 max-w-4xl mx-auto">
    <h1 class="text-2xl font-semibold text-gray-900 mb-6">Store Admin</h1>

    <div class="grid grid-cols-3 gap-4">
      <RouterLink
        to="/catalog/products"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Products</div>
        <div class="text-sm text-gray-500 mt-1">Manage your catalog</div>
      </RouterLink>
      <RouterLink
        to="/catalog/categories"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Categories</div>
        <div class="text-sm text-gray-500 mt-1">Organise products</div>
      </RouterLink>
      <RouterLink
        to="/catalog/attributes"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Attributes</div>
        <div class="text-sm text-gray-500 mt-1">Size, Color, Finish…</div>
      </RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>
