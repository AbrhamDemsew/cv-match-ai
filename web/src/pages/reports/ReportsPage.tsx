import {
  ArrowUpRight,
  Calendar,
  Download,
  FileSearch,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge } from '../../components/common/StatusBadge'
import { DataErrorState } from '../../components/data/DataErrorState'
import { FormAlert } from '../../components/forms/FormAlert'
import { useAnalyses } from '../../hooks/use-analyses'
import { useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import {
  useDeleteReport,
  useDownloadAnalysisReport,
  useReports,
} from '../../hooks/use-reports'
import { useResumes } from '../../hooks/use-resumes'
import type { Report } from '../../types/data'
import { formatDateTime } from '../../utils/format'

export function ReportsPage() {
  usePageTitle('PDF Reports')

  const { reports, isLoading, isError, errorMessage, refetch } = useReports()
  const { analyses } = useAnalyses()
  const { jobs } = useJobs()
  const { resumes } = useResumes()
  const {
    downloadAnalysisReport,
    activeAnalysisId,
    activeAction,
    isPending: isReportPending,
    isError: isDownloadError,
    errorMessage: downloadErrorMessage,
    resetError: resetDownloadError,
  } = useDownloadAnalysisReport()
  const {
    deleteReport,
    isDeleting,
    errorMessage: deleteErrorMessage,
    resetError: resetDeleteError,
  } = useDeleteReport()

  const [reportToDelete, setReportToDelete] = useState<Report | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const analysisMap = new Map(analyses.map((analysis) => [analysis.id, analysis]))
  const jobMap = new Map(jobs.map((job) => [job.id, job]))
  const resumeMap = new Map(resumes.map((resume) => [resume.id, resume]))

  const handleDownload = async (
    report: Report,
    jobTitle?: string | null,
    regenerate = false,
  ) => {
    setNotice(null)
    resetDownloadError()
    try {
      const outcome = await downloadAnalysisReport({
        analysisId: report.analysisId,
        jobTitle,
        existingReport: report,
        regenerate,
      })
      setNotice(
        regenerate
          ? `Regenerated and downloaded ${outcome.filename}.`
          : `Downloaded ${outcome.filename}.`,
      )
    } catch {
      // Displayed cleanly via FormAlert
    }
  }

  const handleConfirmDelete = async () => {
    if (!reportToDelete) return
    setNotice(null)
    resetDeleteError()
    try {
      await deleteReport({
        reportId: reportToDelete.id,
        analysisId: reportToDelete.analysisId,
      })
      setReportToDelete(null)
    } catch {
      // Error surfaced cleanly via ConfirmDialog
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Exports"
        title="PDF reports"
        description="Downloadable compatibility and ATS readiness reports generated from persisted analysis results."
        actions={
          <ButtonLink to="/analyses" variant="secondary">
            View CV analyses
          </ButtonLink>
        }
      />

      {isDownloadError && downloadErrorMessage ? (
        <FormAlert tone="error" title="PDF report error">
          {downloadErrorMessage}
        </FormAlert>
      ) : null}

      {notice ? (
        <FormAlert tone="success" title="PDF report ready">
          {notice}
        </FormAlert>
      ) : null}

      {isLoading ? (
        <LoadingCards count={3} label="Loading PDF reports" />
      ) : isError ? (
        <DataErrorState
          title="Failed to load PDF reports"
          message={errorMessage || 'Check the Appwrite configuration and try again.'}
          onRetry={() => void refetch()}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No PDF reports generated yet"
          description="Open any completed CV analysis and click Download PDF report to generate and store a private PDF report."
          action={<ButtonLink to="/analyses">Open CV analyses</ButtonLink>}
        />
      ) : (
        <div className="ds-card overflow-hidden">
          <ul className="divide-y divide-border-subtle">
            {reports.map((report) => {
              const analysis = analysisMap.get(report.analysisId)
              const job = analysis ? jobMap.get(analysis.jobId) : undefined
              const resume = analysis ? resumeMap.get(analysis.resumeId) : undefined
              const isCurrentRow = isReportPending && activeAnalysisId === report.analysisId

              return (
                <li
                  key={report.id}
                  className="flex flex-col gap-4 p-5 transition-colors duration-150 hover:bg-hover/60 lg:flex-row lg:items-center lg:justify-between lg:px-6"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="success" showIcon>
                        PDF ready
                      </StatusBadge>
                      <span className="ds-tabular inline-flex items-center gap-1 text-xs text-fg-muted">
                        <Calendar className="size-3.5" aria-hidden="true" />
                        Generated {formatDateTime(report.createdAt)}
                      </span>
                    </div>

                    <h2 className="truncate text-sm font-semibold text-fg sm:text-base">
                      {job
                        ? `${job.title}${job.companyName ? ` at ${job.companyName}` : ''}`
                        : `Analysis ${report.analysisId.slice(0, 8)}`}
                    </h2>

                    <div className="ds-tabular flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
                      <span>
                        CV:{' '}
                        <span className="font-medium text-fg-secondary">
                          {resume ? resume.originalFilename : (analysis?.resumeId ?? 'Stored CV')}
                        </span>
                      </span>
                      {analysis && analysis.compatibilityScore !== null ? (
                        <span>
                          Compatibility:{' '}
                          <span className="font-semibold text-fg">
                            {analysis.compatibilityScore}%
                          </span>
                        </span>
                      ) : null}
                      {analysis && analysis.atsScore !== null ? (
                        <span>
                          ATS:{' '}
                          <span className="font-semibold text-fg">{analysis.atsScore}%</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleDownload(report, job?.title, false)}
                      isLoading={isCurrentRow && activeAction === 'download'}
                      disabled={isReportPending}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      Download PDF
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleDownload(report, job?.title, true)}
                      isLoading={isCurrentRow && activeAction === 'regenerate'}
                      disabled={isReportPending}
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      Regenerate
                    </Button>

                    <ButtonLink to={`/analyses/${report.analysisId}`} variant="ghost" size="sm">
                      View analysis
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </ButtonLink>

                    <Button
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => {
                        resetDeleteError()
                        setReportToDelete(report)
                      }}
                      title="Delete report"
                      aria-label="Delete report"
                      className="px-2"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(reportToDelete)}
        title="Delete PDF Report"
        description="Delete this stored PDF report file and record? Your underlying CV analysis and scores remain intact and you can regenerate the PDF anytime."
        confirmLabel="Delete report"
        isPending={isDeleting}
        error={deleteErrorMessage}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          resetDeleteError()
          setReportToDelete(null)
        }}
      />
    </div>
  )
}
