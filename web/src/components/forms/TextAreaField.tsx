import { forwardRef, useId, type ReactNode, type TextareaHTMLAttributes } from 'react'

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: string
  error?: string
  trailing?: ReactNode
}

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField(
    { id, label, hint, error, required, className = '', ...textareaProps },
    ref,
  ) {
    const generatedId = useId()
    const fieldId = id ?? `textarea-${generatedId}`
    const hintId = hint ? `${fieldId}-hint` : undefined
    const errorId = error ? `${fieldId}-error` : undefined
    const describedBy = errorId ?? hintId

    return (
      <div>
        <label htmlFor={fieldId} className="block text-sm font-medium text-fg">
          {label}
          {required ? (
            <span className="ml-1 text-status-danger" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>

        <textarea
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`mt-1.5 block w-full rounded-[var(--radius-control)] border bg-input px-3.5 py-2.5 text-sm leading-6 text-fg shadow-surface transition-colors duration-150 placeholder:text-fg-disabled focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-fg-disabled ${
            error
              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/25'
              : 'border-border-control hover:border-border-hover focus:border-focus focus:ring-focus/25'
          } ${className}`}
          {...textareaProps}
        />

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
  },
)
