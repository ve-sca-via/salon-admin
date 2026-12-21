import { Link } from 'react-router-dom';
import { TONES } from '../../config/constants';

/**
 * `flush` is for cards that hold a Table: below lg the rows are cards
 * themselves, so the outer card gives up its frame and padding.
 */
export const Card = ({ title, subtitle, children, className = '', actions, flush = false }) => {
  return (
    <div
      className={`bg-white rounded-xl shadow-md ${flush ? 'max-lg:bg-transparent max-lg:shadow-none' : ''} ${className}`}
    >
      {(title || actions) && (
        <div className="px-3 py-3 border-b border-gray-200 sm:px-4 lg:px-6 lg:py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              {title && <h3 className="text-base font-semibold text-gray-900 lg:text-lg">{title}</h3>}
              {subtitle && <p className="mt-1 text-sm text-gray-600 max-sm:hidden">{subtitle}</p>}
            </div>
            {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
          </div>
        </div>
      )}
      <div className={flush ? 'lg:px-6 lg:py-4' : 'p-3 sm:p-4 lg:px-6 lg:py-4'}>{children}</div>
    </div>
  );
};

/** One headline number. With `to` the whole card is a link; without it, it is plain. */
export const StatCard = ({ title, value, caption, to, icon: Icon, tone = 'gray', className = '' }) => {
  const content = (
    <>
      <div className="min-w-0">
        <p className="text-xs font-medium leading-tight text-gray-600 lg:text-sm">{title}</p>
        <p className="mt-1 text-xl font-bold text-gray-900 wrap-anywhere lg:text-2xl">{value}</p>
        {caption && <p className="text-xs text-gray-500 lg:text-sm">{caption}</p>}
      </div>
      {Icon && (
        <span className={`shrink-0 rounded-lg p-2 max-sm:hidden ${TONES[tone]}`}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      )}
    </>
  );
  const box = `flex min-w-0 items-start justify-between gap-3 rounded-xl bg-white p-3 shadow-sm lg:p-4 lg:shadow-md ${className}`;

  if (!to) return <div className={box}>{content}</div>;
  return (
    <Link
      to={to}
      className={`${box} transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500`}
    >
      {content}
    </Link>
  );
};

/**
 * Small counts above a list. One slim four-across strip on a phone, separate
 * tiles from lg up. items: [{ label, value, className }]
 */
export const StatStrip = ({ items, isLoading = false }) => (
  <dl className="grid grid-cols-4 rounded-xl bg-white shadow-sm max-lg:divide-x max-lg:divide-gray-100 lg:gap-4 lg:bg-transparent lg:shadow-none">
    {items.map(({ label, value, className = 'text-gray-900' }) => (
      <div
        key={label}
        className="flex min-w-0 flex-col-reverse justify-end px-1 py-2 text-center lg:rounded-xl lg:bg-white lg:px-6 lg:py-4 lg:text-left lg:shadow-md"
      >
        <dd className={`text-lg font-bold wrap-anywhere lg:text-2xl ${className}`}>
          {isLoading ? <span className="inline-block h-6 w-8 animate-pulse rounded bg-gray-200" /> : value}
        </dd>
        <dt className="line-clamp-2 text-xs leading-tight text-gray-600 wrap-anywhere lg:text-sm">{label}</dt>
      </div>
    ))}
  </dl>
);
