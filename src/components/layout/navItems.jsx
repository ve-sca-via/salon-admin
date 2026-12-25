import {
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Flag,
  Handshake,
  Hourglass,
  Image,
  LayoutDashboard,
  Package,
  Scissors,
  Settings,
  ShoppingBag,
  ShoppingBasket,
  Store,
  TicketPercent,
  UserRound,
  Users,
} from 'lucide-react';

/**
 * Every screen in the sidebar, in its group. The header reads the same list for
 * "Operations › Salons", so a new screen is added here only.
 *
 *   feature       hidden until this feature is enabled for the client
 *   internalOnly  hidden from everyone but internal staff
 *   badge         which live count the sidebar shows beside it
 *   tone          the area's colour (TONES), also used by that screen's PageHeader
 */
export const NAV_GROUPS = [
  {
    label: null,
    items: [
      {
        path: '/',
        icon: LayoutDashboard,
        tone: 'cyan',
        label: 'Dashboard',
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        path: '/pending-salons',
        icon: Hourglass,
        tone: 'violet',
        label: 'Pending Salons',
        badge: 'pendingSalons',
      },
      {
        path: '/salons',
        icon: Store,
        tone: 'violet',
        label: 'Salons',
      },
      {
        path: '/appointments',
        icon: CalendarDays,
        tone: 'blue',
        label: 'Appointments',
      },
      {
        path: '/product-orders',
        icon: ShoppingBag,
        tone: 'pink',
        label: 'Product Orders',
      },
    ],
  },
  {
    label: 'People',
    items: [
      {
        path: '/users',
        icon: Users,
        tone: 'indigo',
        label: 'Users',
      },
      {
        path: '/rm-management',
        icon: UserRound,
        tone: 'amber',
        label: 'RM Management',
      },
      {
        path: '/partner-requests',
        icon: Handshake,
        tone: 'teal',
        label: 'Partner Requests',
      },
      {
        path: '/career-applications',
        icon: BriefcaseBusiness,
        tone: 'rose',
        label: 'Career Applications',
      },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      {
        path: '/services',
        icon: Scissors,
        tone: 'orange',
        label: 'Services',
      },
      {
        path: '/products',
        icon: Package,
        tone: 'pink',
        label: 'Products',
      },
      {
        path: '/coupons',
        icon: TicketPercent,
        tone: 'emerald',
        label: 'Coupons',
      },
      {
        path: '/shop',
        icon: ShoppingBasket,
        tone: 'pink',
        label: 'Shop',
      },
    ],
  },
  {
    label: 'Content',
    items: [
      {
        path: '/banners',
        icon: Image,
        tone: 'sky',
        label: 'Banners',
      },
      {
        path: '/blog',
        icon: BookOpen,
        tone: 'sky',
        label: 'Blog',
        // Gated: hidden until the 'blog' feature is enabled for the client.
        feature: 'blog',
      },
      {
        path: '/notifications',
        icon: Bell,
        tone: 'sky',
        label: 'Notifications',
        // Gated: hidden until the 'push_notifications' feature is enabled for the client.
        feature: 'push_notifications',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        path: '/system-config',
        icon: Settings,
        tone: 'gray',
        label: 'Settings',
      },
      {
        path: '/feature-flags',
        icon: Flag,
        tone: 'gray',
        label: 'Feature Flags',
        // Never flag-gated, always internal-only: a flags screen visible to the
        // client would list every feature built but not yet sold.
        internalOnly: true,
      },
    ],
  },
];

/** Sub-screens (e.g. /blog/:postId/edit) belong to their parent item. */
export const isActivePath = (path, pathname) =>
  pathname === path || (path !== '/' && pathname.startsWith(`${path}/`));

/** { group, label, icon, tone } for the current screen, or null when it has no place here. */
export const findNavItem = (pathname) => {
  // Opened from the dashboard, so it has no sidebar entry of its own.
  if (pathname === '/activity') return { group: 'Dashboard', label: 'Recent activity', icon: LayoutDashboard, tone: 'cyan' };
  for (const group of NAV_GROUPS) {
    const item = group.items.find(({ path }) => isActivePath(path, pathname));
    if (item) return { group: group.label, label: item.label, icon: item.icon, tone: item.tone };
  }
  return null;
};
