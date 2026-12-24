import { cloneDeep, get, isEqual, isFunction, omit } from 'lodash-es'
import { createInjectionState } from '@vueuse/core'
import { createRenderRuleRegistry, meetsDependency } from './render-rules'
import { FIELD_RENDERER_SLOTS, FIELD_RENDERERS } from './constants'
import { computed, onBeforeUpdate, provide, reactive, ref, toRef, toValue, useSlots, watch } from 'vue'
import { useSchemaHelpers } from './schema'
import { findExpressionSourceRecord, toSourcePath } from './expression-paths'
import * as utils from '../utils'
import { useKeyIdMap } from './key-id-map'
import { createFieldReveal } from './reveal'
import { createFieldErrors } from './errors'
import { scanRevealTree } from './reveal-tree'

import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import type { EmptyValue, FieldError, FormConfig, MatchMap, RenderRules } from '../types'
import type { FormSchema, UnionFieldSchema } from '../form-schema'
import type { FieldCover } from './reveal-tree'

export const [provideFormShared, useOptionalFormShared] = createInjectionState(
  function createFormShared<T extends Record<string, any> = Record<string, any>>(options: {
    schema: FormSchema | UnionFieldSchema
    propsData?: ComputedRef<T>
    propsConfig?: MaybeRefOrGetter<FormConfig<T> | undefined>
    propsRenderRules?: MaybeRefOrGetter<RenderRules | undefined>
    propsErrors?: MaybeRefOrGetter<FieldError[] | undefined>
    onChange?: (newData: T) => void
    onErrorsChange?: (errors: FieldError[]) => void
  }) {
    const {
      schema,
      propsData,
      onChange,
      propsRenderRules,
      propsConfig,
      propsErrors,
      onErrorsChange,
    } = options
    const {
      getDefault: getDefaultFromSchema,
      getEmptyOrDefault: getEmptyOrDefaultFromSchema,
      ...schemaHelpers
    } = useSchemaHelpers(schema, () => toValue(propsConfig))
    const keyIdMap = useKeyIdMap(schemaHelpers.getSchema)
    const fieldRendererRegistry: MatchMap = new Map()

    const innerData = reactive<T>({} as T)
    const config = toRef(() => toValue(propsConfig) ?? {})

    // Init form level field renderer slots
    const slots = useSlots()
    provide(FIELD_RENDERER_SLOTS, omit(slots, 'default', FIELD_RENDERERS))

    const {
      useCurrentRules: useCurrentRenderRules,
      createComputedRules: createComputedRenderRules,
      hasDependencies,
      isFieldHidden,
    } = createRenderRuleRegistry(schemaHelpers.getSchemaMap, () => innerData)

    const rootRenderRules = useCurrentRenderRules({
      fieldPath: utils.rootSymbol,
      rules: propsRenderRules,
    })

    function setValue(newData: T) {
      Object.keys(innerData).forEach((key) => {
        delete (innerData as any)[key]
      })
      keyIdMap.clear()
      Object.assign(innerData, keyIdMap.serialize(newData))
    }

    // True whenever the current formData came from schema defaults rather than real given data
    // (fresh create with no data at all) — false for edit-loads and clone-with-prefilled-data
    // creates alike, since both hand in actual data. Lets a field-level consumer tell "nobody
    // gave this a value" apart from "the host/backend gave it this exact value".
    const isSchemaDefaulted = ref(false)

    /**
     * Initialize the inner data based on the provided props data or schema defaults
     */
    function initInnerData(propsData: T | undefined) {
      let dataValue: T

      if (!propsData || !hasValue(toValue(propsData))) {
        isSchemaDefaulted.value = true
        dataValue = getDefaultFromSchema()
      } else {
        isSchemaDefaulted.value = false
        dataValue = cloneDeep(toValue(propsData))
      }

      if (isFunction(config.value.prepareFormData)) {
        setValue(config.value.prepareFormData(dataValue))
      } else {
        setValue(dataValue)
      }
    }

    /**
     * The record `expressions` mirrors, resolved once from the schema. Only
     * present for a schema that declares expressible fields.
     */
    const expressionSourceRecord = findExpressionSourceRecord(schema)

    /**
     * Render rules are declared against the source fields, so a twin under
     * `expressions` matches no rule and `isFieldHidden` answers `false` for it.
     * Left at that, hiding a field would reset its plain value but submit its
     * expression, and the Gateway would still apply it. Follow the source.
     */
    function isPrunedAsHidden(path: string): boolean {
      if (isFieldHidden(path)) return true

      const sourcePath = expressionSourceRecord && toSourcePath(path, expressionSourceRecord)
      return !!sourcePath && isFieldHidden(sourcePath)
    }

    function hasValue(data: T | undefined): boolean {
      if (isFunction(config.value.hasValue)) {
        return config.value.hasValue(data)
      }
      return !!data
    }

    /**
     * Get transformed form data
     */
    function getValue(): T {
      const nextValue = cloneDeep(toValue(innerData))

      // Reset hidden fields to their empty-or-default value by walking the tree
      // top-down, so a hidden subtree is dropped wholesale and no missing parent
      // is ever auto-created (replaces the KM-2182 `parentExists` workaround).
      //
      // NOTE: pruning MUST run here, on the still-serialized (kid-keyed) tree,
      // before `deserialize` renames map keys. `isFieldHidden` reads each
      // dependency's actual value from `innerData` (kid-keyed) with a concrete
      // path; pruning a name-keyed tree would feed it name-keyed paths that miss
      // inside maps, silently mis-evaluating visibility for map-nested fields.
      if (hasDependencies.value) {
        utils.pruneHiddenPaths(
          nextValue,
          isPrunedAsHidden,
          // The serializing wrapper: the tree is still kid-keyed here
          getEmptyOrDefault,
        )
      }

      return keyIdMap.deserialize(nextValue)
    }

    // Emit changes when the inner data changes
    watch(innerData, () => {
      onChange?.(getValue())
    }, { deep: true })

    let hasInitialized = false
    // Sync the inner data when the props data changes
    watch(() => propsData?.value, newData => {
      // Avoid unnecessary data serialization
      if (hasInitialized && isEqual(getValue(), toValue(newData))) {
        return
      }

      initInnerData(newData)
      hasInitialized = true
    }, { deep: true, immediate: true })

    function serializeIfNeeded(data: any, path?: string) {
      if (data != null && typeof data === 'object') {
        return keyIdMap.serialize(data, path)
      }
      return data
    }

    function getDefault(path?: string) {
      return serializeIfNeeded(getDefaultFromSchema(path), path)
    }

    function getEmptyOrDefault<T = unknown>(path?: string): T | EmptyValue {
      return serializeIfNeeded(getEmptyOrDefaultFromSchema<T>(path), path)
    }

    /**
     * The fields the form's content renders, mounted or not, see
     * `scanRevealTree`. Empty when the form renders the fields of its schema
     * itself.
     */
    // The slots are not reactive: a parent that renders again passes new ones
    // (e.g. a field name it picks before the slot), and the form updates
    const slotsVersion = ref(0)
    onBeforeUpdate(() => {
      slotsVersion.value++
    })
    // While the content's slots run to scan them: what they read of the tree
    // then is not part of the tree
    let scanning = false
    const revealTree = computed<FieldCover[]>(() => {
      // eslint-disable-next-line @typescript-eslint/no-unused-expressions
      slotsVersion.value
      if (!slots.default) {
        return []
      }
      scanning = true
      try {
        return scanRevealTree(slots.default({}))
      } finally {
        scanning = false
      }
    })

    /**
     * Whether the render rules of a field of the tree hide the field at
     * `fieldPath`. A field (e.g. an `ObjectField` with `renderRules`) registers
     * its rules only as it mounts: until then, e.g. in a closed tab, they are
     * read from the tree, so its hidden children don't count or open it.
     */
    function isHiddenByTreeRules(fieldPath: string, visiting: Set<string> = new Set()): boolean {
      if (scanning || visiting.has(fieldPath)) {
        return false
      }
      const parts = utils.toArray(fieldPath)
      if (!parts.length) {
        return false
      }
      const fieldName = parts[parts.length - 1]
      const parentPath = utils.resolve(...parts.slice(0, -1))
      return revealTree.value.some((field) => {
        const dependency = field.path === parentPath ? field.renderRules?.dependencies?.[fieldName] : undefined
        if (!dependency) {
          return false
        }
        const [depName, expected] = dependency
        const depPath = utils.resolve(parentPath, depName)
        // A hidden dependency keeps its stale value; it must not satisfy the rule
        // (`visiting` guards against cycles, which tree rules are not validated for)
        if (isFieldHidden(depPath) || isHiddenByTreeRules(depPath, new Set(visiting).add(fieldPath))) {
          return true
        }
        return !meetsDependency(get(innerData, utils.toArray(depPath)), expected)
      })
    }

    /**
     * Whether rules hide a field, for matching its errors and revealing it. The
     * rules of fields that have not mounted count too, see `isHiddenByTreeRules`;
     * they don't change the value the form submits.
     */
    function isHiddenForReveal(fieldPath: string): boolean {
      return isPrunedAsHidden(fieldPath) || isHiddenByTreeRules(fieldPath)
    }

    function isHiddenForErrors(fieldPath: string): boolean {
      return isFieldHidden(fieldPath) || isHiddenByTreeRules(fieldPath)
    }

    const {
      revealTarget, registerFieldElement, rememberField, findAnchor, onFieldMounted, fieldMounted,
      onFieldUnmounting, fieldUnmounting,
      containerTarget, containerOpened, isFieldRendered, findCoveringField, findCoveringElement, reveal,
    } = createFieldReveal({
      formData: innerData,
      getSchema: (path) => schemaHelpers.getSchema(path),
      getKey: keyIdMap.getKey,
      getTreeFields: () => revealTree.value,
      isFieldHidden: isHiddenForReveal,
    })

    const { getFieldErrors, unmatchedErrors, onArrayItemRemoved, onArrayItemInserted, onMapKeyRenamed, onMapKeyRemoved } = createFieldErrors({
      errors: propsErrors,
      onChange: onErrorsChange,
      formData: innerData,
      getData: () => keyIdMap.deserialize(innerData),
      getSchema: (path) => schemaHelpers.getSchema(path),
      getKey: keyIdMap.getKey,
      isFieldHidden: isHiddenForErrors,
      isFieldRendered,
    })

    return {
      /**
       * The reactive form data object
       */
      formData: innerData,
      isSchemaDefaulted,
      schema,
      config,
      fieldRendererRegistry,
      setValue,
      useCurrentRenderRules,
      rootRenderRules,
      createComputedRenderRules,
      ...schemaHelpers,
      getValue,
      isFieldHidden,
      keyIdMap,
      getDefault,
      getEmptyOrDefault,
      revealTarget,
      registerFieldElement,
      rememberField,
      findAnchor,
      onFieldMounted,
      fieldMounted,
      onFieldUnmounting,
      fieldUnmounting,
      containerTarget,
      containerOpened,
      findCoveringField,
      findCoveringElement,
      revealTree,
      /**
       * Reveals the field at a data path, see `createFieldReveal`
       */
      reveal,
      getFieldErrors,
      unmatchedErrors,
      onArrayItemRemoved,
      onArrayItemInserted,
      onMapKeyRenamed,
      onMapKeyRemoved,
    }
  },
)

export function useFormShared<T extends Record<string, any> = Record<string, any>>() {
  const store = useOptionalFormShared()
  if (!store) {
    throw new Error('useFormShared() called without provider.')
  }
  // `createInjectionState` does not support generics, so we need to cast here
  return store as ReturnType<typeof useOptionalFormShared> & {
    formData: T
    config: ComputedRef<FormConfig<T>>
    onChange?: (newData: T) => void
    getValue: () => T
  }
}
