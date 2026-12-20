import { createContext, useContext } from 'react';

/** Filled by ConfirmProvider (components/common/ConfirmDialog.jsx). */
export const ConfirmContext = createContext(() => {
  throw new Error('useConfirm needs a <ConfirmProvider> above it');
});

/**
 * Ask before doing something that matters. Resolves to true or false.
 *
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title, message, confirmLabel }))) return;
 *
 * Options: title, message, details (list of consequences), confirmLabel (name
 * the action, never "OK"), cancelLabel, tone ('danger' | 'default') and
 * requireText (must be typed before the confirm button works).
 */
export const useConfirm = () => useContext(ConfirmContext);
