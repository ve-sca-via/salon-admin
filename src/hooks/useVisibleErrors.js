import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * When to show a form's errors: for one field after it is left, for all of them
 * after a try to save. `errors` is { field: message } for the current values.
 */
export const useVisibleErrors = (errors) => {
  const [left, setLeft] = useState({});
  const [isShowingAll, setIsShowingAll] = useState(false);
  const formRef = useRef(null);

  return {
    /** Put on the element around the fields. */
    formRef,
    /** Spread on the field: its error once it should be seen, and the blur handler. */
    errorProps: (field) => ({
      error: isShowingAll || left[field] ? errors[field] : undefined,
      onBlur: () => setLeft((previous) => ({ ...previous, [field]: true })),
    }),
    /** True when the form can be saved; otherwise shows every error and goes to the first. */
    checkForm: () => {
      if (Object.keys(errors).length === 0) return true;
      flushSync(() => setIsShowingAll(true));
      formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
      return false;
    },
    reset: () => {
      setLeft({});
      setIsShowingAll(false);
    },
  };
};
