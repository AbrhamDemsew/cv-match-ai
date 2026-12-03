import {
  ArrowRight,
  BadgeCheck,
  FileSearch,
  LockKeyhole,
  ShieldCheck,
  Target,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ButtonLink } from '../../components/common/ButtonLink'
import { StatusBadge } from '../../components/common/StatusBadge'
import { useAuth } from '../../hooks/use-auth'
import { usePageTitle } from '../../hooks/use-page-title'

const signals = [
  {
    title: 'CV–job compatibility',
    description: 'A weighted deterministic score reflecting documented evidence in your CV.',
    icon: Target,
  },
  {
    title: 'Requirement coverage',
    description: 'Itemized alignment showing which qualifications have supporting CV quotes.',
    icon: BadgeCheck,
  },
  {
    title: 'ATS readiness',
    description:
      'Practical document-structure and formatting checks — never a black-box guarantee.',
    icon: FileSearch,
  },
] as const

const principles = [
  {
    title: 'Evidence over keywords',
    description:
      'Requirements are classified with extracted CV evidence rather than superficial keyword counts.',
    icon: BadgeCheck,
  },
  {
    title: 'Explainable scoring',
    description:
      'Deterministic category weights and visible point breakdowns show exactly how scores are computed.',
    icon: Target,
  },
  {
    title: 'Private by architecture',
    description:
      'CV PDFs and generated reports live in owner-scoped storage while Gemini keys remain strictly server-side.',
    icon: LockKeyhole,
  },
] as const

const steps = [
  {
    title: 'Upload CV and define the role',
    description:
      'Store your PDF CV privately and structure job descriptions with weighted required and preferred qualifications.',
  },
  {
    title: 'Inspect requirement-level evidence',
    description:
      'Review every qualification categorized as matched, partially matched, not demonstrated, or missing.',
  },
  {
    title: 'Apply recommendations & export PDF',
    description:
      'Follow prioritized improvement guidance without fabricated claims, and download an explainable PDF summary.',
  },
] as const

export function LandingPage() {
  usePageTitle()
  const { isAuthenticated } = useAuth()

  return (
    <>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-24">
          <div>
            <StatusBadge tone="info" showIcon>
              Evidence-based CV evaluation
            </StatusBadge>

            <h1 className="mt-5 max-w-3xl text-3xl leading-tight font-semibold tracking-tight text-fg text-balance sm:text-5xl">
              See how your CV matches the job — with evidence, not guesswork.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-7 text-fg-secondary sm:text-lg sm:leading-8">
              CVMatch AI compares your CV against specific job requirements, cites supporting
              evidence, highlights gaps honestly, and generates exportable PDF reports. It never
              claims to predict hiring outcomes.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink to={isAuthenticated ? '/dashboard' : '/register'} size="lg">
                {isAuthenticated ? 'Open your dashboard' : 'Create your account'}
                <ArrowRight className="size-4" aria-hidden="true" />
              </ButtonLink>
              <a
                href="#signals"
                className="inline-flex h-11 items-center justify-center rounded-[var(--radius-control)] border border-border-control bg-surface-elevated px-5 text-sm font-semibold text-fg shadow-surface transition-colors duration-150 hover:border-border-hover hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                How scoring works
              </a>
            </div>

            {!isAuthenticated ? (
              <p className="mt-4 text-sm text-fg-muted">
                Already have an account?{' '}
                <Link
                  to="/login"
                  className="font-semibold text-accent-fg underline-offset-2 hover:underline"
                >
                  Sign in
                </Link>
              </p>
            ) : null}

            <p className="mt-6 flex max-w-xl items-start gap-2 text-sm leading-6 text-fg-muted">
              <ShieldCheck
                className="mt-0.5 size-4 shrink-0 text-status-success"
                aria-hidden="true"
              />
              Compatibility scores evaluate document alignment — never the probability of getting hired.
            </p>
          </div>

          <aside
            aria-label="Analysis signals overview"
            className="ds-card bg-surface-subtle p-6 sm:p-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
                Evaluation signals
              </p>
              <StatusBadge tone="neutral">No hiring probability</StatusBadge>
            </div>

            <ul className="mt-5 divide-y divide-border-subtle">
              {signals.map((signal) => (
                <li key={signal.title} className="flex gap-3.5 py-4 first:pt-0 last:pb-0">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[var(--radius-control)] border border-border bg-surface text-accent-fg shadow-surface">
                    <signal.icon className="size-4.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-fg">{signal.title}</p>
                    <p className="mt-1 text-sm leading-6 text-fg-muted">{signal.description}</p>
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-5 rounded-[var(--radius-control)] border border-border bg-surface p-3.5 text-xs leading-5 text-fg-muted">
              Scores describe documented evidence inside a CV relative to explicit job criteria.
            </p>
          </aside>
        </div>
      </section>

      <section aria-labelledby="principles-heading" className="bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-accent-fg uppercase">
              Product principles
            </p>
            <h2
              id="principles-heading"
              className="mt-2 text-2xl font-semibold tracking-tight text-fg text-balance sm:text-3xl"
            >
              Built for clarity, rigor, and document privacy
            </h2>
            <p className="mt-3 text-base leading-7 text-fg-muted">
              Transparent breakdowns, verifiable quotes, and strict owner-only data boundaries across
              every workflow.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {principles.map((principle) => (
              <article key={principle.title} className="ds-card p-6">
                <span className="grid size-10 place-items-center rounded-[var(--radius-control)] border border-accent-border bg-accent-soft text-accent-fg">
                  <principle.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-fg">{principle.title}</h3>
                <p className="mt-2 text-sm leading-6 text-fg-muted">{principle.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="signals"
        aria-labelledby="how-heading"
        className="scroll-mt-24 border-y border-border bg-surface"
      >
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div>
              <p className="text-xs font-semibold tracking-wider text-accent-fg uppercase">
                Workflow
              </p>
              <h2
                id="how-heading"
                className="mt-2 text-2xl font-semibold tracking-tight text-fg text-balance sm:text-3xl"
              >
                From job description to an explainable report
              </h2>
              <p className="mt-3 text-base leading-7 text-fg-muted">
                Keep multiple versions of your CV, organize target job descriptions with weighted
                requirements, and track every compatibility review over time.
              </p>
            </div>

            <ol className="divide-y divide-border-subtle overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface-subtle">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-4 p-5">
                  <span className="ds-tabular grid size-8 shrink-0 place-items-center rounded-full bg-brand-900 text-xs font-semibold text-white dark:bg-accent">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-fg">{step.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-fg-muted">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section aria-labelledby="meaning-heading" className="bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-[var(--radius-modal)] border border-border bg-brand-900 p-6 text-white shadow-surface sm:p-8 lg:p-10 dark:bg-surface-elevated dark:text-fg">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <span className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-card)] bg-white/10 text-brand-100 dark:border dark:border-accent-border dark:bg-accent-soft dark:text-accent-fg">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="meaning-heading"
                  className="text-xl font-semibold tracking-tight text-white text-balance sm:text-2xl dark:text-fg"
                >
                  What a compatibility score does — and does not — mean
                </h2>
                <div className="mt-4 grid gap-4 text-sm leading-6 text-brand-100 md:grid-cols-2 dark:text-fg-secondary">
                  <p>
                    A compatibility score measures how clearly evidence in your CV satisfies the
                    written requirements of a target role, making gaps and strengths explicit.
                  </p>
                  <p>
                    It does not measure your probability of getting hired. No automated tool can know
                    an employer&apos;s candidate pool, interview bar, referrals, or team priorities.
                  </p>
                </div>
                <div className="mt-6">
                  <ButtonLink
                    to={isAuthenticated ? '/dashboard' : '/register'}
                    variant="secondary"
                  >
                    {isAuthenticated ? 'Open dashboard' : 'Get started'}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </ButtonLink>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
