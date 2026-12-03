import { ChevronDown } from 'lucide-react'
import { forwardRef, useId, type SelectHTMLAttributes } from 'react'

export interface SelectOption {
  value: string
  label: string
}

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
  options: readonly SelectOption[]
  hint?: string
  error?: string
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { id, label, options, hint, error, required, className = '', ...selectProps },
  ref,
) {
  const generatedId = useId()
  const fieldId = id ?? `select-${generatedId}`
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

      <div className="relative mt-1.5">
        <select
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`block h-10 w-full appearance-none rounded-[var(--radius-control)] border bg-input pr-10 pl-3.5 text-sm text-fg shadow-surface transition-colors duration-150 focus:ring-2 focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-fg-disabled ${
            error
              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/25'
              : 'border-border-control hover:border-border-hover focus:border-focus focus:ring-focus/25'
          } ${className}`}
          {...selectProps}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted"
          aria-hidden="true"
        />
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
