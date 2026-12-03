import {
  ArrowRight,
  BarChart3,
  BriefcaseBusiness,
  FileSearch,
  FileText,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ButtonLink } from '../../components/common/ButtonLink'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge, type StatusTone } from '../../components/common/StatusBadge'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { FormAlert } from '../../components/forms/FormAlert'
import { useAnalyses } from '../../hooks/use-analyses'
import { useAuth } from '../../hooks/use-auth'
import { useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import { useProfile } from '../../hooks/use-profile'
import { useResumes } from '../../hooks/use-resumes'
import { DATA_LIST_LIMIT } from '../../lib/data-constants'
import { environment } from '../../lib/env'
import { formatDateTime } from '../../utils/format'
import { getInitials } from '../../utils/user'

function analysisStatusTone(status: string): StatusTone {
  switch (status) {
    case 'completed':
      return 'success'
    case 'failed':
      return 'danger'
    default:
      return 'warning'
  }
}

export function DashboardPage() {
  usePageTitle('Dashboard')

  const { user } = useAuth()
  const {
    profile,
    isLoading: profileLoading,
    isError: profileError,
    errorMessage: profileErrorMessage,
  } = useProfile()
  const {
    resumes,
    isLoading: resumesLoading,
    isError: resumesError,
    errorMessage: resumesErrorMessage,
  } = useResumes()
  const {
    jobs,
    isLoading: jobsLoading,
    isError: jobsError,
    errorMessage: jobsErrorMessage,
  } = useJobs()
  const {
    analyses,
    isLoading: analysesLoading,
    isError: analysesError,
    errorMessage: analysesErrorMessage,
  } = useAnalyses()

  const displayName = profile?.displayName || user?.name.trim() || user?.email || 'there'
  const firstName = displayName.split(/\s+/)[0] || 'there'

  const resumeCount = !environment.isDataConfigured
    ? '—'
    : resumesLoading
      ? '…'
      : resumesError
        ? '—'
        : resumes.length >= DATA_LIST_LIMIT
          ? `${DATA_LIST_LIMIT}+`
          : String(resumes.length)
  const jobCount = !environment.isDataConfigured
    ? '—'
    : jobsLoading
      ? '…'
      : jobsError
        ? '—'
        : jobs.length >= DATA_LIST_LIMIT
          ? `${DATA_LIST_LIMIT}+`
          : String(jobs.length)
  const analysisCount = !environment.isDataConfigured
    ? '—'
    : analysesLoading
      ? '…'
      : analysesError
        ? '—'
        : analyses.length >= DATA_LIST_LIMIT
          ? `${DATA_LIST_LIMIT}+`
          : String(analyses.length)

  const workspaceError = profileError
    ? profileErrorMessage
    : resumesError
      ? resumesErrorMessage
      : jobsError
        ? jobsErrorMessage
        : analysesError
          ? analysesErrorMessage
          : null

  const profileStatus = !environment.isDataConfigured
    ? 'Not configured'
    : profileError
      ? 'Unavailable'
      : profileLoading
        ? 'Loading…'
        : profile
          ? 'Saved'
          : 'Not created'

  const resumeMap = new Map(resumes.map((r) => [r.id, r]))
  const jobMap = new Map(jobs.map((j) => [j.id, j]))
  const recentAnalyses = analyses.slice(0, 4)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workspace overview"
        title={`Welcome back, ${firstName}.`}
        description="Manage your private CV library, structure role requirements, and review evidence-based compatibility analyses."
        actions={
          <>
            <ButtonLink to="/analyses/new">
              <Sparkles className="size-4" aria-hidden="true" />
              Run analysis
            </ButtonLink>
            <ButtonLink to="/resumes/new" variant="secondary">
              <UploadCloud className="size-4" aria-hidden="true" />
              Upload CV
            </ButtonLink>
            <ButtonLink to="/jobs/new" variant="secondary">
              <Plus className="size-4" aria-hidden="true" />
              Add job
            </ButtonLink>
          </>
        }
      />

      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

      {environment.isDataConfigured && workspaceError ? (
        <FormAlert tone="error" title="Some workspace data could not be loaded">
          {workspaceError} Open the relevant workspace page to retry.
        </FormAlert>
      ) : null}

      {/* Summary Bar */}
      <section aria-labelledby="workspace-summary-heading">
        <h2 id="workspace-summary-heading" className="sr-only">
          Workspace summary
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Link
            to="/resumes"
            className="group ds-card-interactive flex flex-col justify-between p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-9 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
                <FileText className="size-4.5" aria-hidden="true" />
              </span>
              <span className="ds-tabular text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                {resumeCount}
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <span className="text-sm font-semibold text-fg">Private CVs</span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted transition-colors group-hover:text-accent-fg">
                Library
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>
          </Link>

          <Link
            to="/jobs"
            className="group ds-card-interactive flex flex-col justify-between p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-9 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
                <BriefcaseBusiness className="size-4.5" aria-hidden="true" />
              </span>
              <span className="ds-tabular text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                {jobCount}
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <span className="text-sm font-semibold text-fg">Saved jobs</span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted transition-colors group-hover:text-accent-fg">
                Opportunities
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>
          </Link>

          <Link
            to="/analyses"
            className="group ds-card-interactive flex flex-col justify-between p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-9 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
                <BarChart3 className="size-4.5" aria-hidden="true" />
              </span>
              <span className="ds-tabular text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
                {analysisCount}
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
              <span className="text-sm font-semibold text-fg">CV analyses</span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-fg-muted transition-colors group-hover:text-accent-fg">
                History
                <ArrowRight
                  className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>
          </Link>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.85fr)]">
        {/* Main Column */}
        <div className="space-y-6">
          <section aria-labelledby="recent-analyses-heading" className="ds-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
              <div>
                <h2 id="recent-analyses-heading" className="text-base font-semibold text-fg">
                  Recent analyses
                </h2>
                <p className="mt-0.5 text-xs text-fg-muted">
                  Latest compatibility evaluations from your account history.
                </p>
              </div>
              <ButtonLink to="/analyses" variant="ghost" size="sm">
                View all
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </ButtonLink>
            </div>

            {analysesLoading ? (
              <div className="space-y-3 p-5 sm:p-6" aria-busy="true">
                {Array.from({ length: 3 }, (_, idx) => (
                  <div
                    key={idx}
                    className="h-12 animate-pulse rounded-[var(--radius-control)] bg-surface-subtle"
                  />
                ))}
              </div>
            ) : recentAnalyses.length === 0 ? (
              <div className="px-5 py-10 text-center sm:px-6">
                <p className="text-sm font-medium text-fg">No analyses run yet</p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-fg-muted">
                  Select a CV and a saved job description to evaluate requirement evidence, ATS
                  readiness, and category scores.
                </p>
                <div className="mt-4">
                  <ButtonLink to="/analyses/new" size="sm">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    Start first analysis
                  </ButtonLink>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {recentAnalyses.map((analysis) => {
                  const resume = resumeMap.get(analysis.resumeId)
                  const job = jobMap.get(analysis.jobId)

                  return (
                    <li key={analysis.id}>
                      <Link
                        to={`/analyses/${analysis.id}`}
                        className="group flex flex-col gap-3 px-5 py-4 transition-colors duration-150 hover:bg-hover sm:flex-row sm:items-center sm:justify-between sm:px-6"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone={analysisStatusTone(analysis.status)} showIcon>
                              {analysis.status}
                            </StatusBadge>
                            <span className="text-xs text-fg-muted">
                              {formatDateTime(analysis.createdAt)}
                            </span>
                          </div>
                          <p className="truncate text-sm font-semibold text-fg group-hover:text-accent-fg">
                            {resume
                              ? resume.originalFilename
                              : `CV ${analysis.resumeId.slice(0, 8)}`}
                          </p>
                          <p className="truncate text-xs text-fg-muted">
                            {job ? job.title : `Job ${analysis.jobId.slice(0, 8)}`}
                            {job?.companyName ? ` · ${job.companyName}` : ''}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-5">
                          {analysis.status === 'completed' ? (
                            <div className="ds-tabular flex items-center gap-4 text-right">
                              <div>
                                <div className="text-[11px] font-medium text-fg-muted">
                                  Match
                                </div>
                                <div className="text-sm font-semibold text-fg">
                                  {analysis.compatibilityScore !== null
                                    ? `${analysis.compatibilityScore}%`
                                    : '–'}
                                </div>
                              </div>
                              <div>
                                <div className="text-[11px] font-medium text-fg-muted">ATS</div>
                                <div className="text-sm font-semibold text-fg">
                                  {analysis.atsScore !== null ? `${analysis.atsScore}%` : '–'}
                                </div>
                              </div>
                            </div>
                          ) : null}
                          <ArrowRight
                            className="size-4 text-fg-disabled transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-fg"
                            aria-hidden="true"
                          />
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="reports-heading" className="ds-card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <h2 id="reports-heading" className="text-base font-semibold text-fg">
                  Explainable PDF reports
                </h2>
                <p className="mt-1 text-sm leading-6 text-fg-muted">
                  Export structured compatibility summaries, category breakdowns, quoted CV
                  evidence, and prioritized next steps from any completed analysis.
                </p>
              </div>
              <ButtonLink to="/reports" variant="secondary" size="sm">
                <FileSearch className="size-3.5" aria-hidden="true" />
                Open PDF reports
              </ButtonLink>
            </div>

            <div className="mt-4 flex items-start gap-2.5 border-t border-border-subtle pt-4 text-xs leading-5 text-fg-muted">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-status-success"
                aria-hidden="true"
              />
              <p>
                Compatibility metrics reflect verified evidence in your CV against stated
                job requirements — never a prediction of hiring outcomes.
              </p>
            </div>
          </section>
        </div>

        {/* Right Sidebar Info Column */}
        <aside className="space-y-6">
          <section aria-labelledby="account-heading" className="ds-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 id="account-heading" className="text-base font-semibold text-fg">
                Account
              </h2>
              <StatusBadge tone="success" showIcon>
                Signed in
              </StatusBadge>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <span
                className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-900 text-sm font-semibold text-white dark:bg-accent"
                aria-hidden="true"
              >
                {getInitials(displayName, user?.email)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-fg">{displayName}</p>
                <p className="truncate text-xs text-fg-muted">{user?.email}</p>
              </div>
            </div>

            <dl className="mt-5 divide-y divide-border-subtle border-t border-border-subtle">
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-xs font-medium text-fg-muted">Email status</dt>
                <dd>
                  <StatusBadge tone={user?.emailVerification ? 'success' : 'warning'} showIcon>
                    {user?.emailVerification ? 'Verified' : 'Unverified'}
                  </StatusBadge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-xs font-medium text-fg-muted">Profile record</dt>
                <dd className="text-xs font-semibold text-fg">{profileStatus}</dd>
              </div>
            </dl>

            <ButtonLink to="/settings" variant="secondary" size="sm" className="mt-2 w-full">
              <UserRound className="size-3.5" aria-hidden="true" />
              Profile &amp; settings
            </ButtonLink>
          </section>

          <section className="ds-card p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
              <LockKeyhole className="size-4 text-fg-muted" aria-hidden="true" />
              Data privacy
            </h2>
            <ul className="mt-3 space-y-2 text-xs leading-5 text-fg-muted">
              <li>CV PDFs and generated reports are stored in private buckets.</li>
              <li>Database rows grant access exclusively to the authenticated owner.</li>
              <li>Analysis and PDF generation run inside authenticated server functions.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
