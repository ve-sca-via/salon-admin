import { useSelector, useDispatch } from 'react-redux';
import { Menu } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useContext, useState, useEffect, useRef } from 'react';
import { logout as logoutAction } from '../../store/slices/authSlice';
import { toast } from 'react-toastify';
import { logout as apiLogout } from '../../services/api/authApi';
import { clearAuthStorage } from '../../utils/session';
import { configApi } from '../../services/api/configApi';
import { persistor } from '../../store/store';
import { UnsavedChangesContext } from '../../hooks/useUnsavedChanges';
import { findNavItem } from './navItems';

export const Header = ({ isMenuOpen = false, onOpenMenu }) => {
  const { user } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { confirmLeave } = useContext(UnsavedChangesContext);
  const current = findNavItem(useLocation().pathname);

  const [showUserMenu, setShowUserMenu] = useState(false);
  const menuRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowUserMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Escape closes the menu and returns to its button.
  useEffect(() => {
    if (!showUserMenu) return undefined;
    const handleEscape = (event) => {
      if (event.key !== 'Escape') return;
      setShowUserMenu(false);
      menuRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showUserMenu]);

  const handleLogout = async () => {
    setShowUserMenu(false);
    if (!(await confirmLeave())) return;
    try {
      await apiLogout();
      dispatch(logoutAction());
      await persistor.purge();
      toast.success('Logged out successfully');
      navigate('/login');
    } catch (error) {
      toast.error('Error logging out');

      clearAuthStorage();
      dispatch(logoutAction());
      await persistor.purge();

      navigate('/login');
    }
  };

  const handleSettingsHover = () => {
    dispatch(configApi.util.prefetch('getSystemConfigs', undefined, { force: false }));
  };

  const toggleUserMenu = (e) => {
    e.stopPropagation();
    setShowUserMenu(!showUserMenu);
  };

  return (
    <header className="bg-white shadow-sm border-b border-gray-200 max-lg:sticky max-lg:top-0 max-lg:z-30">
      <div className="flex items-center justify-between px-2 max-lg:h-14 lg:px-6 lg:py-4">
        <div className="flex items-center">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open menu"
            aria-expanded={isMenuOpen}
            aria-controls="admin-sidebar"
            className="rounded-lg p-2.5 text-gray-700 hover:bg-gray-100 lg:hidden"
          >
            <Menu className="h-6 w-6" />
          </button>
          <span className="ml-1 text-lg font-semibold text-gray-900 lg:hidden">Lubist Admin</span>
          {/* Where you are. Not a heading: the page's own title is the h1. */}
          {current && (
            <p className="text-sm text-gray-500 max-lg:hidden">
              {current.group && `${current.group} › `}
              <span className="font-medium text-gray-900">{current.label}</span>
            </p>
          )}
        </div>

        <div className="flex items-center">
          {/* User Menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={toggleUserMenu}
              aria-label={`Account: ${user?.full_name || user?.email || 'Admin'}`}
              aria-expanded={showUserMenu}
              className="flex items-center space-x-3 hover:bg-gray-50 rounded-lg p-1.5 lg:px-3 lg:py-2 transition-colors"
            >
              <div className="text-right max-lg:hidden">
                <p className="text-sm font-medium text-gray-900">
                  {user?.full_name || user?.email}
                </p>
                <p className="text-xs text-gray-500">Administrator</p>
              </div>
              <div className="flex items-center justify-center w-9 h-9 lg:w-10 lg:h-10 rounded-full bg-gradient-to-r from-orange-500 to-orange-600 text-white font-semibold shadow-md">
                {user?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'A'}
              </div>
              <svg
                className={`w-4 h-4 text-gray-400 transition-transform max-lg:hidden ${showUserMenu ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-200 py-2 z-50">
                <div className="px-4 py-3 border-b border-gray-100">
                  <p className="text-sm font-medium text-gray-900">
                    {user?.full_name || 'Admin User'}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                </div>

                <Link
                  to="/system-config"
                  onClick={() => setShowUserMenu(false)}
                  onMouseEnter={handleSettingsHover}
                  onFocus={handleSettingsHover}
                  className="w-full px-4 py-2 max-lg:py-3 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center space-x-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span>Settings</span>
                </Link>

                <div className="border-t border-gray-100 my-1"></div>

                <button
                  onClick={handleLogout}
                  className="w-full px-4 py-2 max-lg:py-3 text-left text-sm text-red-600 hover:bg-red-50 flex items-center space-x-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
