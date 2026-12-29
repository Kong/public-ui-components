# Map Input

`MapInput` edits an ordered array of string key/value pairs without a form or schema.
Give each initial entry a unique, stable `id`. New entries get an ID automatically.
Duplicate keys and incomplete entries stay in the model so the host can validate them before saving.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { MapInput, type MapEntry } from '@kong-ui-public/freeform'
import '@kong/kongponents/dist/style.css'
import '@kong-ui-public/freeform/style.css'

const labels = ref<MapEntry[]>([{ id: 1, key: 'region', value: 'east' }])
</script>

<template>
  <MapInput v-model="labels" separator=":" />
</template>
```

Omit `separator` or pass an empty string for two adjacent inputs. Set `disabled` to lock the built-in controls.

Press Enter in a key to move to the first focusable control in the same row's value.
Press Enter in a value to focus the next key or append a row at the end.

To replace the value input, use `#value="{ entry, index, updateValue, onEnter }"`.
Bind the control to `entry.value` and call `updateValue(text)` on edit. For single-line controls,
bind `@keydown.enter="onEnter"` to keep the same keyboard navigation.
