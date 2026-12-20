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

/** Full-size tile from lg up; a compact number + label below it. */
export const StatCard = ({ title, value, icon, trend, trendValue, color = 'blue' }) => {
  const colors = {
    blue: 'from-blue-500 to-blue-600',
    green: 'from-green-500 to-green-600',
    emerald: 'from-emerald-500 to-emerald-600',
    yellow: 'from-yellow-500 to-yellow-600',
    orange: 'from-orange-500 to-orange-600',
    red: 'from-red-500 to-red-600',
    purple: 'from-purple-500 to-purple-600',
    indigo: 'from-indigo-500 to-indigo-600',
    pink: 'from-pink-500 to-pink-600',
    cyan: 'from-cyan-500 to-cyan-600',
  };

  return (
    <div className="min-w-0 rounded-xl bg-white p-2 shadow-sm transition-shadow sm:p-2.5 lg:p-4 xl:p-6 lg:shadow-md lg:hover:shadow-lg">
      <div className="flex items-center justify-between gap-3 max-lg:h-full">
        <div className="flex min-w-0 flex-1 flex-col max-lg:h-full max-lg:justify-between">
          <p className="text-xs font-medium leading-tight text-gray-600 lg:mb-2 lg:text-sm">{title}</p>
          <p
            className={`font-bold text-gray-900 wrap-anywhere max-lg:mt-1 sm:text-xl sm:tracking-normal xl:text-2xl 2xl:text-3xl ${
              String(value).length > 9 ? 'text-sm tracking-tight max-[359px]:text-xs' : 'text-base'
            }`}
          >
            {value}
          </p>
          {trend && (
            <div className="mt-2 flex items-center max-lg:hidden">
              <span className={`text-sm font-medium ${trend === 'up' ? 'text-green-600' : 'text-red-600'}`}>
                {trend === 'up' ? '↑' : '↓'} {trendValue}
              </span>
              <span className="ml-2 text-sm text-gray-500">vs last period</span>
            </div>
          )}
        </div>
        {icon && (
          <div className={`bg-gradient-to-br ${colors[color]} shrink-0 rounded-xl p-3 shadow-md max-lg:hidden 2xl:p-4`}>
            {icon}
          </div>
        )}
      </div>
    </div>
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
