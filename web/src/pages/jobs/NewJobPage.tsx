import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ButtonLink } from '../../components/common/ButtonLink'
import { PageHeader } from '../../components/common/PageHeader'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { JobForm } from '../../components/jobs/JobForm'
import { useCreateJob } from '../../hooks/use-jobs'
import { usePageTitle } from '../../hooks/use-page-title'
import { getDataErrorMessage } from '../../lib/data-errors'
import { environment } from '../../lib/env'
import { emptyJobFormValues, toJobInput } from '../../lib/job-input'
import type { JobFormValues } from '../../lib/validation/jobs'

export function NewJobPage() {
  usePageTitle('Add job')
  const navigate = useNavigate()
  const { createJob, isCreating } = useCreateJob()
  const [submitError, setSubmitError] = useState<string | null>(null)

  async function handleSubmit(values: JobFormValues) {
    setSubmitError(null)
    try {
      const jobId = await createJob(toJobInput(values))
      navigate(`/jobs/${jobId}`, {
        replace: true,
        state: { notice: 'The job was created.' },
      })
    } catch (error) {
      setSubmitError(getDataErrorMessage(error))
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Job opportunities', to: '/jobs' },
          { label: 'Add job' },
        ]}
        eyebrow="Job opportunities"
        title="Add a job"
        description="Save the role description and weighted requirements you want to evaluate CVs against."
        actions={
          <ButtonLink to="/jobs" variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to jobs
          </ButtonLink>
        }
      />

      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}
      {environment.isDataConfigured ? (
        <JobForm
          initialValues={emptyJobFormValues}
          submitLabel="Create job"
          isSubmitting={isCreating}
          submitError={submitError}
          onSubmit={handleSubmit}
        />
      ) : null}
    </div>
  )
}
