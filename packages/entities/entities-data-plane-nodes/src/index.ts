import ChangeLogLevelModal from './components/ChangeLogLevelModal.vue'
import useI18n from './composables/useI18n'

// `composables` stays exported only to avoid a breaking change. Since #3618 removed `useAsyncScheduler`
// and `useLogLevels`, it holds just the package-internal `useI18n`, which no consumer uses.
const composables = {
  useI18n,
}

export { ChangeLogLevelModal }
export { composables }

export * from './types'
