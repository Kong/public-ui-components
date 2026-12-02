import useI18n from './useI18n'
import usePluginHelpers from './usePluginHelpers'
import { usePluginMetaData } from './usePluginMeta'
import { useCustomPluginApi } from './useCustomPluginApi'
import { useReferenceEntityNames } from './useReferenceEntityNames'
import { useStickyLayers } from './useStickyLayers'

// All composables must be exported as part of the default object for Cypress test stubs
export default {
  useI18n,
  usePluginMetaData,
  usePluginHelpers,
  useCustomPluginApi,
  useReferenceEntityNames,
  useStickyLayers,
}
