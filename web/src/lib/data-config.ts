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

export function isDataConfigured(): boolean {
  return environment.isDataConfigured
}
