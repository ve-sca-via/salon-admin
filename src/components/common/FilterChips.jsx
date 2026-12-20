/**
 * One-of-many filter. `options`: { value, label, count? }. A count is shown
 * once it is known. One swipeable line on a phone, wrapped on desktop.
 */
export const FilterChips = ({ label, showLabel = false, options, value, onChange, className = '' }) => (
  <div className={`chip-row ${className}`} data-scroll-x role="group" aria-label={label}>
    {showLabel && <span className="text-xs font-medium text-gray-600" aria-hidden>{label}</span>}
    {options.map((option) => {
      const isSelected = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={isSelected}
          onClick={() => onChange(option.value)}
          className={`inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
            isSelected
              ? 'border-orange-300 bg-orange-50 text-orange-800'
              : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          {option.label}
          {option.count !== undefined && (
            <span className={`rounded-full px-2 py-0.5 text-xs ${isSelected ? 'bg-orange-100' : 'bg-gray-100'}`}>
              {option.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);
