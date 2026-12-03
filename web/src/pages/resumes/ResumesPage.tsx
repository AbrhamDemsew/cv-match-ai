import { FilePlus2, FileText, LockKeyhole, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingCards } from '../../components/common/LoadingCards'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge, type StatusTone } from '../../components/common/StatusBadge'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { DataErrorState } from '../../components/data/DataErrorState'
import { FormAlert } from '../../components/forms/FormAlert'
import { usePageTitle } from '../../hooks/use-page-title'
import { useResumes } from '../../hooks/use-resumes'
import {
  DATA_LIST_LIMIT,
  RESUME_EXTRACTION_STATUS_LABELS,
  type ResumeExtractionStatus,
} from '../../lib/data-constants'
import { getDataErrorMessage } from '../../lib/data-errors'
import { environment } from '../../lib/env'
import type { Resume } from '../../types/data'
import { formatDateTime, formatFileSize } from '../../utils/format'

interface ResumesLocationState {
  notice?: string
}

function statusTone(status: ResumeExtractionStatus): StatusTone {
  switch (status) {
    case 'completed':
      return 'success'
    case 'failed':
      return 'danger'
    case 'processing':
      return 'warning'
    default:
      return 'info'
  }
}

export function ResumesPage() {
  usePageTitle('CV library')
  const location = useLocation()
  const notice = (location.state as ResumesLocationState | null)?.notice
  const {
    resumes,
    isLoading,
    isError,
    errorMessage,
    refetch,
    deleteResume,
    isDeleting,
  } = useResumes()
  const [resumeToDelete, setResumeToDelete] = useState<Resume | null>(null)
  const [deletionError, setDeletionError] = useState<string | null>(null)
  const [deletionNotice, setDeletionNotice] = useState<string | null>(null)
  const successNotice = deletionNotice ?? notice

  async function handleDelete() {
    if (!resumeToDelete) {
      return
    }

    const filename = resumeToDelete.originalFilename
    setDeletionError(null)
    try {
      await deleteResume(resumeToDelete.id)
      setResumeToDelete(null)
      setDeletionNotice(`“${filename}” was deleted from your private CV library.`)
    } catch (error) {
      setDeletionError(getDataErrorMessage(error))
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Private documents"
        title="CV library"
        description="Upload and manage PDF CVs stored privately for your account. Text extraction and analysis run securely when you start an evaluation."
        actions={
          <ButtonLink to="/resumes/new">
            <FilePlus2 className="size-4" aria-hidden="true" />
            Upload CV
          </ButtonLink>
        }
      />

      {successNotice ? <FormAlert tone="success">{successNotice}</FormAlert> : null}

      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

      {environment.isDataConfigured && isError ? (
        <DataErrorState
          title="Your CV library could not be loaded"
          message={errorMessage ?? 'Check the Appwrite configuration and try again.'}
          onRetry={() => void refetch()}
        />
      ) : null}

      {environment.isDataConfigured && isLoading ? <LoadingCards label="Loading CVs" /> : null}

      {environment.isDataConfigured && !isLoading && !isError && resumes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No CVs uploaded yet"
          description="Upload a text-based PDF CV to store it privately and evaluate it against saved job opportunities."
          action={
            <ButtonLink to="/resumes/new">
              <FilePlus2 className="size-4" aria-hidden="true" />
              Upload your first CV
            </ButtonLink>
          }
        />
      ) : null}

      {environment.isDataConfigured && !isLoading && !isError && resumes.length > 0 ? (
        <div className="ds-card overflow-hidden">
          <ul className="divide-y divide-border-subtle">
            {resumes.map((resume) => (
              <li
                key={resume.id}
                className="flex flex-col gap-4 p-5 transition-colors duration-150 hover:bg-hover/60 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
                    <FileText className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-fg sm:text-base">
                      {resume.originalFilename}
                    </p>
                    <p className="ds-tabular mt-0.5 text-xs text-fg-muted sm:text-sm">
                      {formatFileSize(resume.fileSize)} · Uploaded{' '}
                      {formatDateTime(resume.createdAt)}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                      <StatusBadge tone={statusTone(resume.extractionStatus)} showIcon>
                        {RESUME_EXTRACTION_STATUS_LABELS[resume.extractionStatus]}
                      </StatusBadge>
                      <span className="inline-flex items-center gap-1 text-xs text-fg-muted">
                        <LockKeyhole className="size-3.5" aria-hidden="true" />
                        Private file
                      </span>
                      <span className="ds-tabular text-xs text-fg-muted">
                        {resume.pageCount
                          ? `${resume.pageCount} ${resume.pageCount === 1 ? 'page' : 'pages'}`
                          : 'Extracted on first analysis'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <ButtonLink
                    to={`/analyses/new?resumeId=${resume.id}`}
                    variant="secondary"
                    size="sm"
                  >
                    <Sparkles className="size-3.5 text-accent-fg" aria-hidden="true" />
                    Analyze
                  </ButtonLink>
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    onClick={() => {
                      setDeletionError(null)
                      setDeletionNotice(null)
                      setResumeToDelete(resume)
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {environment.isDataConfigured && !isError && resumes.length >= DATA_LIST_LIMIT ? (
        <p className="text-xs leading-5 text-fg-muted">
          Showing the {DATA_LIST_LIMIT} most recent CVs.
        </p>
      ) : null}

      <ConfirmDialog
        open={resumeToDelete !== null}
        title="Delete this CV?"
        description="The private file and its metadata record will be removed. This cannot be undone."
        confirmLabel="Delete CV"
        isPending={isDeleting}
        error={deletionError}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!isDeleting) {
            setResumeToDelete(null)
            setDeletionError(null)
          }
        }}
      >
        <div className="ds-well px-4 py-3 text-sm font-medium text-fg break-words">
          {resumeToDelete?.originalFilename}
        </div>
      </ConfirmDialog>
    </div>
  )
}
