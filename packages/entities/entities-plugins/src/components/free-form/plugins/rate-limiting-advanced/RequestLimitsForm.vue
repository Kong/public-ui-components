<template>
  <KCard class="rla-form-request-limits">
    <template #title>
      <KLabel
        class="rla-form-request-limits-title"
        for="rla-form-request-limits-legend"
        required
      >
        {{ t('sp.request_limits.title') }}
      </KLabel>

      <div class="rla-form-request-limits-subtitle">
        {{ t('sp.request_limits.subtitle') }}
      </div>
    </template>

    <div class="rla-form-request-limits-content">
      <div class="rla-form-window-type">
        <RadioField
          card
          :items="availableWindowTypes"
          :label="t('sp.window_type.label')"
          name="window_type"
          @update:model-value="selectedUseCase = undefined"
        />
      </div>

      <!--
        `config.limit` and `config.window_size` as a whole: their own errors
        (e.g. no limit at all, while an empty row still shows) go below the
        rows, and the rows show the item errors. A reveal of `config.limit`
        lands on the rows, so it focuses the first limit.
      -->
      <FieldControl
        v-slot="{ ownErrors: limitErrors }"
        name="$.config.limit"
      >
        <div class="rla-form-request-limits-items">
          <div
            v-for="(requestLimit, index) in requestLimits"
            :key="`${getKey(requestLimit, index)}-${presetGeneration}`"
          >
            <KLabel :for="`rla-form-request-limits-item-${index}-legend`">
              {{ t('sp.request_limits.label_index', { index: index + 1 }) }}
            </KLabel>

            <div class="rla-form-request-limits-row">
              <legend
                :id="`rla-form-request-limits-item-${index}-legend`"
                class="rla-form-request-limits-inputs"
              >
                <NumberField
                  :expression-editor="false"
                  :name="`$.config.limit.${index}`"
                  :placeholder="t('sp.request_limits.custom')"
                />
                <div>{{ t('sp.request_limits.interval_determiner') }}</div>
                <!-- A reveal of `config.window_size` as a whole lands on the first window size -->
                <FieldControl
                  v-if="index === 0"
                  name="$.config.window_size"
                >
                  <NumberField
                    :name="`$.config.window_size.${index}`"
                    :placeholder="t('sp.request_limits.custom')"
                  />
                </FieldControl>
                <NumberField
                  v-else
                  :name="`$.config.window_size.${index}`"
                  :placeholder="t('sp.request_limits.custom')"
                />
                <div>{{ t('sp.request_limits.seconds') }}</div>
              </legend>

              <!-- One limit is the minimum, so a lone row has nothing to remove. -->
              <KButton
                v-if="requestLimits.length > 1"
                appearance="tertiary"
                :aria-label="t('sp.request_limits.remove_limit', { index: index + 1 })"
                class="rla-form-request-limits-remove"
                :data-testid="`rla-form-remove-limit-${index}`"
                icon
                @click="() => removeRequestLimit(index)"
              >
                <CloseIcon />
              </KButton>
            </div>

            <!--
              `config.limit` is expressible element-wise, so the expression belongs
              to the row rather than to the array. Placed here directly, with both
              `NumberField`s' own editor turned off (`expression-editor="false"`):
              this row pairs `limit` with `window_size`, so `NumberField`'s built-in
              placement — inside its own column — would land inside the row instead
              of spanning beneath it.
            -->
            <ExpressionEditor
              class="rla-form-request-limits-expression"
              :name="`$.config.limit.${index}`"
              :placeholder="t('sp.request_limits.expression_placeholder')"
            />
          </div>
        </div>

        <FieldErrors
          :errors="limitErrors"
          path="config.limit"
        />
        <FieldErrors
          :errors="windowSizeErrors"
          path="config.window_size"
        />
      </FieldControl>

      <div
        v-if="filteredUseCases.length > 0"
        class="rla-form-request-limits-examples"
      >
        <div>{{ t('sp.start_with_a_use_case') }}</div>
        <div class="rla-form-request-limits-examples-badges">
          <KTooltip
            v-for="(useCase, i) in filteredUseCases"
            :key="`use-case-${i}`"
            max-width="300"
          >
            <KBadge
              :appearance="selectedUseCase === `${windowType}-${i}` ? 'info' : 'decorative'"
              class="rla-form-request-limits-examples-badge"
              @click="() => toggleUseCase(useCase, `${windowType}-${i}`)"
            >
              {{ useCase.label }}
            </KBadge>

            <template #content>
              <div>{{ useCase.description }}</div>
              <br>
              <div>{{ t('sp.request_limits.label') }}: {{ useCase.config.limit }}</div>
              <div>{{ t('sp.request_limits.time_interval') }}: {{ useCase.config.window_size }}</div>
            </template>
          </KTooltip>
        </div>
      </div>

      <div class="rla-form-request-limits-add">
        <KButton
          appearance="tertiary"
          data-testid="rla-form-add-limit"
          @click="addRequestLimit"
        >
          <AddIcon />
          {{ t('sp.request_limits.add_limit') }}
        </KButton>
      </div>
    </div>
  </KCard>
</template>

<script lang="ts" setup>
import { AddIcon, CloseIcon } from '@kong/icons'
import { get } from 'lodash-es'
import { computed, nextTick, ref, watch } from 'vue'
import useI18n from '../../../../composables/useI18n'
import { EXPRESSION_ARRAY_EMPTY, useFormShared, useItemKeys, ExpressionEditor, FieldErrors, NumberField } from '@kong-ui-public/freeform'
import type { EmptyValue } from '@kong-ui-public/freeform'
import FieldControl from '../../components/FieldControl.vue'
import RadioField from '../../components/RadioField.vue'

const { i18n: { t } } = useI18n()

interface RequestLimit {
  limit?: number | EmptyValue
  windowSize?: number | EmptyValue
}

type WindowType = 'fixed' | 'sliding'

interface FormData {
  config?: {
    window_type: WindowType
    limit?: Array<number | EmptyValue>
    window_size?: Array<number | EmptyValue>
  }
  expressions?: {
    // The array itself can be unset, and each slot can be empty for a row that
    // has no expression while a later row does.
    limit?: Array<string | EmptyValue> | EmptyValue
  } | EmptyValue
}

interface UseCase {
  label: string
  description: string
  config: {
    limit: number
    window_size: number
  }
}

const { formData, getSchema, getEmptyOrDefault, getEmptyValue, getFieldErrors, onArrayItemRemoved } = useFormShared<FormData>()

const requestLimits = computed<RequestLimit[]>(() => {
  const modelValue = formData.config?.limit?.map((limit, index) => {
    return {
      limit,
      windowSize: formData.config?.window_size?.[index],
    }
  })

  if (!Array.isArray(modelValue) || modelValue.length === 0) {
    return [{ limit: null, windowSize: null }]
  }

  return modelValue
})

const { getKey } = useItemKeys('request-limits', requestLimits)

// Shown below the rows. The `FieldControl` for the array wraps only the first
// row's window size, so a reveal of it focuses that, not the first limit.
const windowSizeErrors = computed(() => getFieldErrors('config.window_size', false))

/**
 * The Gateway pairs `expressions.limit` with `config.limit` by position, so any
 * insert or removal in one has to happen in the other.
 *
 * Only runs when the twin array already exists: without it no row has an
 * expression, nothing can drift, and creating it here would submit a run of
 * empty slots.
 */
const alignExpressionLimits = (mutate: (limits: Array<string | EmptyValue>) => void) => {
  const limits = formData.expressions?.limit
  if (Array.isArray(limits)) {
    mutate(limits)
  }
}

/**
 * Unsets the twin array once no row holds an expression.
 *
 * `null`, not a dropped key: Kong Manager updates with PATCH, and PATCH keeps
 * every field the payload omits, so omitting the array leaves the stored one in
 * place — the user's clear silently does not happen, and if the same edit also
 * removed a row the stored twins outnumber `config.limit` and the Gateway
 * rejects the merged entity (`expressions.limit[i] is set but config.limit is
 * not`). An explicit `null` replaces it.
 *
 * Written into the form's own data, and deliberately NOT by rewriting the value
 * the form emits. The form compares the payload it last emitted against an
 * incoming `model` to decide whether that model is a real change, so a payload
 * that disagrees with the form's state breaks that comparison and the form
 * re-initializes from the record — reverting the expression just cleared.
 */
watch(() => formData.expressions?.limit, (limits) => {
  if (!Array.isArray(limits)) return
  // Clearing a row leaves its slot behind, so an array whose every slot is
  // empty means no row has an expression any more. Every "no expression" value
  // is falsy: `''` in a slot, null when unset.
  if (limits.some(Boolean)) return

  formData.expressions!.limit = getEmptyValue()
}, { deep: true })

const addRequestLimit = () => {
  selectedUseCase.value = undefined
  if (!formData.config) return
  const emptyLimit = getEmptyOrDefault<number>('config.limit.0')
  const emptyWindowSize = getEmptyOrDefault<number>('config.window_size.0')
  // The list always shows at least one row, even while the arrays are still
  // empty — materialize that row before appending, so the visible count grows.
  // Guarded independently: code mode can save a model where one of the pair is
  // set and the other is not, and asserting the second off the first's length
  // would throw there and leave the button doing nothing.
  if (!formData.config.limit?.length) {
    formData.config.limit = [emptyLimit]
  }
  if (!formData.config.window_size?.length) {
    formData.config.window_size = [emptyWindowSize]
  }
  formData.config.limit.push(emptyLimit)
  formData.config.window_size.push(emptyWindowSize)
  // `''`, not the null sentinel: the slot has to hold its position so the
  // Gateway can pair it with the new limit, which is also what it pads a short
  // twin array with itself.
  alignExpressionLimits((limits) => limits.push(EXPRESSION_ARRAY_EMPTY))
}

const removeRequestLimit = (index: number) => {
  if (!formData.config) return
  // As `ArrayField` does: drop the removed row's errors, and move those of the
  // rows after it, so no error lands on another row.
  onArrayItemRemoved('config.limit', index)
  onArrayItemRemoved('config.window_size', index)
  // The rows are the limits, so `limit` is there. Code mode can save a model with
  // no `window_size`, as `addRequestLimit` guards too
  formData.config.limit!.splice(index, 1)
  formData.config.window_size?.splice(index, 1)
  alignExpressionLimits((limits) => {
    onArrayItemRemoved('expressions.limit', index)
    limits.splice(index, 1)
  })
}

const windowTypePath = 'config.window_type'
const defaultValue = getSchema(windowTypePath)?.default
const windowType = computed<WindowType>(() => get(formData, windowTypePath)!)

const WINDOW_TYPE_LABELS = {
  fixed: 'sp.window_type.options.fixed',
  sliding: 'sp.window_type.options.sliding',
} as const

const WINDOW_TYPE_DESCRIPTIONS = {
  fixed: 'sp.window_type.descriptions.fixed',
  sliding: 'sp.window_type.descriptions.sliding',
} as const

/**
 * Built from the schema's `one_of` so a Gateway that offers a different set is
 * honoured, but labelled and described from i18n — `one_of` carries only the raw
 * values. The default is listed first.
 */
const availableWindowTypes = computed(() => {
  const values = (getSchema(windowTypePath)?.one_of ?? []) as WindowType[]

  return values
    .filter((value) => value in WINDOW_TYPE_LABELS)
    .sort((a, b) => {
      return a === defaultValue ? -1 : b === defaultValue ? 1 : 0
    })
    .map((value) => ({
      value,
      label: t(WINDOW_TYPE_LABELS[value]),
      description: t(WINDOW_TYPE_DESCRIPTIONS[value]),
    }))
})

const selectedUseCase = ref<string | undefined>()

/**
 * Bumped whenever a use case replaces the limits, to remount the rows.
 *
 * A preset rewrites `config.limit` and clears `expressions.limit` from
 * outside the rows, but rows are keyed per index, so a surviving one keeps its
 * component instance — including an `ExpressionEditor` still expanded for the
 * expression that was just wiped, left showing an empty textarea. Remounting
 * collapses it. Done here, where the external clear happens, rather than by
 * watching the value inside the editor, which would also collapse it while the
 * user is clearing and retyping.
 */
const presetGeneration = ref(0)

const USE_CASES: Record<string, UseCase[]> = {
  fixed: [
    {
      label: t('sp.use_cases.fixed.hourly_500.label'),
      description: t('sp.use_cases.fixed.hourly_500.description'),
      config: {
        limit: 500,
        window_size: 3600,
      },
    },
    {
      label: t('sp.use_cases.fixed.half_hourly_200.label'),
      description: t('sp.use_cases.fixed.half_hourly_200.description'),
      config: {
        limit: 200,
        window_size: 1800,
      },
    },
    {
      label: t('sp.use_cases.fixed.daily_500.label'),
      description: t('sp.use_cases.fixed.daily_500.description'),
      config: {
        limit: 500,
        window_size: 86400,
      },
    },
  ],
  sliding: [
    {
      label: t('sp.use_cases.sliding.hourly_100.label'),
      description: t('sp.use_cases.sliding.hourly_100.description'),
      config: {
        limit: 100,
        window_size: 3600,
      },
    },
    {
      label: t('sp.use_cases.sliding.half_hourly_300.label'),
      description: t('sp.use_cases.sliding.half_hourly_300.description'),
      config: {
        limit: 300,
        window_size: 1800,
      },
    },
    {
      label: t('sp.use_cases.sliding.hourly_500.label'),
      description: t('sp.use_cases.sliding.hourly_500.description'),
      config: {
        limit: 500,
        window_size: 3600,
      },
    },
  ],
}

const filteredUseCases = computed<UseCase[]>(() => {
  if (Object.prototype.hasOwnProperty.call(USE_CASES, windowType.value)) {
    return USE_CASES[windowType.value]
  }

  return []
})

const toggleUseCase = (useCase: UseCase, useCaseKey: string) => {
  // A preset replaces every limit, so the expressions attached to the rows it
  // replaces go with them. The watcher above unsets the record if this leaves
  // nothing behind.
  const clearExpressionLimits = () => {
    if (formData.expressions) {
      formData.expressions.limit = null
    }
  }

  presetGeneration.value++

  if (useCaseKey === selectedUseCase.value) {
    nextTick(() => {
      selectedUseCase.value = undefined
    })
    formData.config!.limit = []
    formData.config!.window_size = []
    clearExpressionLimits()
    return
  }
  nextTick(() => {
    selectedUseCase.value = useCaseKey
  })
  formData.config!.limit = [useCase.config.limit]
  formData.config!.window_size = [useCase.config.window_size]
  clearExpressionLimits()
}
</script>

<style lang="scss" scoped>
.rla-form-request-limits {
  .rla-form-request-limits-content {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-50, $kui-space-50);
  }

  &-title {
    font-size: var(--kui-font-size-40, $kui-font-size-40);
    font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  }

  &-subtitle {
    color: var(--kui-color-text-neutral, $kui-color-text-neutral);
    font-size: var(--kui-font-size-30, $kui-font-size-30);
    font-weight: var(--kui-font-weight-regular, $kui-font-weight-regular);
  }

  &-items {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-50, $kui-space-50);
  }

  &-row,
  &-inputs {
    align-items: center;
    display: flex;
    flex-direction: row;
    gap: var(--kui-space-50, $kui-space-50);
    justify-content: space-between;
  }

  // A field error under an input makes it taller than the texts and the button
  // beside it, so they align with the input itself, not with the whole field:
  // the texts on its text's baseline, the button at its top, nudged to its middle
  &-row {
    align-items: flex-start;
  }

  &-inputs {
    align-items: baseline;
    flex-grow: 1;
  }

  &-remove {
    flex-shrink: 0;
    // Half the height the 40px input has over the 32px icon button
    margin-top: var(--kui-space-20, $kui-space-20);
  }

  // `ExpressionEditor` is spacing-neutral, so the row owns the gap to it.
  &-expression {
    margin-top: var(--kui-space-40, $kui-space-40);
  }

  :deep(.form-group) {
    margin-bottom: 0 !important;
  }

  &-examples {
    align-items: center;
    display: flex;
    flex-direction: row;
    gap: var(--kui-space-40, $kui-space-40);

    &-badges {
      display: flex;
      flex-direction: row;
      gap: var(--kui-space-40, $kui-space-40);

      :deep(.rla-form-request-limits-examples-badge) {
        cursor: pointer;
      }
    }
  }

  // Separated from the limits above, since it appends to the whole list rather
  // than acting on any one row.
  &-add {
    border-top: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
    padding-top: var(--kui-space-50, $kui-space-50);

    :deep(.k-button) {
      padding-left: 0;
      padding-right: 0;
    }
  }
}
</style>
