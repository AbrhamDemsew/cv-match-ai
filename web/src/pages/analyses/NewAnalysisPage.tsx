import { AlertTriangle, ArrowLeft, BriefcaseBusiness, ChevronDown, FileText, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge } from '../../components/common/StatusBadge'
import { FormAlert } from '../../components/forms/FormAlert'
import { useTriggerAnalysis } from '../../hooks/use-analyses'
import { useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import { useResumes } from '../../hooks/use-resumes'
import { isAmbiguousTriggerError } from '../../lib/data-errors'
import { filterEligibleResumes, resolvePreselectedResume } from '../../lib/resume-file'

export function NewAnalysisPage() {
  usePageTitle('New CV analysis')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const prefilledResumeId = searchParams.get('resumeId') ?? ''
  const prefilledJobId = searchParams.get('jobId') ?? ''

  const [selectedJobId, setSelectedJobId] = useState<string>(prefilledJobId)

  const { resumes, isLoading: isLoadingResumes } = useResumes()
  const { jobs, isLoading: isLoadingJobs } = useJobs()
  const { triggerAnalysis, isTriggering, errorMessage, error } = useTriggerAnalysis()

  const eligibleResumes = useMemo(() => filterEligibleResumes(resumes), [resumes])

  const preselectedResolution = useMemo(() => {
    if (isLoadingResumes || !prefilledResumeId) {
      return { selectedResumeId: '', ineligibleResume: null }
    }
    return resolvePreselectedResume(resumes, prefilledResumeId)
  }, [isLoadingResumes, prefilledResumeId, resumes])

  const [userSelectedResumeId, setUserSelectedResumeId] = useState<string | null>(null)
  const selectedResumeId = userSelectedResumeId ?? preselectedResolution.selectedResumeId
  const preselectedIneligibleResume = preselectedResolution.ineligibleResume

  const selectedResume = eligibleResumes.find((r) => r.id === selectedResumeId)
  const selectedJob = jobs.find((j) => j.id === selectedJobId)

  const canSubmit = Boolean(selectedResume && selectedJob && !isTriggering)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit || !selectedResume || !selectedJob) return

    try {
      const newAnalysisId = await triggerAnalysis({
        resumeId: selectedResume.id,
        jobId: selectedJob.id,
      })
      navigate(`/analyses/${newAnalysisId}`)
    } catch {
      // Handled by mutation error state
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'CV analyses', to: '/analyses' },
          { label: 'New analysis' },
        ]}
        eyebrow="Evaluations"
        title="Start new CV analysis"
        description="Select a candidate CV and target job opportunity to evaluate evidence-based compatibility and ATS readiness."
        actions={
          <ButtonLink to="/analyses" variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to analyses
          </ButtonLink>
        }
      />

      {isAmbiguousTriggerError(error) ? (
        <div className="space-y-2 rounded-[var(--radius-card)] border border-status-warning-border bg-status-warning-soft p-4 text-sm text-status-warning">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <p className="font-semibold">Execution status unknown (network timeout)</p>
              <p className="text-xs leading-5 text-fg-secondary">
                The analysis record was created and execution was requested, but network confirmation
                could not be verified. Background processing may already be running safely on the
                server.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <ButtonLink to={`/analyses/${error.analysisId}`} size="sm">
                  View analysis progress
                </ButtonLink>
                <ButtonLink to="/analyses" variant="secondary" size="sm">
                  All analyses
                </ButtonLink>
              </div>
            </div>
          </div>
        </div>
      ) : errorMessage ? (
        <FormAlert tone="error">{errorMessage}</FormAlert>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="ds-card divide-y divide-border-subtle">
          {/* Step 1: Select CV */}
          <div className="space-y-3 p-6">
            <div>
              <label htmlFor="resume-select" className="block text-sm font-semibold text-fg">
                1. Select candidate CV (PDF)
              </label>
              <p className="mt-1 text-xs leading-5 text-fg-muted">
                Completed CVs use extracted text immediately. Pending CVs will extract and validate
                PDF text automatically during analysis.
              </p>
            </div>

            {preselectedIneligibleResume ? (
              <FormAlert tone="warning" title="Preselected CV cannot be analyzed">
                &ldquo;{preselectedIneligibleResume.originalFilename}&rdquo; currently has an
                extraction status of{' '}
                <strong className="font-semibold">
                  {preselectedIneligibleResume.extractionStatus ?? 'unknown'}
                </strong>
                . Please choose an eligible CV below or upload a new text-based PDF.
              </FormAlert>
            ) : null}

            {isLoadingResumes ? (
              <div className="h-10 animate-pulse rounded-[var(--radius-control)] bg-surface-subtle" />
            ) : resumes.length === 0 ? (
              <div className="rounded-[var(--radius-control)] border border-dashed border-border-control bg-surface-subtle p-4 text-center text-xs text-fg-muted">
                No CVs uploaded yet.{' '}
                <Link to="/resumes/new" className="font-semibold text-accent-fg underline">
                  Upload a CV first
                </Link>
                .
              </div>
            ) : eligibleResumes.length === 0 ? (
              <div className="space-y-2 rounded-[var(--radius-control)] border border-dashed border-status-warning-border bg-status-warning-soft p-4 text-center text-xs text-status-warning">
                <p className="font-medium">No eligible CVs available for analysis.</p>
                <p className="leading-5 text-fg-secondary">
                  All uploaded CVs ({resumes.length}) are currently processing or failed extraction.
                </p>
                <Link to="/resumes/new" className="inline-block font-semibold text-accent-fg underline">
                  Upload a text-based PDF CV
                </Link>
              </div>
            ) : (
              <div className="relative">
                <select
                  id="resume-select"
                  value={selectedResume ? selectedResume.id : ''}
                  onChange={(e) => setUserSelectedResumeId(e.target.value)}
                  disabled={isTriggering}
                  className="block h-10 w-full appearance-none rounded-[var(--radius-control)] border border-border-control bg-input pr-10 pl-3.5 text-sm text-fg shadow-surface transition-colors duration-150 hover:border-border-hover focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <option value="">Select a CV...</option>
                  {eligibleResumes.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.originalFilename}{' '}
                      {resume.extractionStatus === 'completed'
                        ? `(${resume.pageCount ? `${resume.pageCount} pages` : 'Extracted'})`
                        : '(Pending extraction — extracts during analysis)'}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted"
                  aria-hidden="true"
                />
              </div>
            )}

            {selectedResume ? (
              <div className="ds-well flex flex-wrap items-center gap-2 p-3 text-xs text-fg-muted">
                <FileText className="size-4 text-fg-muted" aria-hidden="true" />
                <span className="font-semibold text-fg">{selectedResume.originalFilename}</span>
                <span aria-hidden="true">·</span>
                {selectedResume.extractionStatus === 'completed' ? (
                  <StatusBadge tone="success" showIcon>
                    {selectedResume.pageCount ? `${selectedResume.pageCount} pages` : 'Extracted'}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Pending extraction</StatusBadge>
                )}
              </div>
            ) : null}
          </div>

          {/* Step 2: Select Job */}
          <div className="space-y-3 p-6">
            <div>
              <label htmlFor="job-select" className="block text-sm font-semibold text-fg">
                2. Select job opportunity
              </label>
              <p className="mt-1 text-xs leading-5 text-fg-muted">
                Choose the target role and saved requirements to score against.
              </p>
            </div>

            {isLoadingJobs ? (
              <div className="h-10 animate-pulse rounded-[var(--radius-control)] bg-surface-subtle" />
            ) : jobs.length === 0 ? (
              <div className="rounded-[var(--radius-control)] border border-dashed border-border-control bg-surface-subtle p-4 text-center text-xs text-fg-muted">
                No jobs created yet.{' '}
                <Link to="/jobs/new" className="font-semibold text-accent-fg underline">
                  Create a job posting first
                </Link>
                .
              </div>
            ) : (
              <div className="relative">
                <select
                  id="job-select"
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  disabled={isTriggering}
                  className="block h-10 w-full appearance-none rounded-[var(--radius-control)] border border-border-control bg-input pr-10 pl-3.5 text-sm text-fg shadow-surface transition-colors duration-150 hover:border-border-hover focus:border-focus focus:ring-2 focus:ring-focus/25 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <option value="">Select a job posting...</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} {job.companyName ? `at ${job.companyName}` : ''}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted"
                  aria-hidden="true"
                />
              </div>
            )}

            {selectedJob ? (
              <div className="ds-well flex flex-wrap items-center gap-2 p-3 text-xs text-fg-muted">
                <BriefcaseBusiness className="size-4 text-fg-muted" aria-hidden="true" />
                <span className="font-semibold text-fg">{selectedJob.title}</span>
                {selectedJob.companyName ? <span>({selectedJob.companyName})</span> : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ButtonLink to="/analyses" variant="ghost">
            Cancel
          </ButtonLink>
          <Button type="submit" variant="primary" isLoading={isTriggering} disabled={!canSubmit}>
            <Sparkles className="size-4" aria-hidden="true" />
            {isTriggering ? 'Analyzing CV…' : 'Run compatibility analysis'}
          </Button>
        </div>
      </form>
    </div>
  )
}
