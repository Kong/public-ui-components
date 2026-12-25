import { computed, inject, provide, ref, toRef, toValue, watch } from 'vue'
import { FIELD_RESET_LABEL_PATH_SETTING } from './constants'
import { upperFirst } from 'lodash-es'
import DOMPurify from 'dompurify'
import { useFieldAncestors } from './ancestors'
import { useFormShared } from './form-context'
import * as utils from '../utils'

import type { LabelAttributes } from '@kong/kongponents'
import type { MaybeRefOrGetter } from 'vue'
import type { ResetLabelPathRule } from '../types'

const labelDictionary: Record<string, string> = {
  ip: 'IP',
  ssl: 'SSL',
  ttl: 'TTL',
  url: 'URL',
  http: 'HTTP',
  https: 'HTTPS',
  api: 'API',
  uri: 'URI',
  jq: 'jq',
  vpn: 'VPN',
  id: 'ID',
  llm: 'LLM',
  tls: 'TLS',
  tcp: 'TCP',
  udp: 'UDP',
  lua: 'Lua',
  jwt: 'JWT',
  aws: 'AWS',
  gcp: 'GCP',
  azure: 'Azure',
  acl: 'ACL',
  acls: 'ACLs',
  cookie: 'Cookie',
  ai: 'AI',
  awsgateway: 'AWS Gateway',
  imds: 'IMDS',
  sts: 'STS',
  arn: 'ARN',
  json: 'JSON',
  traceid: 'TraceID',
  dmq: 'DMQ',
  ca: 'CA',
  dpop: 'DPoP',
  hs: 'HS',
  jwk: 'JWK',
  jwks: 'JWKS',
  memcached: 'Memcached',
  mtls: 'mTLS',
  redis: 'Redis',
  uris: 'URIs',
}

export function replaceByDictionary(name: string) {
  return labelDictionary[name.toLocaleLowerCase()] ?? name
}

/**
 * Replace parts of a field name using a predefined dictionary.
 * @example 'by_lua' => 'by Lua'
 */
export function replaceByDictionaryInFieldName(fieldName: string) {
  return fieldName.split('_')
    .map(replaceByDictionary)
    .join(' ')
}

export function useLabelPath(fieldNameSource: MaybeRefOrGetter<string>, rule: MaybeRefOrGetter<ResetLabelPathRule | undefined>) {
  type Setting = {
    parentPath: string | null
    isolate: boolean
  }

  const inheritedSetting = inject<MaybeRefOrGetter<Setting>>(FIELD_RESET_LABEL_PATH_SETTING, {
    parentPath: null,
    isolate: false,
  })

  const { parentPath, isolate } = toValue(inheritedSetting)

  // default inherit from parent
  const initialName = toValue(fieldNameSource)
  const finalPath = ref(parentPath ? utils.resolve(parentPath, initialName) : initialName)

  const nextSetting = ref<Setting>({
    parentPath: finalPath.value,
    isolate,
  })

  watch([toRef(rule), toRef(inheritedSetting), toRef(fieldNameSource)], ([ruleValue, settingValue, fieldName]) => {
    const { parentPath, isolate } = settingValue
    const inheritedPath = parentPath ? utils.resolve(parentPath, fieldName) : fieldName

    if (ruleValue) {
      const ruleHandlers: Record<ResetLabelPathRule, () => void> = {
        'isolate': () => {
          finalPath.value = fieldName
          nextSetting.value.isolate = true
          nextSetting.value.parentPath = null
        },
        'isolate-children': () => {
          nextSetting.value.isolate = true
          nextSetting.value.parentPath = null
        },
        'reset': () => {
          finalPath.value = fieldName
          nextSetting.value.isolate = false
          nextSetting.value.parentPath = null
        },
        'reset-children': () => {
          nextSetting.value.isolate = false
          nextSetting.value.parentPath = null
        },
        'inherit': () => {
          finalPath.value = inheritedPath
          nextSetting.value.isolate = false
          nextSetting.value.parentPath = inheritedPath
        },
      }

      ruleHandlers[ruleValue]?.()
    } else if (isolate) {
      finalPath.value = fieldName
      nextSetting.value.isolate = true
      nextSetting.value.parentPath = null
    } else {
      // no rule and not isolated: follow the inherited setting
      finalPath.value = inheritedPath
      nextSetting.value.isolate = false
      nextSetting.value.parentPath = inheritedPath
    }
  }, { deep: true, immediate: true })

  provide(FIELD_RESET_LABEL_PATH_SETTING, nextSetting)

  return finalPath
}

export function defaultLabelFormatter(fieldPath: string): string {
  const parts = utils.toArray(fieldPath)
  return parts
    .map(fieldName => fieldName
      .split('_')
      .map(replaceByDictionary)
      .join(' '))
    .map(upperFirst)
    .join(' › ')
}

export function useFieldLabel(
  fieldPath: MaybeRefOrGetter<string>,
  resetLabelPathRule: MaybeRefOrGetter<ResetLabelPathRule | undefined>,
) {
  const fieldName = computed(() => utils.getName(toValue(fieldPath)))
  const { config, getSchema } = useFormShared()
  const parentLabelPath = useLabelPath(fieldName, resetLabelPathRule)
  const ancestors = useFieldAncestors(fieldPath)

  return computed(() => {
    const realPath = parentLabelPath.value ?? fieldName.value

    const parentSchema = ancestors.value.parent?.path
      ? getSchema(ancestors.value.parent.path)
      : null

    const parentIsArray = parentSchema?.type === 'array'
    const parentIsMap = parentSchema?.type === 'map'

    if (parentIsArray || parentIsMap) {
      return '' // hide the label when it is a child of Array or Map
    }

    const res = defaultLabelFormatter(realPath)

    return config.value.transformLabel ? config.value.transformLabel(res, toValue(fieldPath)) : res
  })
}

export function useFieldAttrs(
  // `undefined` when the field is not in the current schema (`useField` returned an `error`),
  // e.g. a stale field still rendering while the form switches to another plugin's schema
  fieldPath: MaybeRefOrGetter<string | undefined>,
  props: MaybeRefOrGetter<{
    label?: string
    labelAttributes?: LabelAttributes
    required?: boolean
    placeholder?: string
    resetLabelPath?: ResetLabelPathRule
  }>,
) {
  const { getLabelAttributes, getPlaceholder, getSchema } = useFormShared()

  // Only read while the path is defined, so the `''` placeholder path is never resolved
  const label = useFieldLabel(() => toValue(fieldPath) ?? '', toRef(() => toValue(props).resetLabelPath))

  // Both FreeForm and plugin fields render info as HTML. Schema descriptions
  // already arrive sanitized from getLabelAttributes. Only clean raw overrides.
  const schemaAttributes = computed<LabelAttributes>(() => {
    const path = toValue(fieldPath)
    return path === undefined ? {} : getLabelAttributes(path)
  })
  const overrideInfo = computed(() => toValue(props).labelAttributes?.info)
  const sanitizedInfo = computed(() => overrideInfo.value && DOMPurify.sanitize(overrideInfo.value))

  // Read `fieldPath` and `props` inside the computed so later changes are picked up
  return computed(() => {
    const propsValue = toValue(props)
    const pathValue = toValue(fieldPath)
    const override = propsValue.labelAttributes
    const labelAttributes: LabelAttributes = override?.info
      ? { ...override, info: sanitizedInfo.value }
      : override ?? schemaAttributes.value

    if (pathValue === undefined) {
      return {
        ...propsValue,
        labelAttributes,
        label: propsValue.label ?? '',
      }
    }

    return {
      ...propsValue,
      placeholder: propsValue.placeholder ?? getPlaceholder(pathValue) ?? undefined,
      labelAttributes,
      label: propsValue.label ?? label.value,
      required: propsValue.required ?? getSchema(pathValue)?.required,
    }
  })
}
