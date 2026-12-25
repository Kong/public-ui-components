<template>
  <KBadge :appearance="status ? 'success' : 'neutral'">
    {{ status ? t('baseConfigCard.statusBadge.enabledLabel') : t('baseConfigCard.statusBadge.disabledLabel') }}
  </KBadge>
</template>

<script setup lang="ts">
import useI18n from '../../composables/useI18n'
defineProps({
  status: {
    type: Boolean,
    default: false,
  },
})

const { i18n: { t } } = useI18n()
</script>
