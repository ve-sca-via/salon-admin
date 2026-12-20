import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useConfirm } from '../../hooks/useConfirm';
import { UnsavedChangesContext } from '../../hooks/useUnsavedChanges';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

/** The link a plain click would follow inside this tab, or null. */
const internalLink = (event) => {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target.closest?.('a[href]');
  if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return null;
  if (link.origin !== window.location.origin || link.pathname === window.location.pathname) return null;
  return link;
};

/**
 * Below lg the page itself scrolls (so the browser's address bar can collapse)
 * and the sidebar is a drawer. From lg up the sidebar is fixed beside a
 * scrolling <main>.
 */
export const MainLayout = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { pathname } = useLocation();

  const navigate = useNavigate();
  const confirm = useConfirm();
  const hasUnsaved = useRef(false);
  const mainRef = useRef(null);

  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  const unsavedChanges = useMemo(
    () => ({
      setUnsaved: (value) => {
        hasUnsaved.current = value;
      },
      confirmLeave: async () =>
        !hasUnsaved.current ||
        confirm({
          title: 'Leave without saving?',
          message: 'Your changes on this page will be lost.',
          confirmLabel: 'Leave page',
          cancelLabel: 'Stay',
          tone: 'danger',
        }),
    }),
    [confirm]
  );

  // Catches the click before the link does, so every link is covered.
  const handleLinkClick = async (event) => {
    const link = hasUnsaved.current && internalLink(event);
    if (!link) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenu();
    if (await unsavedChanges.confirmLeave()) navigate(link.pathname + link.search + link.hash);
  };

  // A new screen starts at the top, with the drawer out of the way.
  useEffect(() => {
    setIsMenuOpen(false);
    if (window.scrollY > 0) window.scrollTo(0, 0);
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [pathname]);

  return (
    <UnsavedChangesContext.Provider value={unsavedChanges}>
    <div className="bg-[#f5f8fe] max-lg:min-h-dvh lg:flex lg:h-screen" onClickCapture={handleLinkClick}>
      <Sidebar isOpen={isMenuOpen} onClose={closeMenu} />
      <div className="flex min-w-0 flex-col lg:flex-1 lg:overflow-hidden">
        <Header isMenuOpen={isMenuOpen} onOpenMenu={() => setIsMenuOpen(true)} />
        <main ref={mainRef} className="min-w-0 p-3 sm:p-4 lg:flex-1 lg:overflow-y-auto lg:p-6">
          <div className="mx-auto w-full max-w-screen-2xl">
            {/* Only the page waits for its code; the menu and header stay put. */}
            <Suspense fallback={<LoadingSpinner size="lg" className="min-h-[50vh]" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
    </UnsavedChangesContext.Provider>
  );
};
