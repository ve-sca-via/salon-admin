import { useLocation } from 'react-router-dom';
import { TONES } from '../../config/constants';
import { findNavItem } from '../layout/navItems';

/**
 * Title row at the top of a screen. On a phone the title and its button share
 * one line and the subtitle is dropped, so the real content starts sooner.
 * The icon and its colour are the screen's sidebar entry's, unless given.
 */
export const PageHeader = ({ title, subtitle, actions, icon, tone }) => {
  const nav = findNavItem(useLocation().pathname);
  const Icon = icon || nav?.icon;
  const colour = TONES[tone || nav?.tone || 'gray'];
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {Icon && (
          <span className={`shrink-0 rounded-xl p-2 lg:p-2.5 ${colour}`}>
            <Icon className="h-5 w-5 lg:h-6 lg:w-6" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-gray-900 wrap-anywhere lg:text-2xl">{title}</h1>
          {subtitle && <div className="mt-1 text-sm text-gray-500 max-sm:hidden">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 gap-2 max-sm:*:px-3 max-sm:*:text-sm">{actions}</div>}
    </div>
  );
};
