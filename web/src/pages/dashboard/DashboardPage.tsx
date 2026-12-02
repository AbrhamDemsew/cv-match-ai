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
import { StatusBadge } from '../../components/common/StatusBadge'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { FormAlert } from '../../components/forms/FormAlert'
import { useAuth } from '../../hooks/use-auth'
import { useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import { useProfile } from '../../hooks/use-profile'
import { useResumes } from '../../hooks/use-resumes'
import { useAnalyses } from '../../hooks/use-analyses'
import { DATA_LIST_LIMIT } from '../../lib/data-constants'
import { environment } from '../../lib/env'
import { getInitials } from '../../utils/user'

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

  return (
    <div>
      <PageHeader
        eyebrow="Dashboard"
        title={`Welcome back, ${firstName}.`}
        description="Your private CV library, saved job opportunities, and AI-powered compatibility analyses are ready."
        actions={
          <>
            <ButtonLink to="/analyses/new">
              <Sparkles className="size-4" aria-hidden="true" />
              Analyze CV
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

      <div className="mt-8 space-y-6">
        {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

        {environment.isDataConfigured && workspaceError ? (
          <FormAlert tone="error" title="Some workspace data could not be loaded">
            {workspaceError} Open the relevant workspace page or the system check for more detail.
          </FormAlert>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <div className="space-y-6">
            <section
              aria-labelledby="workspace-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
            >
              <h2
                id="workspace-heading"
                className="text-lg font-semibold tracking-tight text-slate-950"
              >
                Workspace
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Counts come from your persisted Appwrite records. No scores or results are
                fabricated.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <Link
                  to="/resumes"
                  className="group rounded-xl border border-slate-200 bg-slate-50 p-5 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-slate-200">
                      <FileText className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-3xl font-semibold tracking-tight text-slate-950">
                      {resumeCount}
                    </span>
                  </div>
                  <p className="mt-4 text-sm font-semibold text-slate-900">Private CVs</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    Open CV library
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </p>
                </Link>

                <Link
                  to="/jobs"
                  className="group rounded-xl border border-slate-200 bg-slate-50 p-5 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-slate-200">
                      <BriefcaseBusiness className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-3xl font-semibold tracking-tight text-slate-950">
                      {jobCount}
                    </span>
                  </div>
                  <p className="mt-4 text-sm font-semibold text-slate-900">Saved jobs</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    Open job opportunities
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </p>
                </Link>

                <Link
                  to="/analyses"
                  className="group rounded-xl border border-slate-200 bg-slate-50 p-5 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-slate-200">
                      <BarChart3 className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-3xl font-semibold tracking-tight text-slate-950">
                      {analysisCount}
                    </span>
                  </div>
                  <p className="mt-4 text-sm font-semibold text-slate-900">CV Analyses</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    View results
                    <ArrowRight
                      className="size-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </p>
                </Link>
              </div>

              <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/50 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Run an AI-Powered Analysis</p>
                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      Evaluate candidates with deterministic scoring, category breakdowns, and ATS readiness checks.
                    </p>
                  </div>
                </div>
                <ButtonLink to="/analyses/new" className="text-xs">
                  Start Analysis
                </ButtonLink>
              </div>
            </section>

            <section
              aria-labelledby="reports-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2
                    id="reports-heading"
                    className="text-lg font-semibold tracking-tight text-slate-950"
                  >
                    Downloadable PDF reports
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    Export explainable compatibility scores, category breakdowns, requirement
                    evidence, and prioritized recommendations directly from completed analyses.
                  </p>
                </div>
                <ButtonLink to="/reports" variant="secondary" className="text-xs">
                  Open PDF Reports
                </ButtonLink>
              </div>

              <div className="mt-5 flex flex-wrap items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <ShieldCheck className="mt-0.5 size-4.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <p className="max-w-3xl text-xs leading-5 text-slate-600">
                  Route guards are not the security boundary. CVs, jobs, analyses, and generated PDF
                  reports are protected by Appwrite table and storage permissions, with owner
                  metadata verified in both backend Functions and the browser layer.
                </p>
              </div>
            </section>
          </div>

          <aside className="space-y-6">
            <section
              aria-labelledby="account-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="account-heading"
                  className="text-lg font-semibold tracking-tight text-slate-950"
                >
                  Your account
                </h2>
                <StatusBadge tone="success">Signed in</StatusBadge>
              </div>

              <div className="mt-5 flex items-center gap-3">
                <span
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-900 text-sm font-semibold text-white"
                  aria-hidden="true"
                >
                  {getInitials(displayName, user?.email)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-950">{displayName}</p>
                  <p className="truncate text-xs text-slate-500">{user?.email}</p>
                </div>
              </div>

              <dl className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-sm text-slate-500">Email status</dt>
                  <dd>
                    <StatusBadge tone={user?.emailVerification ? 'success' : 'warning'}>
                      {user?.emailVerification ? 'Verified' : 'Not verified'}
                    </StatusBadge>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-sm text-slate-500">Profile record</dt>
                  <dd className="text-sm font-medium text-slate-900">{profileStatus}</dd>
                </div>
              </dl>

              <Link
                to="/settings"
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
              >
                <UserRound className="size-4" aria-hidden="true" />
                Profile settings
              </Link>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                <LockKeyhole className="size-4 text-slate-500" aria-hidden="true" />
                Privacy by default
              </h2>
              <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
                <li>CV files and generated reports live in private buckets.</li>
                <li>Rows grant access only to the authenticated owner.</li>
                <li>No public file URL is created or displayed.</li>
                <li>Report downloads use short-lived authenticated JWT requests.</li>
              </ul>
            </section>

            <Link
              to="/diagnostics"
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
            >
              <span className="flex items-center gap-2">
                <FileSearch className="size-4 text-slate-500" aria-hidden="true" />
                Run system check
              </span>
              <ArrowRight className="size-4 text-slate-400" aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </div>
    </div>
  )
}
