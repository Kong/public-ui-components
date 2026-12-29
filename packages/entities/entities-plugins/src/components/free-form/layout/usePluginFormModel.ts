import { computed, inject, nextTick, ref } from 'vue'
import { has, pick } from 'lodash-es'
import { useLocalStorage } from '@vueuse/core'
import { EXPRESSIONS_FIELD } from '@kong-ui-public/freeform'
import { FEATURE_FLAGS } from '../../../constants'
import useI18n from '../../../composables/useI18n'

import type { Ref } from 'vue'
import type { SegmentedControlOption } from '@kong/kongponents'
import type { FormSchema } from '@kong-ui-public/freeform'
import type { FreeFormPluginData, PluginScopeName } from '../types'
import type { PluginFormLayoutProps } from './provider'

/**
 * The non-visual half of a plugin form layout.
 *
 * A layout decides how the plugin form *looks* — numbered step blocks
 * (`StandardLayout`), a left nav (`openid-connect/OidcGroupedLayout`), or
 * whatever a host app provides. Everything in this file is the part that must
 * be identical whichever layout renders, and two pieces of it fail **silently**
 * when a layout gets them wrong:
 *
 * - dropping `expressions` from the controlled fields disables every
 *   expression editor with no error;
 * - dropping a synthesized root field (`protocols`, `instance_name`, …) means
 *   the field simply never renders.
 *
 * So it lives here and is consumed, not copied.
 */

/**
 * Root fields of the plugin entity that the free-form engine owns. `prunedData`
 * picks the host's model down to these keys, so anything missing here never
 * reaches the form.
 */
export const FREE_FORM_CONTROLLED_FIELDS: Array<keyof FreeFormPluginData> = [
  // plugin specific config
  'config',
  // Expression overrides for `config`'s expressible fields. Required here too,
  // not just in the schema allowlist: `prunedData` picks the model down to these
  // keys, so leaving it out means a saved plugin's expressions never load.
  EXPRESSIONS_FIELD,
  'partials',
  '__ui_data',

  // general info
  'enabled',
  'protocols',
  'instance_name',
  'condition',
  'tags',

  // scope
  'consumer',
  'consumer_group',
  'route',
  'service',
]

/** Used when the plugin schema has no `protocols` field */
const ALL_PROTOCOLS = ['grpc', 'grpcs', 'http', 'https', 'tcp', 'tls', 'tls_passthrough', 'udp', 'ws', 'wss']

/**
 * Root fields of the plugin schema the freeform engine renders. `expressions`
 * is not rendered as a field of its own (`Form` filters it out of
 * `childFields`), but it has to reach `Form` so each expressible field can
 * resolve its twin — dropping it here silently disables every expression
 * control.
 */
const FREE_FORM_SCHEMA_KEYS = ['config', EXPRESSIONS_FIELD]

export type EditorMode = 'form' | 'code'

/**
 * The form instance a layout holds a template ref to — `PluginConfigurationForm`,
 * which exposes the engine's value accessors.
 */
interface FormInstance {
  getValue: () => Record<string, any>
  setValue: (value: Record<string, any>) => void
  /**
   * The engine's "no value" for a field, which is schema-dependent (`null` or
   * `undefined` per `FormConfig.emptyFieldValue`) — hence `any`, so it can be
   * written back into a typed scope field.
   */
  getEmptyValue: () => any
}

export function usePluginFormModel<T extends FreeFormPluginData>(
  props: PluginFormLayoutProps<T>,
  formRef: Ref<FormInstance | null | undefined>,
) {
  const { i18n: { t } } = useI18n()

  const enableConditionField = inject<boolean>(FEATURE_FLAGS.KM_2306_CONDITION_FIELD_314, false)

  /**
   * Whether the plugin schema's `config` record has any fields to render. When
   * it doesn't (and no `configSections` are provided), the default single
   * config step has nothing to show and is hidden entirely.
   */
  const hasConfigFields = computed(() => {
    const configField = props.schema.fields.find(field => Object.keys(field)[0] === 'config')
    const configSchema = configField?.config
    return !!configSchema && 'fields' in configSchema && Array.isArray(configSchema.fields) && configSchema.fields.length > 0
  })

  const scopeEntityFields = computed(() => props.scopeOptions?.entityFields ?? [])

  const freeFormSchema = computed(() => {
    const result: FormSchema = {
      type: 'record',
      fields: props.schema.fields.filter(item => FREE_FORM_SCHEMA_KEYS.includes(Object.keys(item)[0])),
    }

    result.fields.push({ enabled: { type: 'boolean', default: true } })

    // `partials` is a field of every plugin entity, so the plugin schema doesn't
    // have it. `RedisSelector` renders it: without it in the schema, an error on it
    // (e.g. `partials[0].id` of a partial that no longer exists) can't match.
    if (props.schema.supported_partials) {
      result.fields.push({
        partials: {
          type: 'array',
          elements: {
            type: 'record',
            fields: [
              { id: { type: 'string' } },
              { name: { type: 'string' } },
              { path: { type: 'string' } },
            ],
          },
        },
      })
    }

    scopeEntityFields.value.forEach((field) => {
      result.fields.push({
        [field.name]: {
          type: 'foreign',
          reference: field.entity,
          description: field.help,
        },
      })
    })

    const protocols = props.schema.fields.find(item => Object.keys(item)[0] === 'protocols')?.protocols as Record<string, any> | undefined
    const protocolsDefault: string[] = protocols?.default ?? []
    result.fields.push({
      protocols: {
        type: 'set',
        elements: {
          type: 'string',
          one_of: protocols?.elements?.one_of?.length ? protocols.elements.one_of : ALL_PROTOCOLS,
        },
        default: [...protocolsDefault],
        required: true,
        description: t('plugins.form.fields.protocols.help'),
        help: t('plugins.form.fields.protocols.placeholderWithDefaultValues', {
          protocols: protocolsDefault.join(', '),
        }),
      },
    })

    result.fields.push({
      instance_name: {
        type: 'string',
        description: t('plugins.form.fields.instance_name.help'),
      },
    })

    result.fields.push({
      tags: {
        type: 'set',
        elements: {
          type: 'string',
        },
        description: t('plugins.form.fields.tags.help'),
        default: [],
      },
    })

    if (enableConditionField) {
      result.fields.push({
        condition: {
          type: 'string',
          description: t('plugins.form.fields.condition.tooltip'),
        },
      })
    }

    return result
  })

  const freeFormFieldNames = computed(() =>
    new Set(freeFormSchema.value.fields.map(f => Object.keys(f)[0])),
  )

  /**
   * Avoid passing freeform data that it can't handle. e.g. `scope`, `update_time`
   * freeform would pass these unknown values back through the update method, and they would end up in the submitted payload
   */
  const prunedData = computed(() => pick(props.model, FREE_FORM_CONTROLLED_FIELDS) as Partial<T>)

  /**
   * The scope-related field keys in freeform data model, e.g. `service`, `route`, `consumer`, `consumer_group`
   */
  const scopeFields = computed<PluginScopeName[]>(() => scopeEntityFields.value.map(field => field.name))

  function hasScopeId(value: any): value is { id: string } {
    return has(value, 'id') && value.id != null
  }

  function getDefaultScopes(): Partial<T> {
    return { ...props.scopeOptions?.defaults } as Partial<T>
  }

  // Cache of scope-related fields to restore when toggling scoped on/off
  const scopesCache = ref(
    props.isEditing
      ? pick(prunedData.value, scopeFields.value)
      // For new plugin, start with the preselected scope
      : getDefaultScopes(),
  )

  // `scopeIds` is not reactive. Initialize `scoped` in one shot.
  const scoped = ref(Object.values(scopesCache.value).some(hasScopeId))

  let skipUpdateScopeCache = false

  function prepareFormData(data: Partial<T>): Partial<T> {
    if (props.isEditing) return data

    return { ...data, ...getDefaultScopes() }
  }

  function handleScopeChange() {
    if (!formRef.value) return

    const { getValue, setValue, getEmptyValue } = formRef.value
    const currentData = getValue() as T
    const nextData = { ...currentData }

    if (scoped.value) {
      // restore cached scope ids
      scopeFields.value.forEach((field) => {
        nextData[field] = scopesCache.value[field] ?? getEmptyValue()
      })
    } else {
      // clear scope ids
      scopeFields.value.forEach((field) => {
        nextData[field] = getEmptyValue()
      })
    }

    skipUpdateScopeCache = true
    setValue(nextData)

    // Prevent updating the cache right after clearing it
    nextTick(() => {
      skipUpdateScopeCache = false
    })
  }

  function updateScopeCache(value: T) {
    scopeFields.value.forEach((field) => {
      const val = value[field]
      if (has(val, 'id') && val.id != null) {
        (scopesCache.value[field] as { id: string }) = val
      } else {
        (scopesCache.value[field] as null) = null
      }
    })
  }

  /**
   * Keeps the scope cache and the Global/Scoped selection in step with the
   * form's own data. `editorMode` is passed in because code mode can change
   * the scope fields without touching the radios.
   */
  function handleDataChange(value: T, editorMode: EditorMode = 'form') {
    if (!skipUpdateScopeCache) {
      updateScopeCache(value)
    }

    // Update scoped state based on current form data from code editor mode
    if (editorMode === 'code') {
      // Check if at least one scope-related field is filled
      const nextScoped = scopeFields.value.some((field) => hasScopeId(value[field]))

      // Update scoped state if it differs from the current state
      if (nextScoped !== scoped.value) {
        scoped.value = nextScoped
      }
    }
  }

  return {
    /**
     * Whether the `condition` field was synthesized into the schema. A layout
     * that renders `ConditionField` must gate on this — the field is not in
     * the schema when the flag is off, so rendering it anyway errors.
     */
    enableConditionField,
    hasConfigFields,
    freeFormSchema,
    freeFormFieldNames,
    prunedData,
    scopeEntityFields,
    scopeFields,
    scoped,
    prepareFormData,
    handleScopeChange,
    handleDataChange,
  }
}

/**
 * The form/code switcher. Separate from `usePluginFormModel` because the mode
 * is a `defineModel` the layout owns — callers that want to drive it
 * externally bind `v-model:editor-mode`.
 */
export function useEditorMode(
  editorModeModel: Ref<EditorMode | undefined>,
  options: { hideEditorModeSwitcher: () => boolean },
) {
  const { i18n: { t } } = useI18n()
  const enableCodeMode = inject<boolean>(FEATURE_FLAGS.KM_2262_CODE_MODE, false)

  const editorModePreference = useLocalStorage<EditorMode>('plugin-editor-mode', 'form')

  // If no binding is provided, the model falls back to the persisted preference
  // (when code mode is enabled) or `'form'`. Done via computed wrapper because
  // `defineModel`'s `default` is hoisted to module scope and cannot reference
  // `enableCodeMode`.
  const editorMode = computed<EditorMode>({
    get: () => editorModeModel.value ?? (enableCodeMode ? editorModePreference.value : 'form'),
    set: (value) => {
      editorModeModel.value = value
    },
  })

  const showEditorModeSwitcher = computed(() => enableCodeMode && !options.hideEditorModeSwitcher())

  const editorModeOptions: Array<SegmentedControlOption<EditorMode>> = [
    {
      label: t('plugins.free-form.editor_mode.visual'),
      value: 'form',
    },
    {
      label: t('plugins.free-form.editor_mode.code'),
      value: 'code',
    },
  ]

  function handleEditorModeChange(newMode: EditorMode) {
    editorMode.value = newMode
    editorModePreference.value = newMode
  }

  return {
    editorMode,
    showEditorModeSwitcher,
    editorModeOptions,
    handleEditorModeChange,
  }
}
