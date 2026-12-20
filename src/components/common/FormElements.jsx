import { useId } from 'react';

const CONTROL =
  'w-full px-3 py-2 bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:text-gray-600';

// Each control gets a generated id so its <label> can point at it. Without the
// association the visible label is decoration: screen readers announce the
// field as unlabelled, and clicking the label doesn't focus the input. An
// explicit `id` prop still wins. `help` and `error` are announced with it.
const Field = ({ label, error, help, className, id, children }) => {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const helpId = help ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-gray-700 mb-1">
          {label}
        </label>
      )}
      {children({
        id: fieldId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': [errorId, helpId].filter(Boolean).join(' ') || undefined,
        className: `${CONTROL} ${error ? 'border-red-500' : 'border-gray-300'} ${className}`,
      })}
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-600">{error}</p>
      )}
      {help && (
        <p id={helpId} className="mt-1 text-xs text-gray-500">{help}</p>
      )}
    </div>
  );
};

export const Input = ({ label, error, help, className = '', id, ...props }) => (
  <Field label={label} error={error} help={help} className={className} id={id}>
    {(control) => <input {...control} {...props} />}
  </Field>
);

export const Select = ({ label, error, help, options, className = '', id, ...props }) => (
  <Field label={label} error={error} help={help} className={className} id={id}>
    {(control) => (
      <select {...control} {...props}>
        {options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    )}
  </Field>
);

export const Textarea = ({ label, error, help, className = '', rows = 3, id, ...props }) => (
  <Field label={label} error={error} help={help} className={className} id={id}>
    {(control) => <textarea rows={rows} {...control} {...props} />}
  </Field>
);
