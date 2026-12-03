import {
  BarChart3,
  Calendar,
  ChevronRight,
  Download,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge, type StatusTone } from '../../components/common/StatusBadge'
import { DataErrorState } from '../../components/data/DataErrorState'
import { FormAlert } from '../../components/forms/FormAlert'
import { useAnalyses, useDeleteAnalysis } from '../../hooks/use-analyses'
import { useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import { useDownloadAnalysisReport, useReports } from '../../hooks/use-reports'
import { useResumes } from '../../hooks/use-resumes'
import type { Analysis } from '../../types/data'
import { formatDateTime } from '../../utils/format'

export function AnalysesPage() {
  usePageTitle('CV analyses')
  const { analyses, isLoading, isError, errorMessage, refetch } = useAnalyses()
  const { resumes } = useResumes()
  const { jobs } = useJobs()
  const { reports } = useReports()
  const { deleteAnalysis, isDeleting } = useDeleteAnalysis()
  const {
    downloadAnalysisReport,
    activeAnalysisId,
    isPending: isReportPending,
    isError: isReportError,
    errorMessage: reportErrorMessage,
    resetError: resetReportError,
  } = useDownloadAnalysisReport()

  const [analysisToDelete, setAnalysisToDelete] = useState<Analysis | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [reportNotice, setReportNotice] = useState<string | null>(null)

  const handleDelete = async () => {
    if (!analysisToDelete) return
    try {
      setDeleteError(null)
      await deleteAnalysis(analysisToDelete.id)
      setAnalysisToDelete(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : null
      setDeleteError(msg || 'Failed to delete analysis.')
    }
  }

  const handleQuickReportDownload = async (analysisId: string, jobTitle?: string) => {
    setReportNotice(null)
    resetReportError()
    try {
      const outcome = await downloadAnalysisReport({
        analysisId,
        jobTitle,
        existingReport: reportByAnalysisId.get(analysisId) ?? null,
      })
      setReportNotice(`Downloaded ${outcome.filename}.`)
    } catch {
      // Displayed via FormAlert
    }
  }

  const resumeMap = new Map(resumes.map((r) => [r.id, r]))
  const jobMap = new Map(jobs.map((j) => [j.id, j]))
  const reportByAnalysisId = new Map(reports.map((r) => [r.analysisId, r]))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evaluations"
        title="CV analyses"
        description="Comprehensive compatibility evaluations, ATS readiness checks, and requirement gap histories."
        actions={
          <>
            <ButtonLink to="/reports" variant="secondary">
              <Download className="size-4" aria-hidden="true" />
              Saved reports
            </ButtonLink>
            <ButtonLink to="/analyses/new">
              <Plus className="size-4" aria-hidden="true" />
              New analysis
            </ButtonLink>
          </>
        }
      />

      {isReportError && reportErrorMessage ? (
        <FormAlert tone="error" title="PDF report error">
          {reportErrorMessage}
        </FormAlert>
      ) : null}

      {reportNotice ? (
        <FormAlert tone="success" title="PDF report ready">
          {reportNotice}
        </FormAlert>
      ) : null}

      {isLoading ? (
        <LoadingCards count={3} label="Loading analyses" />
      ) : isError ? (
        <DataErrorState
          title="Failed to load analyses"
          message={errorMessage || 'Check the Appwrite configuration and try again.'}
          onRetry={() => void refetch()}
        />
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No CV analyses yet"
          description="Evaluate candidate CVs against target roles with deterministic category scoring and requirement evidence."
          action={
            <ButtonLink to="/analyses/new">
              <Sparkles className="size-4" aria-hidden="true" />
              Run your first analysis
            </ButtonLink>
          }
        />
      ) : (
        <div className="ds-card overflow-hidden">
          <ul className="divide-y divide-border-subtle">
            {analyses.map((analysis) => {
              const resume = resumeMap.get(analysis.resumeId)
              const job = jobMap.get(analysis.jobId)

              const statusTone: StatusTone =
                analysis.status === 'completed'
                  ? 'success'
                  : analysis.status === 'failed'
                    ? 'danger'
                    : 'warning'

              return (
                <li
                  key={analysis.id}
                  className="flex flex-col gap-4 p-5 transition-colors duration-150 hover:bg-hover/60 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <Link
                    to={`/analyses/${analysis.id}`}
                    className="group min-w-0 flex-1 space-y-1.5 rounded-[var(--radius-control)] focus-visible:outline-2 focus-visible:outline-focus"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={statusTone} showIcon>
                        {analysis.status}
                      </StatusBadge>
                      <span className="ds-tabular inline-flex items-center gap-1 text-xs text-fg-muted">
                        <Calendar className="size-3.5" aria-hidden="true" />
                        {formatDateTime(analysis.createdAt)}
                      </span>
                    </div>

                    <h2 className="truncate text-sm font-semibold text-fg transition-colors group-hover:text-accent-fg sm:text-base">
                      {resume ? resume.originalFilename : `CV (${analysis.resumeId.slice(0, 8)})`}
                    </h2>

                    <p className="truncate text-xs text-fg-muted">
                      Target role:{' '}
                      <span className="font-medium text-fg-secondary">
                        {job ? job.title : `Job (${analysis.jobId.slice(0, 8)})`}
                        {job?.companyName ? ` · ${job.companyName}` : ''}
                      </span>
                    </p>
                  </Link>

                  <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end sm:gap-5">
                    {analysis.status === 'completed' ? (
                      <div className="ds-tabular flex items-center gap-5 text-right">
                        <div>
                          <div className="text-[11px] font-medium text-fg-muted">Compatibility</div>
                          <div className="text-base font-bold text-fg sm:text-lg">
                            {analysis.compatibilityScore !== null
                              ? `${analysis.compatibilityScore}%`
                              : '–'}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-medium text-fg-muted">ATS</div>
                          <div className="text-base font-bold text-fg sm:text-lg">
                            {analysis.atsScore !== null ? `${analysis.atsScore}%` : '–'}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    <div className="flex items-center gap-1.5">
                      {analysis.status === 'completed' ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleQuickReportDownload(analysis.id, job?.title)}
                          disabled={isReportPending}
                          title={
                            reportByAnalysisId.has(analysis.id)
                              ? 'Download PDF Report'
                              : 'Generate & Download PDF Report'
                          }
                        >
                          {isReportPending && activeAnalysisId === analysis.id ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Download className="size-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {reportByAnalysisId.has(analysis.id) ? 'Download PDF' : 'Generate PDF'}
                          </span>
                        </Button>
                      ) : null}

                      <Button
                        variant="danger-ghost"
                        size="sm"
                        onClick={() => setAnalysisToDelete(analysis)}
                        aria-label="Delete analysis"
                        title="Delete analysis"
                        className="px-2"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>

                      <Link
                        to={`/analyses/${analysis.id}`}
                        aria-label="Open analysis results"
                        className="grid size-8 place-items-center rounded-[var(--radius-control)] text-fg-muted transition-colors duration-150 hover:bg-hover hover:text-fg"
                      >
                        <ChevronRight className="size-4.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(analysisToDelete)}
        title="Delete CV Analysis"
        description="Are you sure you want to delete this analysis? All associated scores, matches, and recommendations will be permanently removed."
        confirmLabel="Delete analysis"
        isPending={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setAnalysisToDelete(null)}
      />
    </div>
  )
}
