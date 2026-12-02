import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './use-auth'
import { environment } from '../lib/env'
import { DataAuthorizationError, getDataErrorMessage } from '../lib/data-errors'
import { dataQueryKeys } from '../lib/query-keys'
import {
  deleteAnalysis,
  getAnalysis,
  getAnalysisDetails,
  listAnalyses,
  triggerAnalysis,
} from '../services/analyses.service'
import type { AuthUser } from '../types/auth'

function requireUser(user: AuthUser | null, action: string): AuthUser {
  if (!user) {
    throw new DataAuthorizationError(`Sign in to ${action}.`)
  }
  return user
}

export function useAnalyses() {
  const { user } = useAuth()
  const userId = user?.id ?? 'signed-out'

  const analysesQuery = useQuery({
    queryKey: dataQueryKeys.analyses(userId),
    queryFn: () => {
      const currentUser = requireUser(user, 'load your analyses')
      return listAnalyses(currentUser.id)
    },
    enabled: Boolean(user && environment.isDataConfigured),
    retry: 1,
  })

  return {
    analyses: analysesQuery.data ?? [],
    isLoading: analysesQuery.isLoading,
    isError: analysesQuery.isError,
    errorMessage: analysesQuery.isError ? getDataErrorMessage(analysesQuery.error) : null,
    refetch: analysesQuery.refetch,
  }
}

import {
  isNonTransientPollingError,
  resolvePollingInterval,
} from '../lib/analysis-polling'
export { resolvePollingInterval }

export function useAnalysis(analysisId: string | undefined) {
  const { user } = useAuth()
  const userId = user?.id ?? 'signed-out'

  const analysisQuery = useQuery({
    queryKey: dataQueryKeys.analysis(userId, analysisId ?? 'missing'),
    queryFn: () => {
      const currentUser = requireUser(user, 'load this analysis')
      if (!analysisId) {
        throw new DataAuthorizationError('The analysis reference is missing.')
      }
      return getAnalysis(currentUser.id, analysisId)
    },
    enabled: Boolean(user && analysisId && environment.isDataConfigured),
    refetchInterval: (query) =>
      resolvePollingInterval(query.state.data?.status, {
        status: query.state.status,
        error: query.state.error,
      }),
    retry: (failureCount, error) => !isNonTransientPollingError(error) && failureCount < 2,
  })

  const isError = analysisQuery.isError

  return {
    analysis: analysisQuery.data ?? null,
    isLoading: analysisQuery.isLoading,
    isError,
    errorMessage: isError ? getDataErrorMessage(analysisQuery.error) : null,
    error: analysisQuery.error,
    refetch: analysisQuery.refetch,
  }
}

export function useAnalysisDetails(analysisId: string | undefined) {
  const { user } = useAuth()
  const userId = user?.id ?? 'signed-out'

  const detailsQuery = useQuery({
    queryKey: dataQueryKeys.analysisDetails(userId, analysisId ?? 'missing'),
    queryFn: () => {
      const currentUser = requireUser(user, 'load analysis details')
      if (!analysisId) {
        throw new DataAuthorizationError('The analysis reference is missing.')
      }
      return getAnalysisDetails(currentUser.id, analysisId)
    },
    enabled: Boolean(user && analysisId && environment.isDataConfigured),
    refetchInterval: (query) =>
      resolvePollingInterval(query.state.data?.analysis.status, {
        status: query.state.status,
        error: query.state.error,
      }),
    retry: (failureCount, error) => !isNonTransientPollingError(error) && failureCount < 2,
  })

  const isError = detailsQuery.isError

  return {
    details: detailsQuery.data ?? null,
    isLoading: detailsQuery.isLoading,
    isError,
    errorMessage: isError ? getDataErrorMessage(detailsQuery.error) : null,
    error: detailsQuery.error,
    refetch: detailsQuery.refetch,
  }
}

export function useTriggerAnalysis() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? 'signed-out'

  const mutation = useMutation({
    mutationFn: ({ resumeId, jobId }: { resumeId: string; jobId: string }) => {
      const currentUser = requireUser(user, 'run a CV analysis')
      return triggerAnalysis(currentUser.id, resumeId, jobId)
    },
    onSuccess: (newAnalysisId) => {
      queryClient.invalidateQueries({ queryKey: dataQueryKeys.analyses(userId) })
      return newAnalysisId
    },
  })

  return {
    triggerAnalysis: mutation.mutateAsync,
    isTriggering: mutation.isPending,
    isError: mutation.isError,
    errorMessage: mutation.isError ? getDataErrorMessage(mutation.error) : null,
    error: mutation.error,
    reset: mutation.reset,
  }
}

export function useDeleteAnalysis() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? 'signed-out'

  const mutation = useMutation({
    mutationFn: (analysisId: string) => {
      const currentUser = requireUser(user, 'delete this analysis')
      return deleteAnalysis(currentUser.id, analysisId)
    },
    onSuccess: (_, analysisId) => {
      queryClient.removeQueries({ queryKey: dataQueryKeys.analysis(userId, analysisId) })
      queryClient.removeQueries({ queryKey: dataQueryKeys.analysisDetails(userId, analysisId) })
      queryClient.removeQueries({ queryKey: dataQueryKeys.analysisReport(userId, analysisId) })
      void queryClient.invalidateQueries({ queryKey: dataQueryKeys.reports(userId) })
      return queryClient.invalidateQueries({ queryKey: dataQueryKeys.analyses(userId) })
    },
  })

  return {
    deleteAnalysis: mutation.mutateAsync,
    isDeleting: mutation.isPending,
  }
}
