import {
  DataAuthorizationError,
  DataConfigurationError,
  DataNotFoundError,
  DataValidationError,
  DatabaseTableNotFoundError,
} from './data-errors.ts'

/**
 * Polling interval resolution for analysis status polling.
 */

export interface PollingQueryStateLike {
  status?: string
  error?: unknown
}

const NON_TRANSIENT_POLLING_ERROR_NAMES = new Set([
  'DataValidationError',
  'DatabaseTableNotFoundError',
  'DataAuthorizationError',
  'DataConfigurationError',
  'DataNotFoundError',
])

/**
 * Return true when an error is deterministic/non-transient so polling and retries
 * should stop instead of looping against bad schemas, missing tables, or auth errors.
 */
export function isNonTransientPollingError(error: unknown): boolean {
  if (!error) {
    return false
  }
  if (
    error instanceof DataValidationError ||
    error instanceof DatabaseTableNotFoundError ||
    error instanceof DataAuthorizationError ||
    error instanceof DataConfigurationError ||
    error instanceof DataNotFoundError
  ) {
    return true
  }
  return error instanceof Error && NON_TRANSIENT_POLLING_ERROR_NAMES.has(error.name)
}

/**
 * Determines the polling interval for an analysis based on its lifecycle status
 * and query error state.
 *
 * - Stops immediately (`false`) when `queryState.status === 'error'` or when
 *   `queryState.error` is non-transient.
 * - Continues at 3000ms while processing.
 * - Stops immediately upon reaching completed, failed, or any other final/unknown status.
 */
export function resolvePollingInterval(
  currentStatus: string | undefined,
  queryState?: PollingQueryStateLike,
): number | false {
  if (queryState?.status === 'error') {
    return false
  }
  if (isNonTransientPollingError(queryState?.error)) {
    return false
  }
  if (currentStatus === 'processing') {
    return 3000
  }
  return false
}
