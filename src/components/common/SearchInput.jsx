import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

const DEBOUNCE_MS = 300;

/**
 * List search box. `onChange` gets the trimmed text 300ms after the last key,
 * and straight away when the box is cleared.
 */
export const SearchInput = ({ label, value, onChange, placeholder, className = '' }) => {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  const inputRef = useRef(null);
  const timer = useRef(null);

  // Follow a change made elsewhere ("Clear filters"), but not the echo of our own typing.
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== text.trim()) setText(value);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleChange = (event) => {
    const next = event.target.value;
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(next.trim()), DEBOUNCE_MS);
  };

  const handleClear = () => {
    clearTimeout(timer.current);
    setText('');
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
      <input
        ref={inputRef}
        type="text"
        role="searchbox"
        enterKeyHint="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={handleChange}
        className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-10 max-lg:min-h-11 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={handleClear}
          className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
};
