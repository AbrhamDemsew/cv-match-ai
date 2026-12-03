import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
  trailing?: ReactNode
}

export const FormField = forwardRef<HTMLInputElement, FormFieldProps>(function FormField(
  { id, label, hint, error, trailing, required, className = '', ...inputProps },
  ref,
) {
  const generatedId = useId()
  const inputId = id ?? `field-${generatedId}`
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = errorId ?? hintId

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-fg">
        {label}
        {required ? (
          <span className="ml-1 text-status-danger" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <div className="relative mt-1.5">
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`block h-10 w-full rounded-[var(--radius-control)] border bg-input px-3.5 text-sm text-fg shadow-surface transition-colors duration-150 placeholder:text-fg-disabled focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-fg-disabled ${
            error
              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/25'
              : 'border-border-control hover:border-border-hover focus:border-focus focus:ring-focus/25'
          } ${trailing ? 'pr-11' : ''} ${className}`}
          {...inputProps}
        />

        {trailing ? (
          <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>
        ) : null}
      </div>

      {hint && !error ? (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-fg-muted">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} className="mt-1.5 text-xs font-medium leading-5 text-status-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
})
