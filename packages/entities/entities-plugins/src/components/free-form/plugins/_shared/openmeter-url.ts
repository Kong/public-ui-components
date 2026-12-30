/** Shown in place of the region when `geoApiServerUrl` is missing or can't be parsed */
export const OPENMETER_REGION_PLACEHOLDER = '{{region}}'

/**
 * Resolve the regional Konnect API URL for an OpenMeter `path` from the host's `geoApiServerUrl`.
 * A missing, relative or otherwise invalid `geoApiServerUrl` falls back to the `{{region}}`
 * placeholder rather than guessing a region (or throwing).
 */
export function getOpenMeterEndpoint(geoApiServerUrl: string | undefined, path: string): string {
  let region: string | undefined

  if (geoApiServerUrl) {
    try {
      region = new URL(geoApiServerUrl).hostname.split('.')[0] || undefined
    } catch {
      // Not an absolute URL: use the placeholder
    }
  }

  return `https://${region ?? OPENMETER_REGION_PLACEHOLDER}.api.konghq.com${path}`
}
