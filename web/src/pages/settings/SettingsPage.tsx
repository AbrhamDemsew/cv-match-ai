import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Mail, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '../../components/common/Button'
import { PageHeader } from '../../components/common/PageHeader'
import { StatusBadge } from '../../components/common/StatusBadge'
import { ThemeToggle } from '../../components/common/ThemeToggle'
import { DataConfigurationNotice } from '../../components/data/DataConfigurationNotice'
import { DataErrorState } from '../../components/data/DataErrorState'
import { FormAlert } from '../../components/forms/FormAlert'
import { FormField } from '../../components/forms/FormField'
import { useAuth } from '../../hooks/use-auth'
import { usePageTitle } from '../../hooks/use-page-title'
import { useProfile } from '../../hooks/use-profile'
import { getDataErrorMessage } from '../../lib/data-errors'
import { environment } from '../../lib/env'
import {
  profileFormSchema,
  type ProfileFormValues,
} from '../../lib/validation/profile'
import { formatDateTime } from '../../utils/format'

export function SettingsPage() {
  usePageTitle('Profile and settings')
  const { user } = useAuth()
  const {
    profile,
    isLoading,
    isError,
    errorMessage,
    refetch,
    updateProfile,
    isUpdating,
  } = useProfile()
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { displayName: user?.name ?? '' },
  })

  useEffect(() => {
    if (profile) {
      reset({ displayName: profile.displayName })
    }
  }, [profile, reset])

  async function handleSubmitProfile(values: ProfileFormValues) {
    setSaveError(null)
    setSaved(false)

    try {
      const savedProfile = await updateProfile(values.displayName)
      setSaved(true)
      reset({ displayName: savedProfile.displayName })
    } catch (error) {
      setSaveError(getDataErrorMessage(error))
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Profile and settings"
        description="Manage your workspace display name, appearance preferences, and Appwrite authentication identity."
      />

      {!environment.isDataConfigured ? <DataConfigurationNotice /> : null}

      <section className="ds-card p-6 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
            <UserRound className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-fg sm:text-lg">Appwrite account</h2>
            <p className="mt-0.5 text-sm leading-6 text-fg-muted">
              Authentication identity used for private row and file ownership.
            </p>
          </div>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="ds-well p-4">
            <dt className="flex items-center gap-2 text-xs font-medium tracking-wide text-fg-muted uppercase">
              <Mail className="size-3.5" aria-hidden="true" />
              Email
            </dt>
            <dd className="mt-1.5 break-all text-sm font-medium text-fg">
              {user?.email ?? 'Unavailable'}
            </dd>
          </div>
          <div className="ds-well p-4">
            <dt className="text-xs font-medium tracking-wide text-fg-muted uppercase">
              Email verification
            </dt>
            <dd className="mt-2">
              <StatusBadge tone={user?.emailVerification ? 'success' : 'warning'} showIcon>
                {user?.emailVerification ? 'Verified' : 'Not verified'}
              </StatusBadge>
            </dd>
          </div>
          <div className="ds-well p-4">
            <dt className="text-xs font-medium tracking-wide text-fg-muted uppercase">
              Authentication name
            </dt>
            <dd className="mt-1.5 text-sm font-medium text-fg">
              {user?.name || 'Not set'}
            </dd>
          </div>
          <div className="ds-well p-4">
            <dt className="text-xs font-medium tracking-wide text-fg-muted uppercase">
              Account created
            </dt>
            <dd className="ds-tabular mt-1.5 text-sm font-medium text-fg">
              {user ? formatDateTime(user.createdAt) : 'Unavailable'}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="appearance-heading" className="ds-card p-6 sm:p-7">
        <div className="flex items-start gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
            <Sun className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-1 flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="appearance-heading" className="text-base font-semibold text-fg sm:text-lg">
                Appearance
              </h2>
              <p className="mt-0.5 text-sm leading-6 text-fg-muted">
                Choose between light, dark, or automatic system appearance.
              </p>
            </div>
            <ThemeToggle variant="segmented" />
          </div>
        </div>
      </section>

      {environment.isDataConfigured && isError ? (
        <DataErrorState
          title="Your profile could not be loaded"
          message={errorMessage ?? 'Check the Appwrite configuration and try again.'}
          onRetry={() => void refetch()}
        />
      ) : null}

      {saved && !isDirty ? (
        <FormAlert tone="success" title="Profile updated">
          Your display name was saved to your private profile record.
        </FormAlert>
      ) : null}

      {saveError ? <FormAlert tone="error">{saveError}</FormAlert> : null}

      <section className="ds-card p-6 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] border border-status-success-border bg-status-success-soft text-status-success">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-fg sm:text-lg">Private profile record</h2>
            <p className="mt-0.5 text-sm leading-6 text-fg-muted">
              Only your authenticated account has read, update, and delete permission on this record.
            </p>
          </div>
        </div>

        {environment.isDataConfigured ? (
          <form
            className="mt-6 space-y-5"
            onSubmit={(event) => void handleSubmit(handleSubmitProfile)(event)}
            noValidate
          >
            <FormField
              label="Display name"
              required
              maxLength={128}
              disabled={isLoading || isError || !profile}
              hint={
                isLoading
                  ? 'Loading your profile…'
                  : 'Shown in your workspace sidebar and account header.'
              }
              error={errors.displayName?.message}
              {...register('displayName')}
            />

            {profile ? (
              <p className="ds-tabular flex items-center gap-2 text-xs leading-5 text-fg-muted">
                <CheckCircle2 className="size-4 text-status-success" aria-hidden="true" />
                Profile record created {formatDateTime(profile.createdAt)}.
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button
                type="submit"
                isLoading={isUpdating}
                disabled={!profile || isLoading || isError || !isDirty}
              >
                Save profile
              </Button>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  )
}
