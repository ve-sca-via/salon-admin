import { useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

export const Dropdown = ({ trigger, children, align = 'right' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const dropdownRef = useRef(null);

  const updatePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = dropdownRef.current?.offsetWidth || 200; // min-w-[200px]
    const menuHeight = dropdownRef.current?.offsetHeight || 0;
    const margin = 8;

    // Open upwards when there is no room below, and never past a side edge.
    const fitsBelow = rect.bottom + 4 + menuHeight <= window.innerHeight - margin;
    const top = fitsBelow ? rect.bottom + 4 : Math.max(margin, rect.top - 4 - menuHeight);
    const wantedLeft = align === 'right' ? rect.right - menuWidth : rect.left;
    const maxLeft = document.documentElement.clientWidth - menuWidth - margin;

    setPosition({
      top: top + window.scrollY,
      left: Math.max(margin, Math.min(wantedLeft, maxLeft)) + window.scrollX,
    });
  };

  // Layout effect: the menu is measured and placed before it is painted.
  useLayoutEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(event.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true);
      updatePosition();
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen, align]);

  return (
    <div className="relative inline-block" ref={triggerRef}>
      <div onClick={() => setIsOpen(!isOpen)}>
        {trigger}
      </div>

      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          className="absolute z-[9999] min-w-[200px] max-w-[calc(100vw-1rem)] bg-white rounded-lg shadow-lg border border-gray-200 py-1"
          style={{
            top: `${position.top}px`,
            left: `${position.left}px`,
          }}
          onClick={(event) => {
            if (event.target.closest('button[data-dropdown-item="true"]')) {
              setIsOpen(false);
            }
          }}
        >
          {children}
        </div>,
        document.body
      )}
    </div>
  );
};

export const DropdownItem = ({ 
  icon: Icon, 
  label, 
  onClick, 
  variant = 'default',
  disabled = false 
}) => {
  const variantClasses = {
    default: 'text-gray-700 hover:bg-gray-50',
    primary: 'text-indigo-600 hover:bg-indigo-50',
    success: 'text-green-600 hover:bg-green-50',
    warning: 'text-yellow-600 hover:bg-yellow-50',
    error: 'text-red-600 hover:bg-red-50',
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      data-dropdown-item="true"
      className={`w-full px-4 py-2 max-lg:py-3 text-left text-sm flex items-center gap-3 transition-colors ${
        disabled 
          ? 'text-gray-400 cursor-not-allowed bg-gray-50' 
          : variantClasses[variant]
      }`}
    >
      {Icon && <Icon className="w-4 h-4" />}
      <span>{label}</span>
    </button>
  );
};

export const DropdownDivider = () => (
  <div className="my-1 border-t border-gray-200" />
);

// Default trigger button (three dots)
export const DropdownTrigger = ({ className = '' }) => (
  <button
    type="button"
    className={`p-2 max-lg:p-2.5 rounded-lg hover:bg-gray-100 transition-colors ${className}`}
    title="More actions"
  >
    <MoreVertical className="w-5 h-5 text-gray-600" />
  </button>
);
