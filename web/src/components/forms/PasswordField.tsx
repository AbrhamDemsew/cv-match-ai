import { Eye, EyeOff } from 'lucide-react'
import { forwardRef, useId, useState, type InputHTMLAttributes } from 'react'
import { FormField } from './FormField'

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string
  hint?: string
  error?: string
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField({ id, label, hint, error, ...inputProps }, ref) {
    const generatedId = useId()
    const inputId = id ?? `password-${generatedId}`
    const [isVisible, setIsVisible] = useState(false)
    const actionLabel = `${isVisible ? 'Hide' : 'Show'} ${label.toLowerCase()}`

    return (
      <FormField
        ref={ref}
        id={inputId}
        label={label}
        hint={hint}
        error={error}
        type={isVisible ? 'text' : 'password'}
        trailing={
          <button
            type="button"
            onClick={() => setIsVisible((visible) => !visible)}
            className="grid size-8 cursor-pointer place-items-center rounded-md text-fg-muted transition-colors duration-150 hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-focus"
            aria-label={actionLabel}
            aria-pressed={isVisible}
            aria-controls={inputId}
            title={actionLabel}
          >
            {isVisible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        }
        {...inputProps}
      />
    )
  },
)
