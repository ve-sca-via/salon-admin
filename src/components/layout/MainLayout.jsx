import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

/**
 * Below lg the page itself scrolls (so the browser's address bar can collapse)
 * and the sidebar is a drawer. From lg up the sidebar is fixed beside a
 * scrolling <main>.
 */
export const MainLayout = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { pathname } = useLocation();

  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  // A new screen starts at the top, with the drawer out of the way.
  useEffect(() => {
    setIsMenuOpen(false);
    if (window.scrollY > 0) window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="bg-[#f5f8fe] max-lg:min-h-dvh lg:flex lg:h-screen">
      <Sidebar isOpen={isMenuOpen} onClose={closeMenu} />
      <div className="flex min-w-0 flex-col lg:flex-1 lg:overflow-hidden">
        <Header isMenuOpen={isMenuOpen} onOpenMenu={() => setIsMenuOpen(true)} />
        <main className="min-w-0 p-3 sm:p-4 lg:flex-1 lg:overflow-y-auto lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
