<template>
  <NuxtLayout :name="templateId">
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
const { templateId } = useTheme()
</script>
