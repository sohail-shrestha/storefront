<template>
  <div class="p-6 max-w-4xl mx-auto">
    <h1 class="text-2xl font-semibold text-gray-900 mb-6">Store Admin</h1>

    <div class="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-400">Orders</div>
    <div class="grid grid-cols-3 gap-4 mb-8">
      <RouterLink
        to="/orders"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Orders</div>
        <div class="text-sm text-gray-500 mt-1">View and manage orders</div>
      </RouterLink>
    </div>

    <div class="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-400">Catalog</div>
    <div class="grid grid-cols-3 gap-4 mb-8">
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

    <div class="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-400">Store</div>
    <div class="grid grid-cols-3 gap-4 mb-8">
      <RouterLink
        to="/theme"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Theme</div>
        <div class="text-sm text-gray-500 mt-1">Colors, fonts, templates</div>
      </RouterLink>
      <RouterLink
        to="/analytics"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Analytics</div>
        <div class="text-sm text-gray-500 mt-1">Visitors and page views</div>
      </RouterLink>
      <RouterLink
        to="/billing"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Billing</div>
        <div class="text-sm text-gray-500 mt-1">Plan, usage, invoices</div>
      </RouterLink>
    </div>
    <div class="mb-2 text-xs font-semibold uppercase tracking-widest text-gray-400 mt-8">
      Settings
    </div>
    <div class="grid grid-cols-3 gap-4">
      <RouterLink
        to="/settings/payment-methods"
        class="block p-5 bg-white border border-gray-200 rounded-lg hover:border-indigo-400 hover:shadow-sm"
      >
        <div class="text-lg font-medium text-gray-900">Payment Methods</div>
        <div class="text-sm text-gray-500 mt-1">COD, eSewa credentials</div>
      </RouterLink>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>
