import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './use-auth'
import { environment } from '../lib/env'
import { DataAuthorizationError, getDataErrorMessage } from '../lib/data-errors'
import { dataQueryKeys } from '../lib/query-keys'
import {
  deleteReport,
  downloadReportPdf,
  generateReport,
  getReport,
  getReportByAnalysisId,
  listReports,
} from '../services/reports.service'
import type { AuthUser } from '../types/auth'
import type { Report } from '../types/data'

function requireUser(user: AuthUser | null, action: string): AuthUser {
  if (!user) {
    throw new DataAuthorizationError(`Sign in to ${action}.`)
  }
  return user
}

export function useReports() {
  const { user } = useAuth()
  const userId = user?.id ?? 'signed-out'

  const reportsQuery = useQuery({
    queryKey: dataQueryKeys.reports(userId),
    queryFn: () => {
      const currentUser = requireUser(user, 'load your PDF reports')
      return listReports(currentUser.id)
    },
    enabled: Boolean(user && environment.isDataConfigured),
    retry: 1,
  })

  return {
    reports: reportsQuery.data ?? [],
    isLoading: reportsQuery.isLoading,
    isError: reportsQuery.isError,
    errorMessage: reportsQuery.isError ? getDataErrorMessage(reportsQuery.error) : null,
    refetch: reportsQuery.refetch,
  }
}

export function useAnalysisReport(analysisId: string | undefined, enabled = true) {
  const { user } = useAuth()
  const userId = user?.id ?? 'signed-out'

  const reportQuery = useQuery({
    queryKey: dataQueryKeys.analysisReport(userId, analysisId ?? 'missing'),
    queryFn: () => {
      const currentUser = requireUser(user, 'load this PDF report')
      if (!analysisId) {
        throw new DataAuthorizationError('The analysis reference is missing.')
      }
      return getReportByAnalysisId(currentUser.id, analysisId)
    },
    enabled: Boolean(user && analysisId && enabled && environment.isDataConfigured),
    retry: 1,
  })

  return {
    report: reportQuery.data ?? null,
    isLoading: reportQuery.isLoading,
    isError: reportQuery.isError,
    errorMessage: reportQuery.isError ? getDataErrorMessage(reportQuery.error) : null,
    refetch: reportQuery.refetch,
  }
}

export interface GenerateAndDownloadReportVariables {
  analysisId: string
  jobTitle?: string | null
  existingReport?: Report | null
  regenerate?: boolean
}

export function useDownloadAnalysisReport() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? 'signed-out'

  const mutation = useMutation({
    mutationFn: async ({
      analysisId,
      jobTitle,
      existingReport,
      regenerate = false,
    }: GenerateAndDownloadReportVariables): Promise<{
      report: Report
      filename: string
      reused: boolean
    }> => {
      const currentUser = requireUser(user, 'download a PDF report')

      const result = await generateReport(currentUser.id, analysisId, { regenerate })
      const reused = result.reused
      const report =
        !regenerate && existingReport && existingReport.id === result.reportId
          ? existingReport
          : await getReport(currentUser.id, result.reportId)

      const filename = await downloadReportPdf(
        currentUser.id,
        report,
        jobTitle,
        result.pdfBase64,
      )
      return { report, filename, reused }
    },
    onSuccess: ({ report }) => {
      queryClient.setQueryData(
        dataQueryKeys.analysisReport(userId, report.analysisId),
        report,
      )
      return queryClient.invalidateQueries({ queryKey: dataQueryKeys.reports(userId) })
    },
  })

  return {
    downloadAnalysisReport: mutation.mutateAsync,
    activeAnalysisId: mutation.isPending ? mutation.variables?.analysisId ?? null : null,
    activeAction: mutation.isPending
      ? mutation.variables?.regenerate
        ? 'regenerate'
        : 'download'
      : null,
    isPending: mutation.isPending,
    isError: mutation.isError,
    errorMessage: mutation.isError ? getDataErrorMessage(mutation.error) : null,
    resetError: mutation.reset,
  }
}

export function useDeleteReport() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? 'signed-out'

  const mutation = useMutation({
    mutationFn: async ({ reportId }: { reportId: string; analysisId: string }) => {
      const currentUser = requireUser(user, 'delete this PDF report')
      await deleteReport(currentUser.id, reportId)
    },
    onSuccess: (_, { analysisId }) => {
      queryClient.setQueryData(dataQueryKeys.analysisReport(userId, analysisId), null)
      return queryClient.invalidateQueries({ queryKey: dataQueryKeys.reports(userId) })
    },
  })

  return {
    deleteReport: mutation.mutateAsync,
    deletingReportId: mutation.isPending ? mutation.variables?.reportId ?? null : null,
    isDeleting: mutation.isPending,
    isError: mutation.isError,
    errorMessage: mutation.isError ? getDataErrorMessage(mutation.error) : null,
    resetError: mutation.reset,
  }
}
