import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  BriefcaseBusiness,
  Calendar,
  Download,
  FileText,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useAnalysisDetails, useDeleteAnalysis } from '../../hooks/use-analyses'
import {
  useAnalysisReport,
  useDownloadAnalysisReport,
} from '../../hooks/use-reports'
import { reconstructCategoryScores } from '../../lib/scoring-client'
import { formatDateTime } from '../../utils/format'
import {
  getFunctionErrorMessage,
  resolveAnalysisErrorPresentation,
} from '../../lib/data-errors'
import { ScoreGauge } from '../../components/analyses/ScoreGauge'
import { CategoryBreakdownChart } from '../../components/analyses/CategoryBreakdownChart'
import { AtsReadinessCard } from '../../components/analyses/AtsReadinessCard'
import { RequirementMatchCard } from '../../components/analyses/RequirementMatchCard'
import { RecommendationCard } from '../../components/analyses/RecommendationCard'
import { AnalysisStatusPoller } from '../../components/analyses/AnalysisStatusPoller'
import { StatusBadge } from '../../components/common/StatusBadge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { FormAlert } from '../../components/forms/FormAlert'

type TabType = 'overview' | 'requirements' | 'recommendations'

export function AnalysisDetailPage() {
  const { analysisId } = useParams<{ analysisId: string }>()
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState<TabType>('overview')
  const [matchStatusFilter, setMatchStatusFilter] = useState<string>('all')
  const [recPriorityFilter, setRecPriorityFilter] = useState<string>('all')
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [reportNotice, setReportNotice] = useState<string | null>(null)

  const { details, isLoading, isError, errorMessage, error, refetch } = useAnalysisDetails(analysisId)
  const { deleteAnalysis, isDeleting } = useDeleteAnalysis()
  const { report } = useAnalysisReport(analysisId, details?.analysis.status === 'completed')
  const {
    downloadAnalysisReport,
    activeAction: reportAction,
    isPending: isReportPending,
    isError: isReportError,
    errorMessage: reportErrorMessage,
    resetError: resetReportError,
  } = useDownloadAnalysisReport()

  // Deterministically reconstruct category breakdowns from job requirements and matches
  const breakdown = useMemo(() => {
    const jobReqs = details?.job?.requirements
    const reqMatches = details?.matches
    if (!jobReqs || !reqMatches) {
      return null
    }
    return reconstructCategoryScores(jobReqs, reqMatches)
  }, [details])

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
      </div>
    )
  }

  if (isError || !details) {
    const errorPresentation = resolveAnalysisErrorPresentation(error, errorMessage)
    const isWarning = errorPresentation.tone === 'warning'

    return (
      <div className="mx-auto max-w-xl text-center py-12 space-y-4">
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-full ${
            isWarning ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'
          }`}
        >
          {isWarning ? <AlertTriangle className="size-6" /> : <FileText className="size-6" />}
        </div>
        <h2 className="text-lg font-bold text-slate-900">{errorPresentation.heading}</h2>
        <p className="text-sm text-slate-600">
          {errorMessage || errorPresentation.fallbackMessage}
        </p>
        <div className="pt-2 flex justify-center gap-3">
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
          <Link to="/analyses">
            <Button variant="primary">Back to Analyses</Button>
          </Link>
        </div>
      </div>
    )
  }

  // If still processing, show animated status poller immediately
  if (details.analysis.status === 'processing') {
    return (
      <div className="mx-auto max-w-5xl py-8 space-y-6">
        <div className="flex items-center gap-2">
          <Link
            to="/analyses"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <span className="text-sm font-medium text-slate-500">Back to all analyses</span>
        </div>
        <AnalysisStatusPoller startedAt={details.analysis.createdAt} />
      </div>
    )
  }

  const { analysis, job, resume, matches, recommendations } = details

  // If failed, show error card
  if (analysis.status === 'failed') {
    return (
      <div className="mx-auto max-w-2xl py-8 space-y-6">
        <div className="flex items-center gap-2">
          <Link
            to="/analyses"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <span className="text-sm font-medium text-slate-500">Back to all analyses</span>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-rose-900">Analysis Failed</h2>
          <p className="text-sm text-rose-700">
            {getFunctionErrorMessage(analysis.errorCode)}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link to={`/analyses/new?resumeId=${analysis.resumeId}&jobId=${analysis.jobId}`}>
              <Button variant="primary">Try Again</Button>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!job || !resume) {
    return null
  }

  const handleDelete = async () => {
    try {
      setDeleteError(null)
      await deleteAnalysis(analysis.id)
      navigate('/analyses')
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete analysis record.')
    }
  }

  const handleReportDownload = async (regenerate = false) => {
    setReportNotice(null)
    resetReportError()
    try {
      const outcome = await downloadAnalysisReport({
        analysisId: analysis.id,
        jobTitle: job.title,
        existingReport: report,
        regenerate,
      })
      setReportNotice(
        regenerate
          ? `Regenerated and downloaded ${outcome.filename}.`
          : `Downloaded ${outcome.filename}.`,
      )
    } catch {
      // Error surfaced cleanly via FormAlert below using reportErrorMessage
    }
  }

  // Requirement matches filtering
  const filteredMatches = matches.filter((m) => {
    if (matchStatusFilter === 'all') return true
    return m.status === matchStatusFilter
  })

  // Recommendations filtering
  const filteredRecs = recommendations.filter((r) => {
    if (recPriorityFilter === 'all') return true
    return r.priority === recPriorityFilter
  })

  const matchedCount = matches.filter((m) => m.status === 'matched').length
  const partialCount = matches.filter((m) => m.status === 'partially_matched').length
  const missingCount = matches.filter(
    (m) => m.status === 'not_demonstrated' || m.status === 'explicitly_missing',
  ).length

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              to="/analyses"
              className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <StatusBadge tone="success">Analysis Completed</StatusBadge>
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <Calendar className="size-3.5" />
              {formatDateTime(analysis.createdAt)}
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 pt-1">
            {resume.originalFilename}
          </h1>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <BriefcaseBusiness className="size-4 text-slate-400" />
            <span>Target Job:</span>
            <Link
              to={`/jobs/${job.id}`}
              className="font-semibold text-brand-700 hover:underline"
            >
              {job.title} {job.companyName ? `at ${job.companyName}` : ''}
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={() => void handleReportDownload(false)}
            isLoading={isReportPending && reportAction === 'download'}
            disabled={isReportPending}
            className="gap-1.5 text-xs py-2 px-3"
          >
            <Download className="size-3.5" />
            Download PDF Report
          </Button>
          {report ? (
            <Button
              variant="secondary"
              onClick={() => void handleReportDownload(true)}
              isLoading={isReportPending && reportAction === 'regenerate'}
              disabled={isReportPending}
              className="gap-1.5 text-xs py-2 px-3"
            >
              <RefreshCw className="size-3.5" />
              Regenerate PDF
            </Button>
          ) : null}
          <Button
            variant="danger"
            onClick={() => setIsDeleteDialogOpen(true)}
            className="gap-1.5 text-xs py-2 px-3"
          >
            <Trash2 className="size-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {isReportError && reportErrorMessage ? (
        <FormAlert tone="error" title="PDF report error">
          {reportErrorMessage}
        </FormAlert>
      ) : null}

      {reportNotice ? (
        <FormAlert tone="success" title="PDF report ready">
          {reportNotice}{' '}
          <Link to="/reports" className="font-semibold underline hover:no-underline">
            View saved reports
          </Link>
        </FormAlert>
      ) : null}

      {/* Top Level Score Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Compatibility Score */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <ScoreGauge
            score={analysis.compatibilityScore}
            label="Overall Compatibility"
            subtitle="Deterministic 100-pt scale"
            size="md"
          />
        </div>

        {/* ATS Readiness Score */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <ScoreGauge
            score={analysis.atsScore}
            label="ATS Readiness"
            subtitle="Applicant tracking format"
            size="md"
          />
        </div>

        {/* Coverage Overview */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Requirement Coverage
            </div>
            <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {analysis.requirementCoverage !== null
                ? `${Math.round(analysis.requirementCoverage * 100)}%`
                : '–'}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Proportion of evaluated requirements with verified CV evidence.
            </p>
          </div>

          <div className="mt-4 space-y-1.5 pt-3 border-t border-slate-100 text-xs">
            <div className="flex justify-between">
              <span className="text-emerald-700 font-medium">Fully Matched:</span>
              <span className="font-semibold">{matchedCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700 font-medium">Partially Matched:</span>
              <span className="font-semibold">{partialCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-rose-700 font-medium">Missing / Not Evidenced:</span>
              <span className="font-semibold">{missingCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex space-x-6">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`border-b-2 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'overview'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            }`}
          >
            Overview & Breakdown
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requirements')}
            className={`border-b-2 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'requirements'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            }`}
          >
            Requirement Evidence ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recommendations')}
            className={`border-b-2 py-3 text-sm font-semibold transition-colors ${
              activeTab === 'recommendations'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
            }`}
          >
            Recommendations ({recommendations.length})
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && breakdown ? (
        <div className="space-y-6">
          <CategoryBreakdownChart breakdown={breakdown} />
          <AtsReadinessCard
            atsScore={analysis.atsScore}
            recommendations={recommendations}
          />
        </div>
      ) : null}

      {activeTab === 'requirements' ? (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-slate-500">Filter status:</span>
              {['all', 'matched', 'partially_matched', 'not_demonstrated', 'explicitly_missing'].map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setMatchStatusFilter(status)}
                    className={`rounded-full px-2.5 py-1 font-medium capitalize transition-colors ${
                      matchStatusFilter === status
                        ? 'bg-brand-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {status.replace(/_/g, ' ')}
                  </button>
                ),
              )}
            </div>
            <span className="text-xs text-slate-500">
              Showing {filteredMatches.length} of {matches.length} requirements
            </span>
          </div>

          {/* Cards List */}
          <div className="space-y-3">
            {filteredMatches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No requirement matches found for this filter.
              </div>
            ) : (
              filteredMatches.map((match) => {
                const req = job.requirements.find((r) => r.id === match.requirementId)
                return (
                  <RequirementMatchCard
                    key={match.id}
                    match={match}
                    requirement={req}
                  />
                )
              })
            )}
          </div>
        </div>
      ) : null}

      {activeTab === 'recommendations' ? (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-slate-500">Filter priority:</span>
              {['all', 'high', 'medium', 'low'].map((priority) => (
                <button
                  key={priority}
                  type="button"
                  onClick={() => setRecPriorityFilter(priority)}
                  className={`rounded-full px-2.5 py-1 font-medium capitalize transition-colors ${
                    recPriorityFilter === priority
                      ? 'bg-brand-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {priority}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">
              Showing {filteredRecs.length} of {recommendations.length} recommendations
            </span>
          </div>

          {/* Cards List */}
          <div className="space-y-3">
            {filteredRecs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No recommendations found for this priority.
              </div>
            ) : (
              filteredRecs.map((rec) => (
                <RecommendationCard key={rec.id} recommendation={rec} />
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={isDeleteDialogOpen}
        title="Delete CV Analysis"
        description="Are you sure you want to delete this analysis? This will permanently delete the compatibility score, requirement evidence, and recommendations. This action cannot be undone."
        confirmLabel="Delete Analysis"
        isPending={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </div>
  )
}
