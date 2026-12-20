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

/** Fixed column from lg up. Below that, a drawer controlled by MainLayout. */
export const Sidebar = ({ isOpen = false, onClose }) => {
  const location = useLocation();
  const closeRef = useRef(null);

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
  
  // Sub-routes (e.g. /blog/:postId/edit) keep their parent nav item highlighted.
  const isActive = (path) =>
    location.pathname === path || (path !== '/' && location.pathname.startsWith(`${path}/`));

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

  const menuItems = [
    {
      path: '/',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
        </svg>
      ),
      label: 'Dashboard',
    },
    {
      path: '/pending-salons',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      label: 'Pending Salons',
      badge: pendingCount,
      badgeColor: 'bg-[#f89c02]',
    },
    {
      path: '/salons',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
      label: 'Salons',
    },
    {
      path: '/users',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
      label: 'Users',
    },
    {
      path: '/rm-management',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
      label: 'RM Management',
    },
    {
      path: '/appointments',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      label: 'Appointments',
    },
    {
      path: '/career-applications',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      ),
      label: 'Career Applications',
    },
    {
      path: '/partner-requests',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11v4m-2-2h4" />
        </svg>
      ),
      label: 'Partner Requests',
    },
    {
      path: '/services',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      ),
      label: 'Services',
    },
    {
      path: '/products',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
      label: 'Products',
    },
    {
      path: '/banners',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      label: 'Home Banners',
    },
    {
      path: '/notifications',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      ),
      label: 'Notifications',
      // Gated: hidden until the 'push_notifications' feature is enabled for the client.
      feature: 'push_notifications',
    },
    {
      path: '/product-orders',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
        </svg>
      ),
      label: 'Product Orders',
    },
    {
      path: '/coupons',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" />
        </svg>
      ),
      label: 'Coupons',
    },
    {
      path: '/blog',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      ),
      label: 'Blog',
      // Gated: hidden until the 'blog' feature is enabled for the client.
      feature: 'blog',
    },
    {
      path: '/system-config',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
      label: 'Settings',
    },
    {
      path: '/feature-flags',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" />
        </svg>
      ),
      label: 'Feature Flags',
      // Never flag-gated, always internal-only: a flags screen visible to the
      // client would list every feature built but not yet sold.
      internalOnly: true,
    },
  ];

  // Fails closed: while the feature map is loading, `isEnabled` returns false
  // and gated items stay hidden rather than flashing into view.
  const visibleItems = menuItems.filter((item) => {
    if (item.internalOnly) return isInternal;
    if (item.feature) return isEnabled(item.feature);
    return true;
  });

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
        <h1 className="text-xl font-display font-bold text-white">Lubist</h1>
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
      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto overscroll-contain lg:py-4">
        {visibleItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            onMouseEnter={() => handlePrefetch(item.path)}
            onFocus={() => handlePrefetch(item.path)}
            onClick={onClose}
            aria-current={isActive(item.path) ? 'page' : undefined}
            className={`flex items-center justify-between px-4 py-3 text-sm font-medium rounded-lg transition-all ${
              isActive(item.path)
                ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md'
                : 'text-gray-700 hover:bg-orange-50 hover:text-[#f89c02]'
            }`}
          >
            <div className="flex items-center space-x-3">
              <div className={isActive(item.path) ? 'text-white' : 'text-gray-600'}>
                {item.icon}
              </div>
              <span className={isActive(item.path) ? 'text-white' : 'text-gray-700'}>
                {item.label}
              </span>
              {/* Staff-only marker: this item is on screen because you are
                  internal, and the client cannot see it. */}
              {item.feature && isInternalOnly(item.feature) && (
                <span
                  title="Internal only - hidden from the client"
                  className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded ${
                    isActive(item.path)
                      ? 'bg-white/25 text-white'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Internal
                </span>
              )}
            </div>
            {item.badge > 0 && (
              <span className={`px-2 py-1 text-xs font-semibold text-white rounded-full transition-all ${item.badgeColor || 'bg-red-500'}`}>
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            )}
          </Link>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-gray-200 max-lg:hidden">
        <div className="text-xs text-gray-500 text-center font-body">
          © 2025 Lubist Admin
        </div>
      </div>
    </div>
    </>
  );
};
