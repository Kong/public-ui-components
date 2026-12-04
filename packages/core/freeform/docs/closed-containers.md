# Reveal Containers

A container hides its fields until it opens: a tab shows one panel at a time, a collapsed section hides its content. When a reveal heads for a field inside one, the container opens itself. Records and arrays do the same along the field path (see [Field Navigation](field-navigation.md)). Try it in the sandbox's **Reveal containers** and **Split fields** pages.

Use the ready-made containers where they fit:

| Component | Wraps | Detail |
|---|---|---|
| `RevealTabs` | `KTabs` | Same props and slots as `KTabs`: a tab's panel is the slot named after its hash without the `#`, `<name>-anchor` is its label. `v-model` is the active hash, and optional |
| `RevealCollapse` | `KCollapse` | Same props and slots as `KCollapse`. `v-model` is whether it is collapsed, `true` by default |

```vue
<RevealTabs v-model="activeTab" :tabs="TABS">
  <template #general>
    <Field name="config.host" />
  </template>
  <template #advanced>
    <RevealCollapse trigger-label="More">
      <ObjectField name="config.tls" />
    </RevealCollapse>
  </template>
</RevealTabs>
```

## Your own container

Call `useRevealContainer` in the container's `setup`. It must render inside a free-form `Form`.

```ts
import { useRevealContainer } from '@kong-ui-public/freeform'

const root = useTemplateRef<HTMLElement>('root')
const active = defineModel<string>({ required: true })
const slots = useSlots()

useRevealContainer({
  el: root,
  slots: () => ({ first: slots.first, second: slots.second }),
  active: () => active.value,
  open: (slotName) => {
    if (slotName) active.value = slotName
  },
})
```

| Option | Detail |
|---|---|
| `el` | The container's root element. A target rendered by what the container has mounted, shown or not, opens it: e.g. content hidden with `v-show` |
| `slots` | The slots whose content shows only while the container opens them, by name, e.g. the panels of tabs. A target rendered in one of them opens it, mounted or not |
| `active` | Which of `slots` shows now. With `el`, the container learns which slot shows each field in it, see Memory below |
| `open(slotName?)` | Opens the container; for a target in one of `slots`, that slot. Change view state only |

A container that keeps its content mounted needs only `el` and `open`. A container that unmounts it (e.g. `KTabs` mounts only the active panel) needs `slots` too, and `active` for the fields slots can't see.

| Rule | Detail |
|---|---|
| How a container finds the field | From what it has mounted: the element of the field that renders the target is inside `el`. From what it has not: it renders its `slots` to vnodes without mounting them (see `scanRevealTree`), and finds the field components written in them, at any depth, relative to the field the container sits in. From what it has shown: the slot that showed the field once |
| Fields a slot can't see | A component's own template is not rendered: the fields a component in a slot renders there are found once the slot has shown them. Until then a reveal can't find them there and their errors match no field. The slot that shows first has mounted them before any reveal. For another slot, the container warns in the console as they mount: pass such fields through the slot instead |
| Slot props | A slot is rendered with no props: one that needs them may throw, and then holds no field the container knows of |
| The closest field wins | A container opens only when what it found covers the target as closely as any field the form knows of, so a section next to the field doesn't open for it |
| Nested containers | A container checks as it mounts too, so a reveal opens the containers on the way one after the other, outermost first, and the records and arrays inside them |
| Render rules | A field that render rules hide (it or an ancestor) isn't there for the current data: no container opens for it. A field component's own `renderRules` (e.g. an `ObjectField` in a closed tab) count before it mounts too |
| Errors | The fields the form's content renders count as rendered, mounted or not, so their errors match. A field a component renders in its own template counts once it has mounted, and stays counted after it unmounts (see Memory) |

## Memory

A field that unmounts (e.g. behind a plain `v-if`, or in a tab that closes) is remembered, so its errors keep matching and a reveal can land where it was. A container with `el` and `active` (e.g. `RevealTabs`) opens the slot it saw the field in. A container with `el` alone (e.g. `RevealCollapse`) finds a field by its element, so it doesn't open for one that has unmounted. If opening the container mounts the field again, the reveal lands on it, with `exact: true`; else on the closest of its old ancestors still on the page, with `exact: false`. The memory lasts until the field mounts again or the form unmounts. A field that has never shown stays unmatched.
