import { cloneElement, useState, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical } from 'lucide-react';

const ITEM = '[role="menuitem"]:not([disabled])';

/** Actions menu. `trigger` must be a button element (normally <DropdownTrigger />). */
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

  // Focus goes back before the menu unmounts, so a dialog opened by an item
  // knows which control to return to.
  const close = () => {
    triggerRef.current?.querySelector('button')?.focus({ preventScroll: true });
    setIsOpen(false);
  };

  const handleMenuKeyDown = (event) => {
    const items = [...dropdownRef.current.querySelectorAll(ITEM)];
    const index = items.indexOf(document.activeElement);
    const next = {
      ArrowDown: items[(index + 1) % items.length],
      ArrowUp: items.at(index <= 0 ? -1 : index - 1),
      Home: items[0],
      End: items.at(-1),
    }[event.key];

    if (next) {
      event.preventDefault();
      next.focus();
    } else if (event.key === 'Tab') {
      // Not prevented: Tab then moves on from the trigger as usual.
      close();
    }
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
      if (event.key === 'Escape') close();
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true);
      updatePosition();
      dropdownRef.current?.querySelector(ITEM)?.focus({ preventScroll: true });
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
        {cloneElement(trigger, { 'aria-haspopup': 'menu', 'aria-expanded': isOpen })}
      </div>

      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          role="menu"
          onKeyDown={handleMenuKeyDown}
          className="absolute z-[9999] min-w-[200px] max-w-[calc(100vw-1rem)] bg-white rounded-lg shadow-lg border border-gray-200 py-1"
          style={{
            top: `${position.top}px`,
            left: `${position.left}px`,
          }}
          onClick={(event) => {
            if (event.target.closest(ITEM)) close();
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
    default: 'text-gray-700 hover:bg-gray-50 focus-visible:bg-gray-100',
    primary: 'text-indigo-600 hover:bg-indigo-50 focus-visible:bg-indigo-50',
    success: 'text-green-600 hover:bg-green-50 focus-visible:bg-green-50',
    warning: 'text-yellow-600 hover:bg-yellow-50 focus-visible:bg-yellow-50',
    error: 'text-red-600 hover:bg-red-50 focus-visible:bg-red-50',
  };

  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={onClick}
      disabled={disabled}
      className={`w-full px-4 py-2 max-lg:py-3 text-left text-sm flex items-center gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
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
  <div role="separator" className="my-1 border-t border-gray-200" />
);

/** Three-dots button. Pass `label` to name the row, e.g. "Actions for Glow Studio". */
export const DropdownTrigger = ({ className = '', label, ...props }) => (
  <button
    {...props}
    type="button"
    aria-label={label}
    className={`p-2 max-lg:p-2.5 rounded-lg hover:bg-gray-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${className}`}
    title="More actions"
  >
    <MoreVertical className="w-5 h-5 text-gray-600" />
  </button>
);
