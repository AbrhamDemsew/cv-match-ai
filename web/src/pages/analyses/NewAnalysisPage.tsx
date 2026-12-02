import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, BriefcaseBusiness, FileText, Sparkles } from 'lucide-react'
import { useResumes } from '../../hooks/use-resumes'
import { useJobs } from '../../hooks/use-jobs'
import { useTriggerAnalysis } from '../../hooks/use-analyses'
import { filterEligibleResumes, resolvePreselectedResume } from '../../lib/resume-file'
import { isAmbiguousTriggerError } from '../../lib/data-errors'
import { Button } from '../../components/common/Button'
import { FormAlert } from '../../components/forms/FormAlert'
import { StatusBadge } from '../../components/common/StatusBadge'

export function NewAnalysisPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const prefilledResumeId = searchParams.get('resumeId') ?? ''
  const prefilledJobId = searchParams.get('jobId') ?? ''

  const [selectedJobId, setSelectedJobId] = useState<string>(prefilledJobId)

  const { resumes, isLoading: isLoadingResumes } = useResumes()
  const { jobs, isLoading: isLoadingJobs } = useJobs()
  const { triggerAnalysis, isTriggering, errorMessage, error } = useTriggerAnalysis()

  // Allow CVs with extractionStatus === 'completed' or 'pending' to be selected for analysis
  const eligibleResumes = useMemo(() => filterEligibleResumes(resumes), [resumes])

  // Resolve preselection safely without trusting raw URL parameters
  const preselectedResolution = useMemo(() => {
    if (isLoadingResumes || !prefilledResumeId) {
      return { selectedResumeId: '', ineligibleResume: null }
    }
    return resolvePreselectedResume(resumes, prefilledResumeId)
  }, [isLoadingResumes, prefilledResumeId, resumes])

  const [userSelectedResumeId, setUserSelectedResumeId] = useState<string | null>(null)
  const selectedResumeId = userSelectedResumeId ?? preselectedResolution.selectedResumeId

  const preselectedIneligibleResume = preselectedResolution.ineligibleResume

  // A selected resume MUST be from eligibleResumes (completed or pending extraction)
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
      <div className="flex items-center gap-3">
        <Link
          to="/analyses"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Start New CV Analysis
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Select a candidate CV and target job opportunity to evaluate compatibility.
          </p>
        </div>
      </div>

      {isAmbiguousTriggerError(error) ? (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200 space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="size-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-900 dark:text-amber-100">
                Execution Status Unknown (Network Timeout)
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                The analysis record was created and execution was requested, but network confirmation could not be verified. Background processing may already be running safely on the server.
              </p>
              <div className="pt-2 flex items-center gap-3">
                <Link
                  to={`/analyses/${error.analysisId}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 transition-colors shadow-xs"
                >
                  View Analysis Progress
                </Link>
                <Link
                  to="/analyses"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  All Analyses
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : errorMessage ? (
        <FormAlert tone="error">{errorMessage}</FormAlert>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
          {/* Step 1: Select CV */}
          <div>
            <label
              htmlFor="resume-select"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              1. Select Candidate CV (PDF)
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Choose a CV from your library. Completed CVs are already extracted and eligible. Pending CVs will have PDF text extraction and validation performed automatically during analysis (if extraction fails, analysis will not succeed).
            </p>

            {preselectedIneligibleResume ? (
              <div className="mb-3 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                <div>
                  <p className="font-semibold">Preselected CV cannot be analyzed</p>
                  <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                    "{preselectedIneligibleResume.originalFilename}" currently has an extraction status of{' '}
                    <span className="font-semibold">{preselectedIneligibleResume.extractionStatus ?? 'unknown'}</span>.
                    CVs currently processing or that failed extraction cannot be analyzed. Please select an eligible CV below or upload a new one.
                  </p>
                </div>
              </div>
            ) : null}

            {isLoadingResumes ? (
              <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ) : resumes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-600 dark:text-slate-400">
                No CVs uploaded yet.{' '}
                <Link to="/resumes/new" className="font-semibold text-brand-700 dark:text-brand-400 underline">
                  Upload a CV first
                </Link>
                .
              </div>
            ) : eligibleResumes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 p-4 text-center text-xs text-amber-900 dark:text-amber-200 space-y-2">
                <p className="font-medium">
                  No eligible CVs available for analysis.
                </p>
                <p className="text-amber-700 dark:text-amber-300 text-[11px]">
                  All uploaded CVs ({resumes.length}) are currently processing or failed extraction. Only completed or pending CVs can be evaluated.
                </p>
                <Link to="/resumes/new" className="inline-block font-semibold text-brand-700 dark:text-brand-400 underline">
                  Upload a text-based PDF CV
                </Link>
              </div>
            ) : (
              <select
                id="resume-select"
                value={selectedResume ? selectedResume.id : ''}
                onChange={(e) => setUserSelectedResumeId(e.target.value)}
                disabled={isTriggering}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 shadow-xs focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
              >
                <option value="">Select a CV...</option>
                {eligibleResumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.originalFilename}{' '}
                    {resume.extractionStatus === 'completed'
                      ? `(${resume.pageCount ? `${resume.pageCount} pages` : 'Extracted'})`
                      : '(Pending extraction — will extract during analysis)'}
                  </option>
                ))}
              </select>
            )}

            {selectedResume ? (
              <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                <FileText className="size-4 text-slate-400 dark:text-slate-500" />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {selectedResume.originalFilename}
                </span>
                <span className="text-slate-400 dark:text-slate-600">•</span>
                {selectedResume.extractionStatus === 'completed' ? (
                  <StatusBadge tone="success">
                    {selectedResume.pageCount ? `${selectedResume.pageCount} pages` : 'Extracted'}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Pending extraction</StatusBadge>
                )}
              </div>
            ) : null}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800" />

          {/* Step 2: Select Job */}
          <div>
            <label
              htmlFor="job-select"
              className="block text-sm font-semibold text-slate-800 dark:text-slate-200"
            >
              2. Select Job Opportunity
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Choose the target job posting to score against.
            </p>
            {isLoadingJobs ? (
              <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ) : jobs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-600 dark:text-slate-400">
                No jobs created yet.{' '}
                <Link to="/jobs/new" className="font-semibold text-brand-700 dark:text-brand-400 underline">
                  Create a job posting first
                </Link>
                .
              </div>
            ) : (
              <select
                id="job-select"
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(e.target.value)}
                disabled={isTriggering}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 shadow-xs focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
              >
                <option value="">Select a job posting...</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} {job.companyName ? `at ${job.companyName}` : ''}
                  </option>
                ))}
              </select>
            )}

            {selectedJob ? (
              <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                <BriefcaseBusiness className="size-4 text-slate-400 dark:text-slate-500" />
                <span className="font-medium text-slate-800 dark:text-slate-200">{selectedJob.title}</span>
                {selectedJob.companyName ? (
                  <span className="text-slate-500 dark:text-slate-400">({selectedJob.companyName})</span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex items-center justify-between gap-3">
          <Link to="/analyses">
            <Button variant="ghost" disabled={isTriggering}>
              Cancel
            </Button>
          </Link>
          <Button
            type="submit"
            variant="primary"
            isLoading={isTriggering}
            disabled={!canSubmit}
            className="gap-2"
          >
            <Sparkles className="size-4" />
            {isTriggering ? 'Analyzing CV...' : 'Run Compatibility Analysis'}
          </Button>
        </div>
      </form>
    </div>
  )
}
