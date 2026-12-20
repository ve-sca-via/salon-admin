import { useEffect, useId } from 'react';

/**
 * Dialog. Below sm it is a sheet attached to the bottom of the display; above
 * that it is centred. The title and footer stay put and only the body scrolls,
 * so content inside must not add its own max-height or scrolling.
 */
export const Modal = ({ isOpen, onClose, title, children, footer, size = 'md' }) => {
  const titleId = useId();

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-2xl',
    lg: 'sm:max-w-4xl',
    xl: 'sm:max-w-6xl',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-gray-900/50" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white text-left shadow-xl sm:max-h-full sm:rounded-lg ${sizes[size]}`}
      >
        {title && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 py-2 pl-4 pr-2 sm:py-4 sm:pl-6 sm:pr-4">
            <h3 id={titleId} className="min-w-0 truncate text-lg font-medium text-gray-900">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="shrink-0 rounded-lg p-2 text-gray-400 hover:text-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">{children}</div>

        {footer && (
          <div className="shrink-0 border-t border-gray-200 bg-gray-50 px-4 py-3 sm:px-6 sm:py-4">{footer}</div>
        )}
      </div>
    </div>
  );
};
