import { useState } from 'react'
import { Link } from 'react-router-dom'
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
import { useAnalyses, useDeleteAnalysis } from '../../hooks/use-analyses'
import { useResumes } from '../../hooks/use-resumes'
import { useJobs } from '../../hooks/use-jobs'
import { useDownloadAnalysisReport, useReports } from '../../hooks/use-reports'
import { ButtonLink } from '../../components/common/ButtonLink'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge, type StatusTone } from '../../components/common/StatusBadge'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { FormAlert } from '../../components/forms/FormAlert'
import { formatDateTime } from '../../utils/format'
import type { Analysis } from '../../types/data'

export function AnalysesPage() {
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
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete analysis.')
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
        title="CV Analyses"
        description="Comprehensive compatibility evaluations, ATS readiness checks, and requirement gap analyses."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ButtonLink to="/reports" variant="secondary" className="gap-2">
              <Download className="size-4" />
              Saved Reports
            </ButtonLink>
            <ButtonLink to="/analyses/new" className="gap-2">
              <Plus className="size-4" />
              New Analysis
            </ButtonLink>
          </div>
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
        <LoadingCards count={3} />
      ) : isError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-6 text-center space-y-3">
          <p className="text-sm text-rose-700">{errorMessage || 'Failed to load analyses.'}</p>
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : analyses.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No CV analyses yet"
          description="Evaluate candidate CVs against target jobs with deterministic scoring, category breakdowns, and AI reasoning."
          action={
            <ButtonLink to="/analyses/new" className="gap-2">
              <Sparkles className="size-4" />
              Run Your First Analysis
            </ButtonLink>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-100">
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
                  className="flex flex-col gap-4 p-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <Link
                    to={`/analyses/${analysis.id}`}
                    className="flex-1 space-y-1.5 focus:outline-none"
                  >
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={statusTone}>{analysis.status}</StatusBadge>
                      <span className="flex items-center gap-1 text-xs text-slate-400">
                        <Calendar className="size-3" />
                        {formatDateTime(analysis.createdAt)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900 group-hover:text-brand-700">
                      {resume ? resume.originalFilename : `CV (${analysis.resumeId.slice(0, 8)})`}
                    </h3>

                    <p className="text-xs text-slate-500">
                      Target Job:{' '}
                      <span className="font-medium text-slate-700">
                        {job ? job.title : `Job (${analysis.jobId.slice(0, 8)})`}
                        {job?.companyName ? ` at ${job.companyName}` : ''}
                      </span>
                    </p>
                  </Link>

                  <div className="flex items-center justify-between gap-6 sm:justify-end">
                    {analysis.status === 'completed' ? (
                      <div className="flex items-center gap-4 text-right">
                        <div>
                          <div className="text-xs text-slate-500">Compatibility</div>
                          <div className="text-lg font-bold text-slate-900">
                            {analysis.compatibilityScore !== null
                              ? `${analysis.compatibilityScore}%`
                              : '–'}
                          </div>
                        </div>

                        <div>
                          <div className="text-xs text-slate-500">ATS Score</div>
                          <div className="text-lg font-bold text-slate-900">
                            {analysis.atsScore !== null ? `${analysis.atsScore}%` : '–'}
                          </div>
                        </div>
                      </div>
                    ) : null}

                    <div className="flex items-center gap-2">
                      {analysis.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => void handleQuickReportDownload(analysis.id, job?.title)}
                          disabled={isReportPending}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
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
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => setAnalysisToDelete(analysis)}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        title="Delete Analysis"
                      >
                        <Trash2 className="size-4" />
                      </button>

                      <Link
                        to={`/analyses/${analysis.id}`}
                        className="rounded-lg p-2 text-slate-400 hover:text-slate-600"
                      >
                        <ChevronRight className="size-5" />
                      </Link>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(analysisToDelete)}
        title="Delete CV Analysis"
        description="Are you sure you want to delete this analysis? All associated scores, matches, and recommendations will be permanently removed."
        confirmLabel="Delete Analysis"
        isPending={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setAnalysisToDelete(null)}
      />
    </div>
  )
}
