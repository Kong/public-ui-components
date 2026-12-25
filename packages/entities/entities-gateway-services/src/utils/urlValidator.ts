import type { useUrlValidators } from 'src/types'
import createUrlValidators from '../composables/useUrlValidators'

// Call the function to allow exporting the singleton
const { validateHost, validatePort, validateProtocol, validatePath } = createUrlValidators()

// Alias the export to a callable function
const useUrlValidator = ():useUrlValidators => (<useUrlValidators>{
  validateHost,
  validatePort,
  validateProtocol,
  validatePath,
})

export {
  useUrlValidator,
}
