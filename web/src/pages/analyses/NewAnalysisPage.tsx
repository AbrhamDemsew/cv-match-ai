import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, BriefcaseBusiness, FileText, Sparkles } from 'lucide-react'
import { useResumes } from '../../hooks/use-resumes'
import { useJobs } from '../../hooks/use-jobs'
import { useTriggerAnalysis } from '../../hooks/use-analyses'
import { filterEligibleResumes } from '../../lib/resume-file'
import { Button } from '../../components/common/Button'
import { FormAlert } from '../../components/forms/FormAlert'
import { StatusBadge } from '../../components/common/StatusBadge'

export function NewAnalysisPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const prefilledResumeId = searchParams.get('resumeId') ?? ''
  const prefilledJobId = searchParams.get('jobId') ?? ''

  const [selectedResumeId, setSelectedResumeId] = useState<string>(prefilledResumeId)
  const [selectedJobId, setSelectedJobId] = useState<string>(prefilledJobId)

  const { resumes, isLoading: isLoadingResumes } = useResumes()
  const { jobs, isLoading: isLoadingJobs } = useJobs()
  const { triggerAnalysis, isTriggering, errorMessage } = useTriggerAnalysis()

  // Only allow CVs with extractionStatus === 'completed' to be selected for analysis
  const eligibleResumes = useMemo(() => filterEligibleResumes(resumes), [resumes])

  // Verify whether the prefilled resume (if any) is ineligible
  const preselectedIneligibleResume = useMemo(() => {
    if (!prefilledResumeId || isLoadingResumes) return null
    return (
      resumes.find((r) => r.id === prefilledResumeId && r.extractionStatus !== 'completed') ?? null
    )
  }, [prefilledResumeId, resumes, isLoadingResumes])

  // A selected resume MUST be from eligibleResumes (completed extraction)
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
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Start New CV Analysis
          </h1>
          <p className="text-sm text-slate-500">
            Select a candidate CV and target job opportunity to evaluate compatibility.
          </p>
        </div>
      </div>

      {errorMessage ? <FormAlert tone="error">{errorMessage}</FormAlert> : null}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
          {/* Step 1: Select CV */}
          <div>
            <label
              htmlFor="resume-select"
              className="block text-sm font-semibold text-slate-800"
            >
              1. Select Candidate CV (PDF)
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Choose an extracted CV from your library. Only CVs with completed text extraction are eligible.
            </p>

            {preselectedIneligibleResume ? (
              <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-semibold">Preselected CV is not ready for analysis</p>
                  <p className="mt-0.5 text-amber-800">
                    "{preselectedIneligibleResume.originalFilename}" is currently{' '}
                    <span className="font-semibold">{preselectedIneligibleResume.extractionStatus}</span>.
                    CVs must have text extraction completed before analysis can run. Please select an eligible CV below or upload a new one.
                  </p>
                </div>
              </div>
            ) : null}

            {isLoadingResumes ? (
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            ) : resumes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-600">
                No CVs uploaded yet.{' '}
                <Link to="/resumes/new" className="font-semibold text-brand-700 underline">
                  Upload a CV first
                </Link>
                .
              </div>
            ) : eligibleResumes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/50 p-4 text-center text-xs text-amber-900 space-y-2">
                <p className="font-medium">
                  No eligible CVs available for analysis.
                </p>
                <p className="text-amber-700 text-[11px]">
                  All uploaded CVs ({resumes.length}) are currently pending, processing, or failed extraction. Only CVs with completed text extraction can be evaluated.
                </p>
                <Link to="/resumes/new" className="inline-block font-semibold text-brand-700 underline">
                  Upload a text-based PDF CV
                </Link>
              </div>
            ) : (
              <select
                id="resume-select"
                value={selectedResume ? selectedResume.id : ''}
                onChange={(e) => setSelectedResumeId(e.target.value)}
                disabled={isTriggering}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
              >
                <option value="">Select an extracted CV...</option>
                {eligibleResumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.originalFilename} ({resume.pageCount ? `${resume.pageCount} pages` : 'Extracted'})
                  </option>
                ))}
              </select>
            )}

            {selectedResume ? (
              <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <FileText className="size-4 text-slate-400" />
                <span className="font-medium text-slate-800">
                  {selectedResume.originalFilename}
                </span>
                <span className="text-slate-400">•</span>
                <StatusBadge tone="success">Extracted</StatusBadge>
              </div>
            ) : null}
          </div>

          <div className="border-t border-slate-100" />

          {/* Step 2: Select Job */}
          <div>
            <label
              htmlFor="job-select"
              className="block text-sm font-semibold text-slate-800"
            >
              2. Select Job Opportunity
            </label>
            <p className="text-xs text-slate-500 mb-2">
              Choose the target job posting to score against.
            </p>
            {isLoadingJobs ? (
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            ) : jobs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-600">
                No jobs created yet.{' '}
                <Link to="/jobs/new" className="font-semibold text-brand-700 underline">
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:opacity-50"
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
              <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <BriefcaseBusiness className="size-4 text-slate-400" />
                <span className="font-medium text-slate-800">{selectedJob.title}</span>
                {selectedJob.companyName ? (
                  <span className="text-slate-500">({selectedJob.companyName})</span>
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
