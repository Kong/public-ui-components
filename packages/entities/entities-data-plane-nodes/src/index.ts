import ChangeLogLevelModal from './components/ChangeLogLevelModal.vue'
import useI18n from './composables/useI18n'

// `composables` is part of the public API (Kong Manager calls `composables.useI18n()`), so keep the object here.
const composables = {
  useI18n,
}

export { ChangeLogLevelModal }
export { composables }

export * from './types'
