import { createContext, useCallback, useContext, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useConfirm } from '../../hooks/useConfirm';
import { Button } from './Button';

// Open dialogs, top one last. Only the top one reacts to Escape and Tab, and
// the page behind unlocks when the last one closes.
const openDialogs = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const FIELD =
  'input:not([disabled]):not([type="hidden"]):not([type="file"]), select:not([disabled]), textarea:not([disabled])';

const isShown = (el) => !el.checkVisibility || el.checkVisibility();
const shownIn = (dialog, selector) => [...dialog.querySelectorAll(selector)].filter(isShown);

const ModalCloseContext = createContext({ requestClose: () => {}, isBusy: false });

/** Cancel/Close button for a dialog. Asks first when the dialog has unsaved changes. */
export const ModalCloseButton = ({ children = 'Cancel', variant = 'outline', disabled, ...props }) => {
  const { requestClose, isBusy } = useContext(ModalCloseContext);
  return (
    <Button variant={variant} {...props} onClick={requestClose} disabled={disabled || isBusy}>
      {children}
    </Button>
  );
};

/**
 * Dialog. Below sm it is a sheet attached to the bottom of the display; above
 * that it is centred. The title and footer stay put and only the body scrolls,
 * so content inside must not add its own max-height or scrolling.
 *
 *   isDirty       closing asks "Discard your changes?" first
 *   isBusy        a request is running: it cannot be closed
 *   initialFocus  'field' (first input) or 'dialog' for mostly read-only
 *                 content, where the first input may be far down the page
 */
export const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  isDirty = false,
  isBusy = false,
  initialFocus = 'field',
  describedBy,
}) => {
  const titleId = useId();
  const dialogRef = useRef(null);
  const confirm = useConfirm();

  // onClose is usually an inline function. Reading it from a ref keeps the
  // effects below from re-running (and moving focus) on every render.
  const latest = useRef({});
  useEffect(() => {
    latest.current = { onClose, isDirty, isBusy };
  });

  const requestClose = useCallback(async () => {
    if (latest.current.isBusy) return;
    if (latest.current.isDirty) {
      const discard = await confirm({
        title: 'Discard your changes?',
        message: 'What you entered has not been saved.',
        confirmLabel: 'Discard changes',
        cancelLabel: 'Keep editing',
        tone: 'danger',
      });
      if (!discard) return;
    }
    latest.current.onClose();
  }, [confirm]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const dialog = dialogRef.current;
    const opener = document.activeElement;

    const handleKeyDown = (e) => {
      if (openDialogs.at(-1) !== dialog) return;
      if (e.key === 'Escape') {
        requestClose();
      } else if (e.key === 'Tab') {
        const items = shownIn(dialog, FOCUSABLE);
        const [first, last] = [items[0], items.at(-1)];
        const active = document.activeElement;
        const isInside = active !== dialog && dialog.contains(active);
        if (!isInside || active === (e.shiftKey ? first : last)) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
        }
      }
    };

    openDialogs.push(dialog);
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    const target =
      dialog.querySelector('[data-autofocus]') ||
      (initialFocus === 'field' && shownIn(dialog, FIELD)[0]) ||
      dialog;
    target.focus({ preventScroll: true });

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
      if (openDialogs.length === 0) document.body.style.overflow = 'unset';
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [isOpen, initialFocus, requestClose]);

  if (!isOpen) return null;

  const sizes = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-2xl',
    lg: 'sm:max-w-4xl',
    xl: 'sm:max-w-6xl',
  };

  // In <body>, so a dimmed or scrolling list around it cannot clip or fade it.
  return createPortal(
    <ModalCloseContext.Provider value={{ requestClose, isBusy }}>
      <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
        {/* Backdrop */}
        <div className="absolute inset-0 bg-gray-900/50" onClick={requestClose} data-testid="modal-backdrop" />

        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={describedBy}
          tabIndex={-1}
          className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-white text-left shadow-xl outline-none sm:max-h-full sm:rounded-lg ${sizes[size]}`}
        >
          {title && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 py-2 pl-4 pr-2 sm:py-4 sm:pl-6 sm:pr-4">
              <h3 id={titleId} className="min-w-0 truncate text-lg font-medium text-gray-900">{title}</h3>
              <button
                type="button"
                onClick={requestClose}
                disabled={isBusy}
                aria-label="Close dialog"
                className="shrink-0 rounded-lg p-2 text-gray-400 hover:text-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
    </ModalCloseContext.Provider>,
    document.body
  );
};
