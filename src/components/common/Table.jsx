import { Fragment, useRef } from 'react';
import { SkeletonTable } from './Skeleton';
import { Pagination } from './Pagination';
import { Button } from './Button';
import { ErrorState } from './ErrorState';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';

/**
 * Where a column goes when a row becomes a card (below lg). Same markup as the
 * desktop table, restyled, so there is only ever one copy of each cell.
 *
 *   title    heading of the card, full width, no label
 *   corner   pinned to the top right (a status badge or the ⋮ menu)
 *   thumb    small picture to the left of the title
 *   actions  row of buttons along the bottom of the card
 *   inline   a single button in the last half-width slot
 *   wide     label + value across the full width
 *   hidden   left out on phones (it must be reachable from the row's dialog)
 *   default  label + value, half width
 */
const MOBILE_CELL = {
  title: 'max-lg:order-first max-lg:col-span-2 max-lg:text-base',
  corner: 'max-lg:absolute max-lg:right-3 max-lg:top-3',
  actions:
    'max-lg:order-last max-lg:col-span-2 max-lg:border-t max-lg:border-gray-100 max-lg:pt-2.5 max-lg:[&>div]:w-full max-lg:[&>div>button]:flex-1 max-lg:[&>div>button]:whitespace-nowrap max-lg:[&>div>button]:px-2',
  thumb: 'max-lg:absolute max-lg:left-3 max-lg:top-3',
  inline: 'max-lg:order-last max-lg:flex max-lg:items-end max-lg:justify-end',
  wide: 'max-lg:col-span-2',
  hidden: 'max-lg:hidden',
  default: '',
};
const MOBILE_LABEL =
  'max-lg:before:mb-0.5 max-lg:before:block max-lg:before:text-xs max-lg:before:font-normal max-lg:before:text-gray-500 max-lg:before:content-[attr(data-label)]';

const isActionsColumn = (column) => column.accessor === 'actions' || column.header === 'Actions';

// Desktop: the actions stay in view when a wide table scrolls sideways. The
// line is a shadow because collapsed table borders do not move with the cell.
const STICKY = 'lg:sticky lg:right-0 lg:z-10 lg:shadow-[inset_1px_0_0_#e5e7eb]';

/**
 * Rows of a list, with its loading, error and empty states. For a RTK Query
 * list, get isLoading, isRefreshing, error and onRetry from utils/listState.js.
 * Pass `onClearFilters` while a filter is on, so an empty result offers it.
 *
 * `column.maxWidth` (any CSS width) cuts long text with "…" on desktop; give
 * the full text with `column.title(row)`, and show it in the row's dialog too.
 *
 * `onRowClick(row)` opens the record when the row is clicked, or focused and
 * Enter is pressed. Clicks on links, buttons and menus in the row are left alone.
 */
export const Table = ({
  columns,
  data,
  isLoading,
  isRefreshing = false,
  error,
  onRetry,
  pagination,
  onPageChange,
  emptyText = 'No data available',
  onClearFilters,
  renderExpanded,
  onRowClick,
}) => {
  const topRef = useRef(null);

  if (isLoading) {
    return <SkeletonTable rows={5} columns={columns?.length || 4} />;
  }

  const hasRows = data?.length > 0;

  if (error && !hasRows) {
    return <ErrorState detail={getApiErrorMessage(error)} onRetry={onRetry} />;
  }

  if (!hasRows) {
    return (
      <div className="flex h-40 flex-col items-center justify-center gap-3 text-center text-gray-500 lg:h-64">
        <p>{emptyText}</p>
        {onClearFilters && (
          <Button size="sm" variant="outline" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </div>
    );
  }

  const corner = columns.find((column) => column.mobile === 'corner');
  // Room for what sits in the corner: a ⋮ button, or a status badge of about 12 letters.
  const titleInset = !corner ? '' : corner.header === 'Actions' ? 'max-lg:pr-11' : 'max-lg:pr-24';
  const hasThumb = columns.some((column) => column.mobile === 'thumb');

  // Cards are tall: without this, "Next" would leave a phone at the bottom of the new page.
  const changePage = (page) => {
    onPageChange(page);
    if (topRef.current?.getBoundingClientRect().top < 0) topRef.current.scrollIntoView();
  };

  const openRow = (event, row) => {
    // Menus render in a portal, but React still bubbles their clicks up to the row.
    if (!event.currentTarget.contains(event.target)) return;
    if (event.target.closest('a, button, input, select, textarea, label')) return;
    // Selecting text (to copy a phone number, say) is not a click on the row.
    if (window.getSelection()?.toString()) return;
    onRowClick(row);
  };

  return (
    <div
      ref={topRef}
      className={`scroll-mt-20 transition-opacity lg:overflow-x-auto ${isRefreshing ? 'opacity-60' : ''}`}
      aria-busy={isRefreshing}
      data-scroll-x
    >
      {error && (
        <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>Couldn't refresh this list. You may be seeing older information.</span>
          {onRetry && (
            <Button size="sm" variant="outline" onClick={() => onRetry()}>
              Try again
            </Button>
          )}
        </div>
      )}
      <table className="min-w-full divide-y divide-gray-200 max-lg:block max-lg:divide-y-0">
        <thead className="bg-gray-50 max-lg:hidden">
          <tr>
            {columns.map((column, idx) => (
              <th
                key={idx}
                scope="col"
                className={`bg-gray-50 px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${isActionsColumn(column) ? STICKY : ''}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white max-lg:grid max-lg:gap-3 max-lg:divide-y-0 max-lg:bg-transparent md:max-lg:grid-cols-2">
          {data.map((row, rowIdx) => {
            const expanded = renderExpanded?.(row);
            return (
              <Fragment key={row.id ?? rowIdx}>
                <tr
                  onClick={onRowClick ? (event) => openRow(event, row) : undefined}
                  onKeyDown={onRowClick ? (event) => event.key === 'Enter' && event.target === event.currentTarget && onRowClick(row) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={`group/row ${onRowClick ? 'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset max-lg:active:bg-gray-50' : ''} max-lg:relative max-lg:grid max-lg:grid-flow-dense max-lg:grid-cols-2 max-lg:content-start max-lg:gap-x-3 max-lg:gap-y-2.5 max-lg:rounded-xl max-lg:border max-lg:border-gray-200 max-lg:bg-white max-lg:p-3 lg:hover:bg-gray-50`}
                >
                  {columns.map((column, colIdx) => {
                    const place = column.mobile || 'default';
                    const isLabelled = place === 'default' || place === 'wide';
                    const isActions = isActionsColumn(column);
                    return (
                      <td
                        key={colIdx}
                        data-label={isLabelled ? column.header : undefined}
                        title={column.title?.(row) || undefined}
                        style={column.maxWidth ? { '--cell-max': column.maxWidth } : undefined}
                        className={`text-sm text-gray-900 max-lg:min-w-0 max-lg:wrap-anywhere lg:px-4 lg:py-3 ${
                          column.wrap ? '' : 'lg:whitespace-nowrap'
                        } ${isActions ? `${STICKY} lg:bg-white lg:group-hover/row:bg-gray-50` : ''} ${
                          column.maxWidth ? 'lg:max-w-(--cell-max) lg:truncate lg:[&_div]:truncate' : ''
                        } ${MOBILE_CELL[place]} ${isLabelled ? MOBILE_LABEL : ''} ${
                          place === 'title' ? titleInset : ''
                        } ${place === 'title' && hasThumb ? 'max-lg:min-h-12 max-lg:pl-15' : ''}`}
                      >
                        {column.cell ? column.cell(row) : row[column.accessorKey]}
                      </td>
                    );
                  })}
                </tr>
                {expanded && (
                  <tr className="max-lg:col-span-full max-lg:block">
                    <td colSpan={columns.length} className="bg-gray-50 p-0 max-lg:block max-lg:rounded-xl">
                      {expanded}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      <Pagination pagination={pagination} onPageChange={changePage} />
    </div>
  );
};
