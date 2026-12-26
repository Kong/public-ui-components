<template>
  <div data-testid="ff-identity-realms-field">
    <KLabel
      class="ff-array-field-label"
      v-bind="fieldAttrs"
      :data-testid="`ff-label-${path}`"
      :tooltip-attributes="fieldAttrs.labelAttributes.tooltipAttributes"
    >
      {{ fieldAttrs.label }}
      <template
        v-if="$slots.tooltip || fieldAttrs.labelAttributes?.info"
        #tooltip
      >
        <slot name="tooltip">
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div v-html="fieldAttrs.labelAttributes.info" />
        </slot>
      </template>
    </KLabel>
    <Base
      v-model="value"
      :error="!!fieldErrorMessage"
      :help="fieldErrorMessage || undefined"
      :realms="fetchedRealms"
    />
  </div>
</template>

<script lang="ts" setup>
import { inject, toRef } from 'vue'
import { useField, useFieldAttrs } from '@kong-ui-public/freeform'
import type { ResetLabelPathRule } from '@kong-ui-public/freeform'
import Base from '../../../fields/key-auth-identity-realms/Base.vue'
import { FETCHED_REALMS_KEY } from '../../../fields/key-auth-identity-realms/const'

import type { MultiselectItem } from '@kong/kongponents'
import type { Ref } from 'vue'
import type { IdentityRealmItem } from '../../../fields/key-auth-identity-realms/types'
import type { LabelAttributes } from '@kong/kongponents'

const props = defineProps<{
  name: string
  label?: string
  labelAttributes?: LabelAttributes
  required?: boolean
  placeholder?: string
  resetLabelPath?: ResetLabelPathRule
}>()

const { error, value, path, fieldErrorMessage } = useField<IdentityRealmItem[]>(toRef(props, 'name'))

if (error) {
  throw error
}

// path stripped of the leading '$.'
const fieldAttrs = useFieldAttrs(path, props)

// Receive pre-fetched realms from ConfigFormContent
const fetchedRealms = inject<Ref<MultiselectItem[]> | undefined>(FETCHED_REALMS_KEY, undefined)
</script>
