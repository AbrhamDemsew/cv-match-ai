import { ArrowLeft, FileCheck2, FileText, ShieldCheck, UploadCloud } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { ButtonLink } from '../../components/common/ButtonLink'
import { PageHeader } from '../../components/common/PageHeader'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { FormAlert } from '../../components/forms/FormAlert'
import { usePageTitle } from '../../hooks/use-page-title'
import { useResumes } from '../../hooks/use-resumes'
import { getDataErrorMessage } from '../../lib/data-errors'
import { environment } from '../../lib/env'
import {
  MAX_RESUME_FILE_BYTES,
  MAX_RESUME_PAGE_COUNT,
  validateResumeFile,
} from '../../lib/resume-file'
import { formatFileSize } from '../../utils/format'

export function UploadResumePage() {
  usePageTitle('Upload CV')
  const navigate = useNavigate()
  const { uploadResume, isUploading } = useResumes()
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isValidating, setIsValidating] = useState(false)
  const [validationMessage, setValidationMessage] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const validationRequestRef = useRef(0)

  async function validateSelectedFile(file: File): Promise<boolean> {
    const requestId = ++validationRequestRef.current
    setIsValidating(true)
    setValidationMessage(null)

    const result = await validateResumeFile(file)

    if (requestId !== validationRequestRef.current) {
      return false
    }

    setIsValidating(false)

    if (!result.valid) {
      setValidationMessage(result.message)
      return false
    }

    return true
  }

  async function handleFileChange(file: File | null) {
    validationRequestRef.current += 1
    setSelectedFile(file)
    setValidationMessage(null)
    setUploadError(null)
    setProgress(0)

    if (!file) {
      setIsValidating(false)
      return
    }

    await validateSelectedFile(file)
  }

  async function handleSubmit() {
    if (!selectedFile) {
      setValidationMessage('Choose a PDF file first.')
      return
    }

    setUploadError(null)
    const valid = await validateSelectedFile(selectedFile)
    if (!valid) {
      return
    }

    try {
      setProgress(0)
      const uploadedResume = await uploadResume({
        file: selectedFile,
        onProgress: (percentage) => setProgress(percentage),
      })
      navigate('/resumes', {
        replace: true,
        state: {
          notice: `“${uploadedResume.originalFilename}” was uploaded to your private CV library.`,
        },
      })
    } catch (error) {
      setUploadError(getDataErrorMessage(error))
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'CV library', to: '/resumes' },
          { label: 'Upload CV' },
        ]}
        eyebrow="CV library"
        title="Upload a CV"
        description="Select a PDF document. The browser verifies metadata and PDF signature locally before storing the file privately in your account."
        actions={
          <ButtonLink to="/resumes" variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to CV library
          </ButtonLink>
        }
      />

      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

      {uploadError ? <FormAlert tone="error">{uploadError}</FormAlert> : null}

      <section aria-labelledby="upload-heading" className="ds-card p-6 sm:p-7">
        <h2 id="upload-heading" className="text-base font-semibold text-fg sm:text-lg">
          Select a PDF document
        </h2>
        <p className="mt-1 text-sm leading-6 text-fg-muted">
          Maximum size {formatFileSize(MAX_RESUME_FILE_BYTES)}. Text extraction supports up to{' '}
          {MAX_RESUME_PAGE_COUNT} pages and rejects encrypted or scanned image-only PDFs during
          analysis.
        </p>

        <div className="mt-5 rounded-[var(--radius-card)] border border-dashed border-border-control bg-surface-subtle p-5 transition-colors hover:border-border-hover">
          <label htmlFor="resume-file" className="block text-sm font-medium text-fg">
            PDF file
          </label>
          <input
            id="resume-file"
            type="file"
            accept=".pdf,application/pdf"
            onChange={(event) => void handleFileChange(event.target.files?.[0] ?? null)}
            disabled={isUploading || isValidating || !environment.isDataConfigured}
            className="mt-2.5 block w-full cursor-pointer text-sm text-fg-secondary file:mr-4 file:cursor-pointer file:rounded-[var(--radius-control)] file:border-0 file:bg-accent file:px-4 file:py-2 file:text-xs file:font-semibold file:text-on-accent file:transition-colors hover:file:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-55"
          />
          <p className="mt-2.5 text-xs leading-5 text-fg-muted">
            Accepted format: .pdf (<code className="font-mono">application/pdf</code>).
          </p>
        </div>

        {selectedFile ? (
          <div className="ds-well mt-5 flex items-center gap-3 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
              {validationMessage ? (
                <FileText className="size-5" aria-hidden="true" />
              ) : (
                <FileCheck2 className="size-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-fg">{selectedFile.name}</p>
              <p className="ds-tabular mt-0.5 text-xs text-fg-muted">
                {formatFileSize(selectedFile.size)} · {selectedFile.type || 'Unknown MIME type'}
              </p>
            </div>
          </div>
        ) : null}

        {validationMessage ? (
          <div className="mt-5">
            <FormAlert tone="error">{validationMessage}</FormAlert>
          </div>
        ) : null}

        {isUploading ? (
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="text-fg">Uploading to private storage…</span>
              <span className="ds-tabular text-fg-muted">{progress}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="CV upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="mt-2 h-2 overflow-hidden rounded-full bg-surface-subtle"
            >
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border-subtle pt-5">
          <p className="inline-flex items-center gap-2 text-xs leading-5 text-fg-muted">
            <ShieldCheck className="size-4 shrink-0 text-status-success" aria-hidden="true" />
            Stored in private Appwrite Storage — accessible only to your account.
          </p>
          <Button
            onClick={() => void handleSubmit()}
            isLoading={isUploading}
            disabled={
              !selectedFile ||
              isValidating ||
              Boolean(validationMessage) ||
              !environment.isDataConfigured
            }
          >
            <UploadCloud className="size-4" aria-hidden="true" />
            Upload CV
          </Button>
        </div>
      </section>

      <section className="ds-card p-6">
        <h2 className="text-sm font-semibold text-fg">How your uploaded CV is handled</h2>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-fg-muted">
          <li>Files are saved with a generated storage ID, never exposed under a public URL.</li>
          <li>Metadata tracks original filename, byte size, and server extraction status.</li>
          <li>Text extraction runs automatically inside secure backend functions during analysis.</li>
        </ul>
      </section>
    </div>
  )
}
