import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(localStorage.getItem('sa_access_token'))
  const isAuthenticated = computed(() => !!accessToken.value)

  function setToken(token: string) {
    accessToken.value = token
    localStorage.setItem('sa_access_token', token)
  }

  function clearToken() {
    accessToken.value = null
    localStorage.removeItem('sa_access_token')
  }

  return { accessToken, isAuthenticated, setToken, clearToken }
})
