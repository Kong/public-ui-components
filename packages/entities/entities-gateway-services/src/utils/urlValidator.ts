import type { useUrlValidators } from 'src/types'
import { validateHost, validatePort, validateProtocol, validatePath } from './url-validators'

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
