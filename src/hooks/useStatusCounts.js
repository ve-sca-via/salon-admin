const useCount = (useListQuery, status, search) => {
  const { currentData, isLoading } = useListQuery({ status, search: search || undefined, skip: 0, limit: 1 });
  return { count: currentData?.total ?? '—', isLoading };
};

/**
 * How many records there are in all and in each of three statuses, for the
 * tiles above a list. Each number is the server's `total` (asking for one row),
 * so it covers every page and not only the one on screen. The same search
 * applies; a number that could not be loaded is "—", never 0.
 */
export const useStatusCounts = (useListQuery, [first, second, third], search) => {
  const all = useCount(useListQuery, undefined, search);
  const a = useCount(useListQuery, first, search);
  const b = useCount(useListQuery, second, search);
  const c = useCount(useListQuery, third, search);

  return {
    isLoading: all.isLoading || a.isLoading || b.isLoading || c.isLoading,
    total: all.count,
    [first]: a.count,
    [second]: b.count,
    [third]: c.count,
  };
};
