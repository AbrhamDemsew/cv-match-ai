/**
 * Polling interval resolution for analysis status polling.
 */

/**
 * Determines the polling interval for an analysis based on its lifecycle status.
 *
 * Polling continues at 3000ms while processing, and stops immediately upon
 * reaching completed, failed, or any other final/unknown status.
 */
export function resolvePollingInterval(
  currentStatus: string | undefined,
): number | false {
  if (currentStatus === 'processing') {
    return 3000
  }
  return false
}
