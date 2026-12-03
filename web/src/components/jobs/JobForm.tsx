import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import { useFieldArray, useForm } from 'react-hook-form'
import {
  JOB_REQUIREMENT_CATEGORIES,
  JOB_REQUIREMENT_CATEGORY_LABELS,
  JOB_REQUIREMENT_IMPORTANCE_LABELS,
  JOB_REQUIREMENT_IMPORTANCE_LEVELS,
  MAX_JOB_REQUIREMENTS,
} from '../../lib/data-constants'
import {
  jobFormSchema,
  type JobFormValues,
  type JobRequirementFormValues,
} from '../../lib/validation/jobs'
import { Button } from '../common/Button'
import { ButtonLink } from '../common/ButtonLink'
import { FormAlert } from '../forms/FormAlert'
import { FormField } from '../forms/FormField'
import { SelectField } from '../forms/SelectField'
import { TextAreaField } from '../forms/TextAreaField'

const categoryOptions = JOB_REQUIREMENT_CATEGORIES.map((value) => ({
  value,
  label: JOB_REQUIREMENT_CATEGORY_LABELS[value],
}))

const importanceOptions = JOB_REQUIREMENT_IMPORTANCE_LEVELS.map((value) => ({
  value,
  label: JOB_REQUIREMENT_IMPORTANCE_LABELS[value],
}))

const emptyRequirement: JobRequirementFormValues = {
  category: 'required_skill',
  description: '',
  importance: 'required',
  weight: 1,
}

interface JobFormProps {
  initialValues: JobFormValues
  submitLabel: string
  isSubmitting: boolean
  submitError?: string | null
  onSubmit: (values: JobFormValues) => Promise<void>
}

export function JobForm({
  initialValues,
  submitLabel,
  isSubmitting,
  submitError,
  onSubmit,
}: JobFormProps) {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<JobFormValues>({
    resolver: zodResolver(jobFormSchema),
    defaultValues: initialValues,
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'requirements',
    keyName: 'fieldKey',
  })

  const submitForm = handleSubmit(async (values) => {
    await onSubmit(values)
  })

  return (
    <form className="space-y-6" onSubmit={(event) => void submitForm(event)} noValidate>
      {submitError ? <FormAlert tone="error">{submitError}</FormAlert> : null}

      <section aria-labelledby="job-details-heading" className="ds-card p-6 sm:p-7">
        <h2 id="job-details-heading" className="text-base font-semibold text-fg sm:text-lg">
          Job details
        </h2>
        <p className="mt-1 text-sm leading-6 text-fg-muted">
          Save the role information you want to evaluate against your CV. This record stays private
          to your account.
        </p>

        <div className="mt-6 grid gap-5">
          <FormField
            label="Job title"
            required
            placeholder="Senior Frontend Engineer"
            error={errors.title?.message}
            {...register('title')}
          />
          <FormField
            label="Company"
            placeholder="Acme Inc."
            hint="Optional."
            error={errors.companyName?.message}
            {...register('companyName')}
          />
          <TextAreaField
            label="Job description"
            required
            rows={8}
            placeholder="Paste the full job description here."
            hint="Stored as plain text."
            error={errors.description?.message}
            {...register('description')}
          />
          <TextAreaField
            label="Responsibilities"
            rows={4}
            placeholder={'Optional. One responsibility per line, for example:\nLead frontend architecture\nMentor engineers'}
            hint="Optional free text for role context."
            error={errors.responsibilities?.message}
            {...register('responsibilities')}
          />
        </div>
      </section>

      <section aria-labelledby="job-requirements-heading" className="ds-card p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle pb-5">
          <div>
            <h2 id="job-requirements-heading" className="text-base font-semibold text-fg sm:text-lg">
              Requirements
            </h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-fg-muted">
              Break the role into individual, reviewable requirements. Weights calibrate
              deterministic category scoring.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => append({ ...emptyRequirement })}
            disabled={fields.length >= MAX_JOB_REQUIREMENTS}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add requirement
          </Button>
        </div>

        {errors.requirements?.root?.message ? (
          <div className="mt-4">
            <FormAlert tone="error">{errors.requirements.root.message}</FormAlert>
          </div>
        ) : null}

        {fields.length === 0 ? (
          <div className="mt-6 rounded-[var(--radius-card)] border border-dashed border-border-control bg-surface-subtle px-5 py-8 text-center">
            <p className="text-sm font-medium text-fg">No requirements added yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-fg-muted">
              You can save this job now and add requirements later, or define requirements now for
              weighted analysis scoring.
            </p>
          </div>
        ) : (
          <ol className="mt-6 space-y-4">
            {fields.map((field, index) => {
              const requirementErrors = errors.requirements?.[index]
              return (
                <li
                  key={field.fieldKey}
                  className="ds-well p-4 sm:p-5"
                >
                  <input type="hidden" {...register(`requirements.${index}.id`)} />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="ds-tabular text-sm font-semibold text-fg">
                      Requirement {index + 1}
                    </p>
                    <Button
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => remove(index)}
                      aria-label={`Remove requirement ${index + 1}`}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_8rem]">
                    <SelectField
                      label="Category"
                      options={categoryOptions}
                      error={requirementErrors?.category?.message}
                      {...register(`requirements.${index}.category`)}
                    />
                    <SelectField
                      label="Importance"
                      options={importanceOptions}
                      error={requirementErrors?.importance?.message}
                      {...register(`requirements.${index}.importance`)}
                    />
                    <FormField
                      label="Weight"
                      type="number"
                      inputMode="decimal"
                      min={0.1}
                      max={10}
                      step={0.1}
                      error={requirementErrors?.weight?.message}
                      {...register(`requirements.${index}.weight`, { valueAsNumber: true })}
                    />
                  </div>

                  <div className="mt-4">
                    <TextAreaField
                      label="Requirement"
                      rows={2}
                      required
                      placeholder="Three or more years of production React experience"
                      error={requirementErrors?.description?.message}
                      {...register(`requirements.${index}.description`)}
                    />
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        <p className="mt-4 text-xs leading-5 text-fg-muted">
          Maximum {MAX_JOB_REQUIREMENTS} requirements. Weights must be between 0.1 and 10.
        </p>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <ButtonLink to="/jobs" variant="ghost">
          Cancel
        </ButtonLink>
        <Button type="submit" isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}
