import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { 
  useGetPendingSalonsQuery,
  salonApi 
} from '../../services/api/salonApi';
import { adminApi } from '../../services/api/adminApi';
import { userApi } from '../../services/api/userApi';
import { appointmentApi } from '../../services/api/appointmentApi';
import { careerApi } from '../../services/api/careerApi';
import { partnerApi } from '../../services/api/partnerApi';
import { serviceCategoryApi } from '../../services/api/serviceCategoryApi';
import { configApi } from '../../services/api/configApi';
import { productApi } from '../../services/api/productApi';
import { productOrderApi } from '../../services/api/productOrderApi';
import { couponApi } from '../../services/api/couponApi';
import { bannerApi } from '../../services/api/bannerApi';
import { blogApi } from '../../services/api/blogApi';
import { notificationApi } from '../../services/api/notificationApi';
import { useDispatch } from 'react-redux';
import { useFeatures } from '../../hooks/useFeatures';
import { NAV_GROUPS, isActivePath } from './navItems';
import { TONES } from '../../config/constants';

/** Fixed column from lg up. Below that, a drawer controlled by MainLayout. */
export const Sidebar = ({ isOpen = false, onClose }) => {
  const location = useLocation();
  const closeRef = useRef(null);
  const navRef = useRef(null);

  // While the drawer is open: lock the page behind it, and let Escape close it.
  useEffect(() => {
    if (!isOpen) return undefined;

    const opener = document.activeElement;
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
      opener?.focus?.();
    };
  }, [isOpen, onClose]);

  const dispatch = useDispatch();
  
  // Use RTK Query to fetch pending salons
  const { data: pendingSalonsData } = useGetPendingSalonsQuery(
    { limit: 100 },
    // Refresh the badge so new submissions show up without a reload.
    { pollingInterval: 60_000, skipPollingIfUnfocused: true }
  );
  const pendingCount = pendingSalonsData?.data?.length || 0;

  // Drives which gated nav items render. Cosmetic only — the backend 404s on
  // the matching routes regardless of what the sidebar shows.
  const { isEnabled, isInternalOnly, isInternal } = useFeatures();
  
  const isActive = (path) => isActivePath(path, location.pathname);

  // Keep the current item in view in a list that scrolls.
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [location.pathname, isOpen]);

  // Prefetch handlers for instant navigation
  const handlePrefetch = (path) => {
    // Prefetch data based on the route
    switch (path) {
      case '/':
        dispatch(adminApi.util.prefetch('getDashboardStats', undefined, { force: false }));
        break;
      case '/pending-salons':
        dispatch(salonApi.util.prefetch('getPendingSalons', {}, { force: false }));
        break;
      case '/salons':
        dispatch(salonApi.util.prefetch('getAllSalons', {}, { force: false }));
        break;
      case '/users':
        dispatch(userApi.util.prefetch('getAllUsers', {}, { force: false }));
        break;
      case '/appointments':
        dispatch(appointmentApi.util.prefetch('getAllAppointments', {}, { force: false }));
        break;
      case '/career-applications':
        dispatch(careerApi.util.prefetch('getCareerApplications', {}, { force: false }));
        break;
      case '/partner-requests':
        dispatch(partnerApi.util.prefetch('getPartnerRequests', {}, { force: false }));
        break;
      case '/services':
        dispatch(serviceCategoryApi.util.prefetch('getAllServiceCategories', {}, { force: false }));
        break;
      case '/rm-management':
        dispatch(userApi.util.prefetch('getAllRMs', {}, { force: false }));
        break;
      case '/system-config':
        dispatch(configApi.util.prefetch('getSystemConfigs', undefined, { force: false }));
        break;
      case '/products':
        dispatch(productApi.util.prefetch('getAllProducts', {}, { force: false }));
        break;
      case '/shop':
        dispatch(productApi.util.prefetch('getShopCategories', undefined, { force: false }));
        break;
      case '/banners':
        dispatch(bannerApi.util.prefetch('getAllBanners', undefined, { force: false }));
        break;
      case '/product-orders':
        dispatch(productOrderApi.util.prefetch('getAllProductOrders', undefined, { force: false }));
        break;
      case '/coupons':
        dispatch(couponApi.util.prefetch('getCoupons', {}, { force: false }));
        break;
      case '/blog':
        dispatch(blogApi.util.prefetch('getAllBlogPosts', {}, { force: false }));
        break;
      case '/notifications':
        dispatch(notificationApi.util.prefetch('getCampaigns', { page: 1, pageSize: 20, status: undefined }, { force: false }));
        break;
      default:
        break;
    }
  };

  // Fails closed: while the feature map is loading, `isEnabled` returns false
  // and gated items stay hidden rather than flashing into view.
  const isVisible = (item) => {
    if (item.internalOnly) return isInternal;
    if (item.feature) return isEnabled(item.feature);
    return true;
  };
  const groups = NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter(isVisible) })).filter(
    (group) => group.items.length > 0
  );
  const badges = { pendingSalons: pendingCount };

  return (
    <>
    {isOpen && (
      <div className="fixed inset-0 z-40 bg-gray-900/50 lg:hidden" onClick={onClose} aria-hidden="true" />
    )}
    <div
      id="admin-sidebar"
      className={`flex w-64 flex-col border-r border-gray-200 bg-white shadow-sm max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:w-72 max-lg:max-w-[85vw] max-lg:transition-[translate,visibility] max-lg:duration-200 motion-reduce:transition-none lg:h-screen lg:shrink-0 ${
        isOpen ? '' : 'max-lg:invisible max-lg:-translate-x-full'
      }`}
    >
      {/* Logo */}
      <div className="relative flex h-14 shrink-0 items-center justify-center border-b border-gray-200 bg-gradient-to-r from-orange-500 to-orange-600 lg:h-16">
        <span className="text-xl font-display font-bold text-white">Lubist</span>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="absolute right-2 rounded-lg p-2.5 text-white hover:bg-white/15 lg:hidden"
        >
          <X className="h-6 w-6" />
        </button>
      </div>

      {/* Navigation */}
      <nav ref={navRef} aria-label="Main" className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        {groups.map((group) => (
          <div key={group.label ?? 'top'} role="group" aria-label={group.label ?? undefined} className="mb-2">
            {group.label && (
              <p aria-hidden="true" className="px-3 pb-1 pt-2 text-xs font-semibold text-gray-500">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const active = isActive(item.path);
              const badge = badges[item.badge] || 0;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onMouseEnter={() => handlePrefetch(item.path)}
                  onFocus={() => handlePrefetch(item.path)}
                  onClick={onClose}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 items-center justify-between rounded-lg px-3 py-1.5 text-sm font-medium transition-colors lg:min-h-9 ${
                    active
                      ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md'
                      : 'text-gray-700 hover:bg-orange-50 hover:text-[#f89c02]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={`rounded-md p-1 ${active ? 'bg-white/20 text-white' : TONES[item.tone]}`}>
                      <item.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span>{item.label}</span>
                    {/* Staff-only marker: this item is on screen because you are
                        internal, and the client cannot see it. */}
                    {item.feature && isInternalOnly(item.feature) && (
                      <span
                        title="Internal only - hidden from the client"
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          active ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Internal
                      </span>
                    )}
                  </span>
                  {badge > 0 && (
                    <span className="rounded-full bg-[#f89c02] px-2 py-0.5 text-xs font-semibold text-white">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-gray-200 max-lg:hidden">
        <div className="text-xs text-gray-500 text-center font-body">
          © {new Date().getFullYear()} Lubist Admin
        </div>
      </div>
    </div>
    </>
  );
};
