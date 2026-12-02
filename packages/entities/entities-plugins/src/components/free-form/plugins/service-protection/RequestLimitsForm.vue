<template>
  <KCard class="sp-form-request-limits">
    <template #title>
      <KLabel
        class="sp-form-request-limits-title"
        for="sp-form-request-limits-legend"
        required
      >
        {{ t('sp.request_limits.title') }}
      </KLabel>

      <div class="sp-form-request-limits-subtitle">
        {{ t('sp.request_limits.subtitle') }}
      </div>
    </template>

    <div class="sp-form-request-limits-content">
      <div class="sp-form-window-type">
        <RadioField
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
        <div class="sp-form-request-limits-items">
          <div
            v-for="(requestLimit, index) in requestLimits"
            :key="getKey(requestLimit, index)"
          >
            <KLabel :for="`sp-form-request-limits-item-${index}-legend`">
              {{ t('sp.request_limits.label_index', { index: index + 1 }) }}
            </KLabel>

            <div class="sp-form-request-limits-row">
              <legend
                :id="`sp-form-request-limits-item-${index}-legend`"
                class="sp-form-request-limits-inputs"
              >
                <NumberField
                  :name="`$.config.limit.${index}`"
                  :placeholder="t('sp.request_limits.request_number')"
                />
                <div>{{ t('sp.request_limits.interval_determiner') }}</div>
                <!-- A reveal of `config.window_size` as a whole lands on the first window size -->
                <FieldControl
                  v-if="index === 0"
                  name="$.config.window_size"
                >
                  <NumberField
                    :name="`$.config.window_size.${index}`"
                    :placeholder="t('sp.request_limits.time_interval')"
                  />
                </FieldControl>
                <NumberField
                  v-else
                  :name="`$.config.window_size.${index}`"
                  :placeholder="t('sp.request_limits.time_interval')"
                />
                <div>{{ t('sp.request_limits.seconds') }}</div>
              </legend>

              <div class="sp-form-request-limits-actions">
                <KButton
                  appearance="tertiary"
                  :data-testid="`sp-form-remove-limit-${index}`"
                  :disabled="requestLimits.length <= 1"
                  @click="() => removeRequestLimit(index)"
                >
                  <RemoveIcon />
                </KButton>

                <KButton
                  appearance="tertiary"
                  :data-testid="`sp-form-add-limit-${index}`"
                  @click="() => addRequestLimit(index)"
                >
                  <AddIcon />
                </KButton>
              </div>
            </div>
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
        class="sp-form-request-limits-examples"
      >
        <div>{{ t('sp.start_with_a_use_case') }}</div>
        <div class="sp-form-request-limits-examples-badges">
          <KTooltip
            v-for="(useCase, i) in filteredUseCases"
            :key="`use-case-${i}`"
            max-width="300"
          >
            <KBadge
              :appearance="selectedUseCase === `${windowType}-${i}` ? 'info' : 'decorative'"
              class="sp-form-request-limits-examples-badge"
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
    </div>
  </KCard>
</template>

<script lang="ts" setup>
import { AddIcon, RemoveIcon } from '@kong/icons'
import { get } from 'lodash-es'
import { createI18n } from '@kong-ui-public/i18n'
import english from '../../../../locales/en.json'
import { computed, nextTick, ref } from 'vue'
import { useFormShared, useItemKeys, FieldErrors, NumberField } from '@kong-ui-public/freeform'
import type { EmptyValue } from '@kong-ui-public/freeform'
import FieldControl from '../../components/FieldControl.vue'
import RadioField from '../../components/RadioField.vue'

const { t } = createI18n<typeof english>('en-us', english)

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
}

interface UseCase {
  label: string
  description: string
  config: {
    limit: number
    window_size: number
  }
}

const { formData, getSelectItems, getSchema, getEmptyOrDefault, getFieldErrors, onArrayItemInserted, onArrayItemRemoved } = useFormShared<FormData>()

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

const addRequestLimit = (index: number) => {
  selectedUseCase.value = undefined
  if (!formData.config) return
  const emptyLimit = getEmptyOrDefault<number>('config.limit.0')
  const emptyWindowSize = getEmptyOrDefault<number>('config.window_size.0')
  if (!formData.config.limit?.length) {
    formData.config.limit = [emptyLimit]
  }
  if (!formData.config.window_size?.length) {
    formData.config.window_size = [emptyWindowSize]
  }
  // The new row goes after the one clicked, so the errors of the rows after it
  // move along with them.
  onArrayItemInserted('config.limit', index + 1)
  onArrayItemInserted('config.window_size', index + 1)
  formData.config.limit.splice(index + 1, 0, emptyLimit)
  formData.config.window_size.splice(index + 1, 0, emptyWindowSize)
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
}

const windowTypePath = 'config.window_type'
const defaultValue = getSchema(windowTypePath)?.default
const windowType = computed<WindowType>(() => get(formData, windowTypePath)!)

const availableWindowTypes = computed(() => {
  return getSelectItems(windowTypePath)
    .sort((a, b) => {
      return a.value === defaultValue ? -1 : b.value === defaultValue ? 1 : 0
    })
})

const selectedUseCase = ref<string | undefined>()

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
        // disable_penalty: false, // not used yet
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
  if (useCaseKey === selectedUseCase.value) {
    nextTick(() => {
      selectedUseCase.value = undefined
    })
    formData.config!.limit = []
    formData.config!.window_size = []
    return
  }
  nextTick(() => {
    selectedUseCase.value = useCaseKey
  })
  formData.config!.limit = [useCase.config.limit]
  formData.config!.window_size = [useCase.config.window_size]
}
</script>

<style lang="scss" scoped>
.sp-form-request-limits {
  .sp-form-request-limits-content {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-50, $kui-space-50);
  }

  .sp-form-window-type {
    &-radios {
      display: flex;
      flex-direction: row;
      gap: var(--kui-space-70, $kui-space-70);

      :deep(.radio-label) {
        font-size: var(--kui-font-size-30, $kui-font-size-30);
        font-weight: var(--kui-font-weight-regular, $kui-font-weight-regular);
      }
    }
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
  &-inputs,
  &-actions {
    align-items: center;
    display: flex;
    flex-direction: row;
    gap: var(--kui-space-50, $kui-space-50);
    justify-content: space-between;
  }

  // A field error under an input makes it taller than the texts and the buttons
  // beside it, so they align with the input itself, not with the whole field:
  // the texts on its text's baseline, the buttons at its top, nudged to its middle
  &-row {
    align-items: flex-start;
  }

  &-inputs {
    align-items: baseline;
    flex-grow: 1;
  }

  &-actions {
    flex-shrink: 0;
    // Half the height the 40px input has over the 32px buttons
    margin-top: var(--kui-space-20, $kui-space-20);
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

      :deep(.sp-form-request-limits-examples-badge) {
        cursor: pointer;
      }
    }
  }
}
</style>
