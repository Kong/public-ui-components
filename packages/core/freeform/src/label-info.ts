import type { LabelAttributes } from '@kong/kongponents'
import DOMPurify from 'dompurify'

/** Only HTML returned by the label helpers can be passed to FieldTooltip. */
export type SanitizedLabelInfo = string & { readonly __sanitizedLabelInfo: true }
export type ResolvedLabelAttributes = LabelAttributes & { info?: SanitizedLabelInfo }

export function sanitizeLabelInfo(info?: string) {
  return (info && DOMPurify.sanitize(info)) as SanitizedLabelInfo | undefined
}
