import { environment } from './env'
import { DataConfigurationError } from './data-errors'
import { TABLE_IDS } from './data-constants'

export { TABLE_IDS }


export function requireDatabaseId(): string {
  if (!environment.databaseId) {
    throw new DataConfigurationError(
      'The Appwrite database ID is missing. Add VITE_APPWRITE_DATABASE_ID and restart the dev server.',
    )
  }

  return environment.databaseId
}

export function requireResumesBucketId(): string {
  if (!environment.resumesBucketId) {
    throw new DataConfigurationError(
      'The CV storage bucket ID is missing. Add VITE_APPWRITE_RESUMES_BUCKET_ID and restart the dev server.',
    )
  }

  return environment.resumesBucketId
}

export function requireAnalyzeFunctionId(): string {
  if (!environment.analyzeFunctionId) {
    throw new DataConfigurationError(
      'The CV analysis function ID is missing. Add VITE_APPWRITE_ANALYZE_FUNCTION_ID and restart the dev server.',
    )
  }

  return environment.analyzeFunctionId
}

export function requireReportsBucketId(): string {
  if (!environment.reportsBucketId) {
    throw new DataConfigurationError(
      'The PDF reports storage bucket ID is missing. Add VITE_APPWRITE_REPORTS_BUCKET_ID and restart the dev server.',
    )
  }

  return environment.reportsBucketId
}

export function requireReportFunctionId(): string {
  if (!environment.reportFunctionId) {
    throw new DataConfigurationError(
      'The PDF report generator function ID is missing. Add VITE_APPWRITE_REPORT_FUNCTION_ID and restart the dev server.',
    )
  }

  return environment.reportFunctionId
}

export function isDataConfigured(): boolean {
  return environment.isDataConfigured
}

export function isReportsConfigured(): boolean {
  return environment.isReportsConfigured
}
