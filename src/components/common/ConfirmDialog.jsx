import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ConfirmContext } from '../../hooks/useConfirm';
import { Button } from './Button';
import { Input } from './FormElements';
import { Modal } from './Modal';

export const ConfirmDialog = ({ isOpen, options, onAnswer }) => {
  const {
    title,
    message,
    details,
    confirmLabel = 'Continue',
    cancelLabel = 'Cancel',
    tone = 'default',
    requireText,
  } = options;
  const [typed, setTyped] = useState('');
  const bodyId = useId();
  const isDanger = tone === 'danger';

  useEffect(() => {
    if (isOpen) setTyped('');
  }, [isOpen, options]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => onAnswer(false)}
      title={title}
      size="sm"
      describedBy={bodyId}
      footer={
        <div className="form-actions">
          <Button
            variant="outline"
            onClick={() => onAnswer(false)}
            data-autofocus={isDanger ? '' : undefined}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={isDanger ? 'danger' : 'primary'}
            onClick={() => onAnswer(true)}
            disabled={Boolean(requireText) && typed.trim() !== requireText}
            data-autofocus={isDanger ? undefined : ''}
          >
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="flex gap-3">
        {isDanger && <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />}
        <div className="min-w-0 flex-1 space-y-3 text-sm text-gray-700 wrap-anywhere">
          <div id={bodyId} className="space-y-3">
            {message && <p>{message}</p>}
            {details?.length > 0 && (
              <ul className="list-disc space-y-1 pl-5">
                {details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
          {requireText && (
            <Input
              label={`Type ${requireText} to confirm`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
            />
          )}
        </div>
      </div>
    </Modal>
  );
};

/** Holds the one confirmation dialog of the app. Use it through useConfirm(). */
export const ConfirmProvider = ({ children }) => {
  const [request, setRequest] = useState({ isOpen: false, options: {} });
  const resolveRef = useRef(null);

  const answer = useCallback((result) => {
    resolveRef.current?.(result);
    resolveRef.current = null;
    setRequest((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        // A second question replaces the first, which counts as "no".
        resolveRef.current?.(false);
        resolveRef.current = resolve;
        setRequest({ isOpen: true, options });
      }),
    []
  );

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <ConfirmDialog isOpen={request.isOpen} options={request.options} onAnswer={answer} />
    </ConfirmContext.Provider>
  );
};
