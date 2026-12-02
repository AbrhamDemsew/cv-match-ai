import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Calendar,
  Download,
  FileSearch,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useAnalyses } from '../../hooks/use-analyses'
import { useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import {
  useDeleteReport,
  useDownloadAnalysisReport,
  useReports,
} from '../../hooks/use-reports'
import { useResumes } from '../../hooks/use-resumes'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge } from '../../components/common/StatusBadge'
import { FormAlert } from '../../components/forms/FormAlert'
import { formatDateTime } from '../../utils/format'
import type { Report } from '../../types/data'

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
        title="PDF Reports"
        description="Downloadable compatibility and ATS readiness reports generated from persisted analysis results."
        actions={
          <ButtonLink to="/analyses" variant="secondary" className="gap-2">
            View CV Analyses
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
        <LoadingCards count={3} />
      ) : isError ? (
        <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/50 p-6 text-center">
          <p className="text-sm text-rose-700">{errorMessage || 'Failed to load PDF reports.'}</p>
          <div className="flex justify-center gap-2">
            <Button variant="primary" onClick={() => refetch()}>
              Retry
            </Button>
            <ButtonLink to="/diagnostics" variant="secondary">
              System Check
            </ButtonLink>
          </div>
        </div>
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No PDF reports generated yet"
          description="Open any completed CV analysis and click Download PDF Report to generate and store a private PDF report."
          action={
            <ButtonLink to="/analyses" className="gap-2">
              Open CV Analyses
            </ButtonLink>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-100">
            {reports.map((report) => {
              const analysis = analysisMap.get(report.analysisId)
              const job = analysis ? jobMap.get(analysis.jobId) : undefined
              const resume = analysis ? resumeMap.get(analysis.resumeId) : undefined
              const isCurrentRow = isReportPending && activeAnalysisId === report.analysisId

              return (
                <li
                  key={report.id}
                  className="flex flex-col gap-4 p-5 transition-colors hover:bg-slate-50/60 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone="success">PDF Ready</StatusBadge>
                      <span className="flex items-center gap-1 text-xs text-slate-500">
                        <Calendar className="size-3.5" aria-hidden="true" />
                        Generated {formatDateTime(report.createdAt)}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900">
                      {job
                        ? `${job.title}${job.companyName ? ` at ${job.companyName}` : ''}`
                        : `Analysis ${report.analysisId.slice(0, 8)}`}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        CV:{' '}
                        <span className="font-medium text-slate-800">
                          {resume ? resume.originalFilename : analysis?.resumeId ?? 'Stored CV'}
                        </span>
                      </span>
                      {analysis && analysis.compatibilityScore !== null ? (
                        <span>
                          Compatibility:{' '}
                          <span className="font-semibold text-slate-900">
                            {analysis.compatibilityScore}%
                          </span>
                        </span>
                      ) : null}
                      {analysis && analysis.atsScore !== null ? (
                        <span>
                          ATS Score:{' '}
                          <span className="font-semibold text-slate-900">
                            {analysis.atsScore}%
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      onClick={() => void handleDownload(report, job?.title, false)}
                      isLoading={isCurrentRow && activeAction === 'download'}
                      disabled={isReportPending}
                      className="gap-1.5 px-3 py-2 text-xs"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      Download PDF
                    </Button>

                    <Button
                      variant="secondary"
                      onClick={() => void handleDownload(report, job?.title, true)}
                      isLoading={isCurrentRow && activeAction === 'regenerate'}
                      disabled={isReportPending}
                      className="gap-1.5 px-3 py-2 text-xs"
                    >
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                      Regenerate
                    </Button>

                    <Link
                      to={`/analyses/${report.analysisId}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      View Analysis
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        resetDeleteError()
                        setReportToDelete(report)
                      }}
                      className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      title="Delete Report"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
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
        confirmLabel="Delete Report"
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
