import { markFieldComponent } from './composables/reveal-tree'
import ArrayField from './components/fields/ArrayField.vue'
import BooleanField from './components/fields/BooleanField.vue'
import CelField from './components/fields/CelField.vue'
import EnumField from './components/fields/EnumField.vue'
import Field from './components/fields/Field.vue'
import ForeignField from './components/fields/ForeignField.vue'
import JsonField from './components/fields/JsonField.vue'
import MapField from './components/fields/MapField.vue'
import NumberField from './components/fields/NumberField.vue'
import ObjectField from './components/fields/ObjectField.vue'
import StringArrayField from './components/fields/StringArrayField.vue'
import StringField from './components/fields/StringField.vue'
import SwitchField from './components/fields/SwitchField.vue'

import type { FieldCover } from './composables/reveal-tree'
import type { RenderRules } from './types'

// Lets the form find the built-in field components among the vnodes of its
// content, see `scanRevealTree`

/**
 * A field component renders the field its `name` names, except what it `omit`s,
 * and applies its `renderRules` to its children
 */
function toField(props: { name?: string, omit?: string[], renderRules?: RenderRules, 'render-rules'?: RenderRules }): FieldCover | undefined {
  if (!props.name) {
    return undefined
  }
  const renderRules = props.renderRules ?? props['render-rules']
  return { path: props.name, exclude: props.omit, ...(renderRules ? { renderRules } : {}) }
}

for (const component of [
  ArrayField, BooleanField, CelField, EnumField, Field, ForeignField, JsonField,
  MapField, NumberField, ObjectField, StringArrayField, StringField, SwitchField,
]) {
  markFieldComponent(component, toField)
}
