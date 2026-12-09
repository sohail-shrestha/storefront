/**
 * Client-only plugin — initialises customer and cart stores on first load.
 * Runs after the tenant plugin so tenant state is already populated.
 */
export default defineNuxtPlugin(async () => {
  if (!import.meta.client) return
  const customerStore = useCustomerStore()
  const cartStore = useCartStore()
  await customerStore.init()
  await cartStore.init()
})
