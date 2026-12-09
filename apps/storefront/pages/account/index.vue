<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">My Account</h1>

    <div v-if="customerStore.profile" class="grid grid-cols-1 md:grid-cols-3 gap-8">
      <!-- Sidebar nav -->
      <nav class="space-y-1">
        <NuxtLink
          to="/account"
          class="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-primary/10 text-primary"
          exact-active-class="bg-primary/10 text-primary"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
            />
          </svg>
          Profile
        </NuxtLink>
        <NuxtLink
          to="/account/orders"
          class="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
            />
          </svg>
          Orders
        </NuxtLink>
        <NuxtLink
          to="/account/addresses"
          class="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
            />
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
          Addresses
        </NuxtLink>
        <button
          class="w-full flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 text-left"
          @click="handleLogout"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
            />
          </svg>
          Sign out
        </button>
      </nav>

      <!-- Profile details -->
      <div class="md:col-span-2 space-y-6">
        <div class="bg-white border border-gray-200 rounded-xl p-6">
          <h2 class="font-semibold text-gray-900 mb-4">Profile</h2>
          <dl class="space-y-3 text-sm">
            <div class="flex gap-4">
              <dt class="w-24 shrink-0 text-gray-500">Name</dt>
              <dd class="text-gray-900 font-medium">{{ customerStore.profile.name }}</dd>
            </div>
            <div class="flex gap-4">
              <dt class="w-24 shrink-0 text-gray-500">Email</dt>
              <dd class="text-gray-900 font-medium">{{ customerStore.profile.email }}</dd>
            </div>
            <div class="flex gap-4">
              <dt class="w-24 shrink-0 text-gray-500">Email verified</dt>
              <dd>
                <span
                  v-if="customerStore.profile.emailVerifiedAt"
                  class="text-green-600 font-medium"
                >
                  Verified
                </span>
                <span v-else class="text-amber-500 font-medium">Not verified</span>
              </dd>
            </div>
            <div class="flex gap-4">
              <dt class="w-24 shrink-0 text-gray-500">Member since</dt>
              <dd class="text-gray-900">{{ formatDate(customerStore.profile.createdAt) }}</dd>
            </div>
          </dl>
        </div>

        <!-- Addresses summary -->
        <div class="bg-white border border-gray-200 rounded-xl p-6">
          <div class="flex items-center justify-between mb-4">
            <h2 class="font-semibold text-gray-900">Addresses</h2>
            <NuxtLink to="/account/addresses" class="text-sm text-primary hover:underline">
              Manage →
            </NuxtLink>
          </div>
          <p v-if="!customerStore.profile.addresses.length" class="text-sm text-gray-400">
            No addresses saved yet.
          </p>
          <div v-else class="text-sm text-gray-700">
            <p>
              {{ customerStore.profile.addresses.length }} address{{
                customerStore.profile.addresses.length !== 1 ? 'es' : ''
              }}
              saved.
            </p>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="text-center py-16 text-gray-400">Loading…</div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

const customerStore = useCustomerStore()
const cartStore = useCartStore()
const tenant = useTenant()

async function handleLogout() {
  await customerStore.logout()
  cartStore.clear()
  await navigateTo('/account/login')
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-NP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

useHead({
  title: computed(() => `Account — ${tenant.value?.name ?? 'Store'}`),
})
</script>
