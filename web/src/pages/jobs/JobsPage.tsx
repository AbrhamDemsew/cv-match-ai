import { BriefcaseBusiness, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { DataErrorState } from '../../components/data/DataErrorState'
import { FormAlert } from '../../components/forms/FormAlert'
import { useDeleteJob, useJobs } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import { DATA_LIST_LIMIT } from '../../lib/data-constants'
import { getDataErrorMessage } from '../../lib/data-errors'
import { environment } from '../../lib/env'
import type { Job } from '../../types/data'
import { formatDateTime } from '../../utils/format'

interface JobsLocationState {
  notice?: string
}

export function JobsPage() {
  usePageTitle('Job opportunities')
  const location = useLocation()
  const notice = (location.state as JobsLocationState | null)?.notice
  const { jobs, isLoading, isError, errorMessage, refetch } = useJobs()
  const { deleteJob, isDeleting } = useDeleteJob()
  const [jobToDelete, setJobToDelete] = useState<Job | null>(null)
  const [deletionError, setDeletionError] = useState<string | null>(null)
  const [deletionNotice, setDeletionNotice] = useState<string | null>(null)
  const successNotice = deletionNotice ?? notice

  async function handleDelete() {
    if (!jobToDelete) {
      return
    }

    const title = jobToDelete.title
    setDeletionError(null)
    try {
      await deleteJob(jobToDelete.id)
      setJobToDelete(null)
      setDeletionNotice(`“${title}” was deleted.`)
    } catch (error) {
      setDeletionError(getDataErrorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Target roles"
        title="Job opportunities"
        description="Save role descriptions and weighted requirements to evaluate CVs with consistent, evidence-based scoring."
        actions={
          <ButtonLink to="/jobs/new">
            <Plus className="size-4" aria-hidden="true" />
            Add job
          </ButtonLink>
        }
      />

      {successNotice ? <FormAlert tone="success">{successNotice}</FormAlert> : null}
      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

      {environment.isDataConfigured && isError ? (
        <DataErrorState
          title="Your jobs could not be loaded"
          message={errorMessage ?? 'Check the Appwrite configuration and try again.'}
          onRetry={() => void refetch()}
        />
      ) : null}

      {environment.isDataConfigured && isLoading ? <LoadingCards label="Loading jobs" /> : null}

      {environment.isDataConfigured && !isLoading && !isError && jobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No jobs saved yet"
          description="Add a target role with its description and requirements so you can compare CVs against it."
          action={
            <ButtonLink to="/jobs/new">
              <Plus className="size-4" aria-hidden="true" />
              Add your first job
            </ButtonLink>
          }
        />
      ) : null}

      {environment.isDataConfigured && !isLoading && !isError && jobs.length > 0 ? (
        <ul className="grid gap-4 lg:grid-cols-2">
          {jobs.map((job) => (
            <li
              key={job.id}
              className="ds-card flex flex-col p-5 transition-colors duration-150 hover:border-border-hover sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
                  <BriefcaseBusiness className="size-4.5" aria-hidden="true" />
                </span>
                <span className="ds-tabular text-xs text-fg-muted">
                  Updated {formatDateTime(job.updatedAt)}
                </span>
              </div>

              <h2 className="mt-4 text-base font-semibold tracking-tight text-fg sm:text-lg">
                <Link
                  to={`/jobs/${job.id}`}
                  className="transition-colors hover:text-accent-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {job.title}
                </Link>
              </h2>
              <p className="mt-0.5 text-sm font-medium text-fg-secondary">
                {job.companyName || 'Company not specified'}
              </p>
              <p className="mt-3 line-clamp-3 flex-1 text-sm leading-6 text-fg-muted">
                {job.description}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border-subtle pt-4">
                <ButtonLink to={`/jobs/${job.id}`} variant="secondary" size="sm">
                  View details
                </ButtonLink>
                <ButtonLink
                  to={`/analyses/new?jobId=${job.id}`}
                  variant="ghost"
                  size="sm"
                >
                  <Sparkles className="size-3.5 text-accent-fg" aria-hidden="true" />
                  Analyze CV
                </ButtonLink>
                <ButtonLink to={`/jobs/${job.id}/edit`} variant="ghost" size="sm">
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit
                </ButtonLink>
                <Button
                  variant="danger-ghost"
                  size="sm"
                  className="ml-auto"
                  onClick={() => {
                    setDeletionError(null)
                    setDeletionNotice(null)
                    setJobToDelete(job)
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {environment.isDataConfigured && !isError && jobs.length >= DATA_LIST_LIMIT ? (
        <p className="text-xs leading-5 text-fg-muted">
          Showing the {DATA_LIST_LIMIT} most recent jobs.
        </p>
      ) : null}

      <ConfirmDialog
        open={jobToDelete !== null}
        title="Delete this job?"
        description="The job and all of its saved requirements will be removed. This cannot be undone."
        confirmLabel="Delete job"
        isPending={isDeleting}
        error={deletionError}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!isDeleting) {
            setJobToDelete(null)
            setDeletionError(null)
          }
        }}
      >
        <div className="ds-well px-4 py-3">
          <p className="text-sm font-semibold text-fg">{jobToDelete?.title}</p>
          <p className="mt-1 text-xs text-fg-muted">
            {jobToDelete?.companyName || 'Company not specified'}
          </p>
        </div>
      </ConfirmDialog>
    </div>
  )
}
