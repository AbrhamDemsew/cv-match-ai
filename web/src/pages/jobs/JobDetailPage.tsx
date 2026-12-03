import { ArrowLeft, BriefcaseBusiness, CalendarClock, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge } from '../../components/common/StatusBadge'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { DataErrorState } from '../../components/data/DataErrorState'
import { FormAlert } from '../../components/forms/FormAlert'
import { useDeleteJob, useJob } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import {
  JOB_REQUIREMENT_CATEGORY_LABELS,
  JOB_REQUIREMENT_IMPORTANCE_LABELS,
} from '../../lib/data-constants'
import { getDataErrorMessage } from '../../lib/data-errors'
import { environment } from '../../lib/env'
import { formatDateTime, formatWeight } from '../../utils/format'

interface JobDetailLocationState {
  notice?: string
}

export function JobDetailPage() {
  const { jobId } = useParams<{ jobId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const notice = (location.state as JobDetailLocationState | null)?.notice
  const { job, isLoading, isError, errorMessage, refetch } = useJob(jobId)
  const { deleteJob, isDeleting } = useDeleteJob()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deletionError, setDeletionError] = useState<string | null>(null)

  usePageTitle(job && !isError ? job.title : 'Job details')

  async function handleDelete() {
    if (!job) {
      return
    }

    setDeletionError(null)
    try {
      await deleteJob(job.id)
      navigate('/jobs', {
        replace: true,
        state: { notice: `“${job.title}” was deleted.` },
      })
    } catch (error) {
      setDeletionError(getDataErrorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Job opportunities', to: '/jobs' },
          { label: job && !isError ? job.title : 'Job details' },
        ]}
        eyebrow="Job opportunity"
        title={job && !isError ? job.title : 'Job details'}
        description={
          job && !isError
            ? `${job.companyName || 'Company not specified'} · Saved ${formatDateTime(job.createdAt)}`
            : 'Review the saved job description and requirements.'
        }
        actions={
          <>
            <ButtonLink to="/jobs" variant="ghost" size="sm">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to jobs
            </ButtonLink>
            {job && !isError ? (
              <>
                <ButtonLink to={`/analyses/new?jobId=${job.id}`} size="sm">
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  Analyze a CV
                </ButtonLink>
                <ButtonLink to={`/jobs/${job.id}/edit`} variant="secondary" size="sm">
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit job
                </ButtonLink>
                <Button
                  variant="danger-ghost"
                  size="sm"
                  onClick={() => {
                    setDeletionError(null)
                    setConfirmDelete(true)
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {notice ? <FormAlert tone="success">{notice}</FormAlert> : null}
      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

      {environment.isDataConfigured && !jobId ? (
        <DataErrorState title="Job not specified" message="Open a job from your job list first." />
      ) : null}

      {environment.isDataConfigured && jobId && isLoading ? (
        <LoadingCards count={2} label="Loading job" />
      ) : null}

      {environment.isDataConfigured && jobId && isError ? (
        <DataErrorState
          title="This job could not be loaded"
          message={errorMessage ?? 'Check the Appwrite configuration and try again.'}
          onRetry={() => void refetch()}
        />
      ) : null}

      {job && !isError ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.95fr)]">
          <div className="ds-card divide-y divide-border-subtle">
            <section className="p-6 sm:p-7">
              <h2 className="text-base font-semibold text-fg sm:text-lg">Job description</h2>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-fg-secondary">
                {job.description}
              </p>
            </section>

            <section className="p-6 sm:p-7">
              <h2 className="text-base font-semibold text-fg sm:text-lg">Responsibilities</h2>
              {job.responsibilities ? (
                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-fg-secondary">
                  {job.responsibilities}
                </p>
              ) : (
                <p className="mt-3 text-sm leading-6 text-fg-muted">
                  No responsibilities were saved separately.
                </p>
              )}
            </section>
          </div>

          <aside className="space-y-6">
            <section className="ds-card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
                <h2 className="text-base font-semibold text-fg">Requirements</h2>
                <StatusBadge tone="info">{job.requirements.length}</StatusBadge>
              </div>

              {job.requirements.length === 0 ? (
                <p className="p-5 text-sm leading-6 text-fg-muted sm:p-6">
                  No requirements saved yet. Edit the job to add weighted requirements.
                </p>
              ) : (
                <ol className="divide-y divide-border-subtle">
                  {job.requirements.map((requirement) => (
                    <li key={requirement.id} className="p-4 sm:px-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          tone={requirement.importance === 'required' ? 'warning' : 'neutral'}
                        >
                          {JOB_REQUIREMENT_IMPORTANCE_LABELS[requirement.importance]}
                        </StatusBadge>
                        <span className="text-xs text-fg-muted">
                          {JOB_REQUIREMENT_CATEGORY_LABELS[requirement.category]}
                        </span>
                        <span className="ds-tabular ml-auto text-xs font-medium text-fg-muted">
                          Wt {formatWeight(requirement.weight)}
                        </span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-fg">{requirement.description}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="ds-card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
                <CalendarClock className="size-4 text-fg-muted" aria-hidden="true" />
                Record details
              </h2>
              <dl className="mt-3 space-y-1.5 text-xs text-fg-muted">
                <div className="flex justify-between gap-2">
                  <dt>Created</dt>
                  <dd className="ds-tabular text-fg-secondary">{formatDateTime(job.createdAt)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Last updated</dt>
                  <dd className="ds-tabular text-fg-secondary">{formatDateTime(job.updatedAt)}</dd>
                </div>
              </dl>
              <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
                <BriefcaseBusiness className="size-3.5 text-fg-muted" aria-hidden="true" />
                Private to your account
              </p>
            </section>
          </aside>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDelete && !isError && job !== null}
        title="Delete this job?"
        description="The job and all of its saved requirements will be removed. This cannot be undone."
        confirmLabel="Delete job"
        isPending={isDeleting}
        error={deletionError}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!isDeleting) {
            setConfirmDelete(false)
            setDeletionError(null)
          }
        }}
      >
        <div className="ds-well px-4 py-3">
          <p className="text-sm font-semibold text-fg">{job?.title}</p>
          <p className="mt-1 text-xs text-fg-muted">
            {job?.companyName || 'Company not specified'}
          </p>
        </div>
      </ConfirmDialog>
    </div>
  )
}
