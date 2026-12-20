/**
 * Title row at the top of a screen. On a phone the title and its button share
 * one line and the subtitle is dropped, so the real content starts sooner.
 */
export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="flex items-center justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-xl font-bold text-gray-900 lg:text-2xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-gray-500 max-sm:hidden">{subtitle}</p>}
    </div>
    {actions && <div className="flex shrink-0 gap-2 max-sm:*:px-3 max-sm:*:text-sm">{actions}</div>}
  </div>
);
