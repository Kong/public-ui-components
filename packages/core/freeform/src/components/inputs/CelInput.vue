<template>
  <div
    class="cel-input"
    :class="{ 'input-error': error }"
  >
    <KLabel
      v-if="label || $slots.label"
      :for="inputId"
      v-bind="labelAttributes"
      :required="required"
    >
      <slot
        :label="label"
        name="label"
      >
        {{ label }}
      </slot>
      <template
        v-if="$slots['label-tooltip']"
        #tooltip
      >
        <slot name="label-tooltip" />
      </template>
    </KLabel>

    <MonacoEditor
      appearance="standalone"
      class="cel-input-editor"
      language="plaintext"
      :model-value="modelValue ?? ''"
      :options="editorOptions"
      :show-empty-state="false"
      :show-loading-state="false"
      :style="{ height: `${editorHeight}px` }"
      :theme="activeColorMode"
      @ready="ready"
      @update:model-value="update"
    />

    <p
      v-if="hintText"
      class="cel-input-hint"
      role="status"
    >
      {{ hintText }}
    </p>
    <!--
      An error message takes the help's place. An error with none (e.g. a field
      that lists its errors below the input) keeps the help, in the error color,
      as `KTextArea` does
    -->
    <p
      v-if="(error && errorMessage) || help || $slots.help"
      class="cel-input-help"
    >
      <template v-if="error && errorMessage">
        {{ errorMessage }}
      </template>
      <slot
        v-else
        name="help"
      >
        {{ help }}
      </slot>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, inject, onBeforeUnmount, ref, shallowRef, useId, watchEffect } from 'vue'
import type { ComputedRef } from 'vue'
import { KLabel } from '@kong/kongponents'
import type { LabelAttributes } from '@kong/kongponents'
import type { editor, IDisposable } from 'monaco-editor'
import useI18n from '../../composables/useI18n'
import type { CelHint, CelKind, CelSubjectValue } from '@kong-ui-public/monaco-editor/languages/cel'
import type * as CelLanguageApi from '@kong-ui-public/monaco-editor/languages/cel'
import '@kong-ui-public/monaco-editor/dist/runtime/style.css'

const {
  modelValue,
  kind,
  ariaLabel,
  formatHint,
  formatSubject,
  id,
  label,
  labelAttributes,
  required,
  placeholder,
  disabled,
  help,
  error,
  errorMessage,
  rows = 3,
} = defineProps<{
  modelValue?: string
  /** The kind of CEL expression: the variables and functions it can use. */
  kind: CelKind
  ariaLabel?: string
  /** Return a message for a host-defined hint, or use the built-in messages. */
  formatHint?: (hint: CelHint) => string | undefined
  formatSubject?: (subject: CelSubjectValue) => string
  id?: string
  label?: string
  labelAttributes?: LabelAttributes
  required?: boolean
  placeholder?: string
  disabled?: boolean
  help?: string
  error?: boolean
  errorMessage?: string
  rows?: number
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: []
}>()

// Plain form fields do not load the editor runtime.
const languageApi = shallowRef<typeof CelLanguageApi>()
const loadLanguage = import('@kong-ui-public/monaco-editor/languages/cel').then((api) => {
  languageApi.value = api
  return api
})
const MonacoEditor = defineAsyncComponent(async () => {
  const [runtime] = await Promise.all([import('@kong-ui-public/monaco-editor'), loadLanguage])
  return runtime.MonacoEditor
})
const { i18n: { t } } = useI18n()

const generatedId = useId()
const inputId = computed(() => id ?? generatedId)

const LINE_HEIGHT = 20
const PADDING = 16
const minHeight = computed(() => rows * LINE_HEIGHT + PADDING)
const editorHeight = ref(minHeight.value)

const editorText = shallowRef<string>()
const diagnostics = computed(() => Array.from(languageApi.value?.getCelDiagnostics(editorText.value ?? modelValue ?? '', kind) ?? []))
const hintText = computed(() => {
  const issue = diagnostics.value.find(({ range }) => !range)
  return issue ? hintMessage(issue.hint) : ''
})

function hintMessage(value: CelHint) {
  const message = formatHint?.(value)
  if (message !== undefined) return message
  if (value.kind === 'assignment') return t('cel.assignment_hint')
  if (value.kind === 'alias') return t('cel.alias_hint', { typed: value.typed, expected: value.expected })
  if (value.kind === 'plugin-state') return t('cel.plugin_state_hint')
  if (value.kind === 'header-name') return t('cel.header_name_hint', { typed: value.typed, expected: value.expected })
  if (value.kind === 'unguarded') return t('cel.unguarded_hint', { field: value.field })
  if (value.kind === 'dotted-index') {
    return value.expected
      ? t('cel.dotted_index_expected_hint', { field: value.field, expected: value.expected })
      : t('cel.dotted_index_hint', { field: value.field })
  }
  if (value.kind === 'default') return t('cel.default_hint')
  if (value.kind === 'unknown-member') return t('cel.unknown_member_hint', { field: value.field, base: value.base, type: value.type })
  if (value.kind === 'unknown-field') return t('cel.unknown_field_hint', { field: value.field })
  return ''
}

const subjectHover = (subject: CelSubjectValue) => {
  if (formatSubject) return formatSubject(subject)
  const { kind: subjectKind, name, id } = subject
  if (subjectKind === 'principal-id') return t('cel.hover.principal', { name, id })
  if (subjectKind === 'principal-group-id') return t('cel.hover.principal_group', { name, id })
  if (subjectKind.startsWith('consumer-group')) return t('cel.hover.consumer_group', { name, id })
  if (subjectKind.startsWith('consumer-')) return t('cel.hover.consumer', { name, id })
  return t('cel.hover.record', { name, id })
}

const activeColorMode = inject<ComputedRef<'light' | 'dark'>>('app:konnectColorMode', computed(() => 'light'))

const editorOptions = computed<Partial<editor.IStandaloneEditorConstructionOptions>>(() => ({
  ariaLabel: ariaLabel || label || t('cel.editor_label'),
  placeholder,
  minimap: { enabled: false },
  automaticLayout: true,
  lineNumbers: 'off',
  glyphMargin: false,
  folding: false,
  lineDecorationsWidth: 8,
  lineNumbersMinChars: 0,
  fontSize: 13,
  lineHeight: LINE_HEIGHT,
  padding: { top: PADDING / 2, bottom: PADDING / 2 },
  wordWrap: 'on',
  fixedOverflowWidgets: true,
  formatOnType: false,
  formatOnPaste: false,
  scrollBeyondLastLine: false,
  scrollbar: { alwaysConsumeMouseWheel: false },
  readOnly: disabled,
  renderValidationDecorations: 'on',
  tabIndex: 0,
  quickSuggestions: { other: true, comments: false, strings: true },
  wordBasedSuggestions: 'off',
  suggest: { snippetsPreventQuickSuggestions: false },
  parameterHints: { enabled: true },
}))

const disposables: IDisposable[] = []
let unmounted = false

const ready = async (instance: editor.IStandaloneCodeEditor) => {
  // The editor loads asynchronously and can be ready after the field unmounts.
  if (unmounted) return
  const resize = () => {
    editorHeight.value = Math.max(minHeight.value, Math.min(256, instance.getContentHeight()))
  }
  disposables.push(instance.onDidContentSizeChange(resize))
  resize()
  const input = instance.getDomNode()?.querySelector<HTMLElement>('textarea, [contenteditable="true"]')
  if (input) input.id = inputId.value
  disposables.push(instance.onDidBlurEditorText(() => emit('change')))
  const { attachCelLanguage, setCelMarkers } = await loadLanguage
  if (unmounted) return
  disposables.push(attachCelLanguage(instance, { kind: () => kind, formatSubject: subjectHover }))
  const model = instance.getModel()
  if (!model) return
  const readText = () => {
    editorText.value = model.getValue()
  }
  readText()
  disposables.push(model.onDidChangeContent(readText))
  const stop = watchEffect(() => setCelMarkers(model, diagnostics.value, hintMessage))
  disposables.push({ dispose() {
    stop()
    if (!model.isDisposed()) setCelMarkers(model, [], hintMessage)
  } })
}

onBeforeUnmount(() => {
  unmounted = true
  disposables.forEach(disposable => disposable.dispose())
})

const update = (value: string) => {
  if (!disabled) emit('update:modelValue', value)
}
</script>

<style lang="scss" scoped>
.cel-input {
  min-width: 0;

  .cel-input-editor {
    border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
    border-radius: var(--kui-border-radius-20, $kui-border-radius-20);
    overflow: hidden;
  }

  &.input-error .cel-input-editor {
    border-color: var(--kui-color-border-danger, $kui-color-border-danger);
  }

  .cel-input-hint,
  .cel-input-help {
    font-size: var(--kui-font-size-20, $kui-font-size-20);
    line-height: var(--kui-line-height-20, $kui-line-height-20);
    margin: var(--kui-space-40, $kui-space-40) 0 0;
  }

  .cel-input-hint {
    color: var(--kui-color-text-warning, $kui-color-text-warning);
  }

  .cel-input-help {
    color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  }

  &.input-error .cel-input-help {
    color: var(--kui-color-text-danger, $kui-color-text-danger);
  }
}
</style>
