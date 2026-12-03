import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BriefcaseBusiness,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Info,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnalysisStatusPoller } from '../../components/analyses/AnalysisStatusPoller'
import { AtsReadinessCard } from '../../components/analyses/AtsReadinessCard'
import { CategoryBreakdownChart } from '../../components/analyses/CategoryBreakdownChart'
import { RecommendationCard } from '../../components/analyses/RecommendationCard'
import { RequirementMatchCard } from '../../components/analyses/RequirementMatchCard'
import { ScoreGauge } from '../../components/analyses/ScoreGauge'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge } from '../../components/common/StatusBadge'
import { FormAlert } from '../../components/forms/FormAlert'
import { useAnalysisDetails, useDeleteAnalysis } from '../../hooks/use-analyses'
import { usePageTitle } from '../../hooks/use-page-title'
import {
  useAnalysisReport,
  useDownloadAnalysisReport,
} from '../../hooks/use-reports'
import {
  getFunctionErrorMessage,
  resolveAnalysisErrorPresentation,
} from '../../lib/data-errors'
import { reconstructCategoryScores } from '../../lib/scoring-client'
import { formatDateTime } from '../../utils/format'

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

  const { details, isLoading, isError, errorMessage, error, refetch } =
    useAnalysisDetails(analysisId)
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

  usePageTitle(
    details?.resume?.originalFilename
      ? `${details.resume.originalFilename} · Analysis`
      : 'Analysis results',
  )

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
        <div className="h-10 w-64 animate-pulse rounded-[var(--radius-control)] bg-surface-subtle" />
        <LoadingCards count={3} label="Loading analysis details" />
      </div>
    )
  }

  if (isError || !details) {
    const errorPresentation = resolveAnalysisErrorPresentation(error, errorMessage)
    const isWarning = errorPresentation.tone === 'warning'

    return (
      <div className="ds-card mx-auto max-w-xl space-y-4 p-8 text-center">
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-full border ${
            isWarning
              ? 'border-status-warning-border bg-status-warning-soft text-status-warning'
              : 'border-status-danger-border bg-status-danger-soft text-status-danger'
          }`}
        >
          {isWarning ? (
            <AlertTriangle className="size-6" aria-hidden="true" />
          ) : (
            <FileText className="size-6" aria-hidden="true" />
          )}
        </div>
        <h1 className="text-lg font-semibold text-fg">{errorPresentation.heading}</h1>
        <p className="text-sm leading-6 text-fg-muted">
          {errorMessage || errorPresentation.fallbackMessage}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
          <ButtonLink to="/analyses">Back to analyses</ButtonLink>
        </div>
      </div>
    )
  }

  if (details.analysis.status === 'processing') {
    return (
      <div className="mx-auto max-w-5xl space-y-6 py-2">
        <div>
          <ButtonLink to="/analyses" variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to all analyses
          </ButtonLink>
        </div>
        <AnalysisStatusPoller startedAt={details.analysis.createdAt} />
      </div>
    )
  }

  const { analysis, job, resume, matches, recommendations } = details

  if (analysis.status === 'failed') {
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-2">
        <div>
          <ButtonLink to="/analyses" variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to all analyses
          </ButtonLink>
        </div>
        <div className="space-y-4 rounded-[var(--radius-card)] border border-status-danger-border bg-status-danger-soft p-6 text-center sm:p-8">
          <div className="mx-auto flex size-11 items-center justify-center rounded-full border border-status-danger-border bg-surface text-status-danger">
            <AlertCircle className="size-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-status-danger">Analysis failed</h1>
          <p className="text-sm leading-6 text-fg-secondary">
            {getFunctionErrorMessage(analysis.errorCode)}
          </p>
          <div className="flex justify-center pt-1">
            <ButtonLink to={`/analyses/new?resumeId=${analysis.resumeId}&jobId=${analysis.jobId}`}>
              Try again
            </ButtonLink>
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : null
      setDeleteError(msg || 'Failed to delete analysis record.')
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

  const filteredMatches = matches.filter((m) => {
    if (matchStatusFilter === 'all') return true
    return m.status === matchStatusFilter
  })

  const filteredRecs = recommendations.filter((r) => {
    if (recPriorityFilter === 'all') return true
    return r.priority === recPriorityFilter
  })

  const matchedCount = matches.filter((m) => m.status === 'matched').length
  const partialCount = matches.filter((m) => m.status === 'partially_matched').length
  const missingCount = matches.filter(
    (m) => m.status === 'not_demonstrated' || m.status === 'explicitly_missing',
  ).length
  const totalEvaluated = matches.length
  const matchedPct = totalEvaluated > 0 ? (matchedCount / totalEvaluated) * 100 : 0
  const partialPct = totalEvaluated > 0 ? (partialCount / totalEvaluated) * 100 : 0
  const missingPct = totalEvaluated > 0 ? (missingCount / totalEvaluated) * 100 : 0

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <PageHeader
        breadcrumbs={[
          { label: 'CV analyses', to: '/analyses' },
          { label: resume.originalFilename },
        ]}
        title={resume.originalFilename}
        description={`Evaluated against ${job.title}${job.companyName ? ` at ${job.companyName}` : ''}`}
        actions={
          <>
            <ButtonLink to="/analyses" variant="ghost" size="sm">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </ButtonLink>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleReportDownload(false)}
              isLoading={isReportPending && reportAction === 'download'}
              disabled={isReportPending}
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download PDF report
            </Button>
            {report ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleReportDownload(true)}
                isLoading={isReportPending && reportAction === 'regenerate'}
                disabled={isReportPending}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Regenerate PDF
              </Button>
            ) : null}
            <Button
              variant="danger-ghost"
              size="sm"
              onClick={() => setIsDeleteDialogOpen(true)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Delete
            </Button>
          </>
        }
      />

      {/* Metadata Strip */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-fg-muted">
        <StatusBadge tone="success" showIcon>
          Analysis completed
        </StatusBadge>
        <span className="ds-tabular inline-flex items-center gap-1.5">
          <Calendar className="size-3.5" aria-hidden="true" />
          {formatDateTime(analysis.createdAt)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <BriefcaseBusiness className="size-3.5" aria-hidden="true" />
          Role:{' '}
          <Link to={`/jobs/${job.id}`} className="font-semibold text-accent-fg hover:underline">
            {job.title}
            {job.companyName ? ` · ${job.companyName}` : ''}
          </Link>
        </span>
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

      {/* Top Level Score Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="ds-card flex flex-col items-center justify-center p-5">
          <ScoreGauge
            score={analysis.compatibilityScore}
            label="Overall Compatibility"
            subtitle="Deterministic 100-pt evidence score"
            size="md"
          />
        </div>

        <div className="ds-card flex flex-col items-center justify-center p-5">
          <ScoreGauge
            score={analysis.atsScore}
            label="ATS Readiness"
            subtitle="Document structure & parsing"
            size="md"
          />
        </div>

        <div className="ds-card flex flex-col justify-between p-5">
          <div>
            <div className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
              Requirement Coverage
            </div>
            <div className="ds-tabular mt-2 text-3xl font-bold tracking-tight text-fg">
              {analysis.requirementCoverage !== null
                ? `${Math.round(analysis.requirementCoverage * 100)}%`
                : '–'}
            </div>
            <p className="mt-1 text-xs leading-5 text-fg-muted">
              Evaluated requirements with direct CV evidence.
            </p>
          </div>

          {totalEvaluated > 0 ? (
            <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="h-full bg-status-success-solid"
                style={{ width: `${matchedPct}%` }}
                title={`Matched: ${matchedCount}`}
              />
              <div
                className="h-full bg-status-warning-solid"
                style={{ width: `${partialPct}%` }}
                title={`Partially matched: ${partialCount}`}
              />
              <div
                className="h-full bg-status-danger-solid"
                style={{ width: `${missingPct}%` }}
                title={`Missing / not evidenced: ${missingCount}`}
              />
            </div>
          ) : null}

          <div className="ds-tabular mt-3 space-y-1.5 border-t border-border-subtle pt-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-status-success">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Demonstrated
              </span>
              <span className="font-semibold text-fg">{matchedCount}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-status-warning">
                <AlertTriangle className="size-3.5" aria-hidden="true" />
                Partial match
              </span>
              <span className="font-semibold text-fg">{partialCount}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-status-danger">
                <AlertCircle className="size-3.5" aria-hidden="true" />
                Not evidenced / missing
              </span>
              <span className="font-semibold text-fg">{missingCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Interpretive Guardrail */}
      <p className="flex items-start gap-2 rounded-[var(--radius-control)] border border-border bg-surface-subtle px-3.5 py-2.5 text-xs leading-5 text-fg-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-accent-fg" aria-hidden="true" />
        <span>
          Compatibility scores measure documented CV alignment against stated job requirements.
          They are designed to surface gaps and evidence — not to estimate hiring probability.
        </span>
      </p>

      {/* Navigation Tabs */}
      <div className="border-b border-border">
        <div
          role="tablist"
          aria-label="Analysis sections"
          className="-mb-px flex gap-6 overflow-x-auto"
        >
          <button
            id="tab-overview"
            role="tab"
            type="button"
            aria-selected={activeTab === 'overview'}
            aria-controls="panel-overview"
            onClick={() => setActiveTab('overview')}
            className={`shrink-0 cursor-pointer border-b-2 py-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-focus ${
              activeTab === 'overview'
                ? 'border-accent text-accent-fg'
                : 'border-transparent text-fg-muted hover:border-border-hover hover:text-fg'
            }`}
          >
            Overview &amp; breakdown
          </button>
          <button
            id="tab-requirements"
            role="tab"
            type="button"
            aria-selected={activeTab === 'requirements'}
            aria-controls="panel-requirements"
            onClick={() => setActiveTab('requirements')}
            className={`ds-tabular shrink-0 cursor-pointer border-b-2 py-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-focus ${
              activeTab === 'requirements'
                ? 'border-accent text-accent-fg'
                : 'border-transparent text-fg-muted hover:border-border-hover hover:text-fg'
            }`}
          >
            Requirement evidence ({matches.length})
          </button>
          <button
            id="tab-recommendations"
            role="tab"
            type="button"
            aria-selected={activeTab === 'recommendations'}
            aria-controls="panel-recommendations"
            onClick={() => setActiveTab('recommendations')}
            className={`ds-tabular shrink-0 cursor-pointer border-b-2 py-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-focus ${
              activeTab === 'recommendations'
                ? 'border-accent text-accent-fg'
                : 'border-transparent text-fg-muted hover:border-border-hover hover:text-fg'
            }`}
          >
            Recommendations ({recommendations.length})
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && breakdown ? (
        <div
          id="panel-overview"
          role="tabpanel"
          aria-labelledby="tab-overview"
          className="space-y-6"
        >
          <CategoryBreakdownChart breakdown={breakdown} />
          <AtsReadinessCard atsScore={analysis.atsScore} recommendations={recommendations} />
        </div>
      ) : null}

      {activeTab === 'requirements' ? (
        <div
          id="panel-requirements"
          role="tabpanel"
          aria-labelledby="tab-requirements"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 font-medium text-fg-muted">Filter status:</span>
              {['all', 'matched', 'partially_matched', 'not_demonstrated', 'explicitly_missing'].map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={matchStatusFilter === status}
                    onClick={() => setMatchStatusFilter(status)}
                    className={`cursor-pointer rounded-full border px-3 py-1 font-medium capitalize transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-focus ${
                      matchStatusFilter === status
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-border bg-surface-subtle text-fg-secondary hover:bg-hover hover:text-fg'
                    }`}
                  >
                    {status.replace(/_/g, ' ')}
                  </button>
                ),
              )}
            </div>
            <span className="ds-tabular text-xs text-fg-muted">
              Showing {filteredMatches.length} of {matches.length} requirements
            </span>
          </div>

          <div className="space-y-3">
            {filteredMatches.length === 0 ? (
              <div className="rounded-[var(--radius-card)] border border-dashed border-border-control bg-surface p-8 text-center text-sm text-fg-muted">
                No requirement matches found for this filter.
              </div>
            ) : (
              filteredMatches.map((match) => {
                const req = job.requirements.find((r) => r.id === match.requirementId)
                return <RequirementMatchCard key={match.id} match={match} requirement={req} />
              })
            )}
          </div>
        </div>
      ) : null}

      {activeTab === 'recommendations' ? (
        <div
          id="panel-recommendations"
          role="tabpanel"
          aria-labelledby="tab-recommendations"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 font-medium text-fg-muted">Filter priority:</span>
              {['all', 'high', 'medium', 'low'].map((priority) => (
                <button
                  key={priority}
                  type="button"
                  aria-pressed={recPriorityFilter === priority}
                  onClick={() => setRecPriorityFilter(priority)}
                  className={`cursor-pointer rounded-full border px-3 py-1 font-medium capitalize transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-focus ${
                    recPriorityFilter === priority
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-border bg-surface-subtle text-fg-secondary hover:bg-hover hover:text-fg'
                  }`}
                >
                  {priority}
                </button>
              ))}
            </div>
            <span className="ds-tabular text-xs text-fg-muted">
              Showing {filteredRecs.length} of {recommendations.length} recommendations
            </span>
          </div>

          <div className="space-y-3">
            {filteredRecs.length === 0 ? (
              <div className="rounded-[var(--radius-card)] border border-dashed border-border-control bg-surface p-8 text-center text-sm text-fg-muted">
                No recommendations found for this priority.
              </div>
            ) : (
              filteredRecs.map((rec) => <RecommendationCard key={rec.id} recommendation={rec} />)
            )}
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={isDeleteDialogOpen}
        title="Delete CV Analysis"
        description="Are you sure you want to delete this analysis? This will permanently delete the compatibility score, requirement evidence, and recommendations. This action cannot be undone."
        confirmLabel="Delete analysis"
        isPending={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </div>
  )
}
