/**
 * Turn a RTK Query list result into what a list screen should show.
 *
 * While new arguments load (next page, another filter) the old rows stay,
 * dimmed. Once the request settles only rows for the current arguments count,
 * so a failed filter never leaves another filter's rows on display.
 *
 *   const { data, tableProps } = listState(useGetThingsQuery(args));
 *   <Table {...tableProps} data={data?.items || []} />
 */
export const listState = ({ data, currentData, isFetching, error, refetch }) => {
  const shown = currentData ?? (isFetching ? data : undefined);
  return {
    data: shown,
    tableProps: {
      isLoading: isFetching && !shown,
      isRefreshing: isFetching && Boolean(shown),
      error: isFetching ? undefined : error,
      onRetry: refetch,
    },
  };
};
