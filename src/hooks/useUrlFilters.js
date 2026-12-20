import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * List filters kept in the address, so another page can link to a filtered
 * list. `schema` is { name: (value) => isKnown } and must not change between
 * renders. A missing or unknown value reads as ''.
 *
 *   const [filters, setFilters] = useUrlFilters(FILTERS);
 *   setFilters({ status: 'paid' });   // '' removes it
 */
export const useUrlFilters = (schema) => {
  const [params, setParams] = useSearchParams();

  const filters = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(schema).map(([name, isKnown]) => {
          const value = params.get(name) || '';
          return [name, value && isKnown(value) ? value : ''];
        })
      ),
    [params, schema]
  );

  const setFilters = useCallback(
    (changes) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [name, value] of Object.entries(changes)) {
            if (value) next.set(name, value);
            else next.delete(name);
          }
          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  return [filters, setFilters];
};
