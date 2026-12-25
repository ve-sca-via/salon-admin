import { useRef } from 'react';

/** An optional image in a form: the current or newly picked one, with change and remove. */
export const ImageField = ({ label, src, onPick, onRemove, help, previewClassName = 'h-24 w-24 rounded-lg' }) => {
  const inputRef = useRef(null);
  return (
    <div>
      <span className="mb-2 block text-sm font-medium text-gray-700">{label}</span>
      <div className="flex items-center gap-3">
        <div className={`${previewClassName} shrink-0 overflow-hidden border bg-gray-50`}>
          {src ? (
            <img src={src} alt={`${label} preview`} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">No image</div>
          )}
        </div>
        <div className="flex flex-col items-start gap-1">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={label}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPick(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-11 items-center rounded-lg border-2 border-dashed border-gray-300 px-4 py-2 text-sm text-gray-600 hover:border-orange-400 hover:text-orange-600"
          >
            {src ? 'Change image' : 'Select image'}
          </button>
          {src && (
            <button type="button" onClick={onRemove} className="min-h-9 text-xs font-medium text-red-600 underline">
              Remove image
            </button>
          )}
        </div>
      </div>
      {help && <p className="mt-1 text-xs text-gray-500">{help}</p>}
    </div>
  );
};
