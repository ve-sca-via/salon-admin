import { Button } from './Button';

/** Shown in place of content that failed to load. Never show an empty list or a zero instead. */
export const ErrorState = ({ message = "This couldn't be loaded", detail, onRetry, className = '' }) => (
  <div role="alert" className={`p-6 text-center lg:p-8 ${className}`}>
    <p className="font-medium text-gray-900">{message}</p>
    {detail && <p className="mt-1 text-sm text-gray-600 wrap-anywhere">{detail}</p>}
    {onRetry && (
      <Button className="mt-3" onClick={() => onRetry()} size="sm" variant="outline">
        Try again
      </Button>
    )}
  </div>
);
