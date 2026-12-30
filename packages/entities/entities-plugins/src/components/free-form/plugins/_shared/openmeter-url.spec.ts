import { describe, expect, it } from 'vitest'
import { getOpenMeterEndpoint, OPENMETER_REGION_PLACEHOLDER } from './openmeter-url'

describe('getOpenMeterEndpoint', () => {
  it('builds the regional URL from a valid geoApiServerUrl', () => {
    expect(getOpenMeterEndpoint('https://eu.api.konghq.com', '/v3/openmeter/events'))
      .toBe('https://eu.api.konghq.com/v3/openmeter/events')
  })

  it.each([undefined, '', '/us/kong-api', 'not a url', 'api.konghq.com'])('falls back to the placeholder without throwing for %j', (geo) => {
    expect(getOpenMeterEndpoint(geo, '/v3/openmeter/events'))
      .toBe(`https://${OPENMETER_REGION_PLACEHOLDER}.api.konghq.com/v3/openmeter/events`)
  })
})
