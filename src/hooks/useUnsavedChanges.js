import { createContext, useContext, useEffect } from 'react';

/**
 * Provided by MainLayout.
 *   setUnsaved(bool)  the page on screen has (or no longer has) unsaved changes
 *   confirmLeave()    resolves to true when it is fine to leave the page
 */
export const UnsavedChangesContext = createContext({
  setUnsaved: () => {},
  confirmLeave: async () => true,
});

/**
 * Ask before leaving this page while `isUnsaved` is true: through any link in
 * the app (caught in MainLayout), or by closing or reloading the tab.
 * The browser's Back button is not covered: that needs a different router.
 */
export const useUnsavedChanges = (isUnsaved) => {
  const { setUnsaved } = useContext(UnsavedChangesContext);

  useEffect(() => {
    if (!isUnsaved) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    setUnsaved(true);
    window.addEventListener('beforeunload', handler);
    return () => {
      setUnsaved(false);
      window.removeEventListener('beforeunload', handler);
    };
  }, [isUnsaved, setUnsaved]);
};
