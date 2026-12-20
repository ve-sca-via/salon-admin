import { useEffect, useRef, useState } from 'react';

/** Shows its child as a button that opens the photos full screen. `label` names that button. */
export const ImageViewer = ({ images, initialIndex = 0, label = 'Open photo', children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  // Normalize images to array format
  const imageArray = Array.isArray(images) ? images : [images];

  const openViewer = (index = initialIndex) => {
    setCurrentIndex(index);
    setIsOpen(true);
  };

  const triggerRef = useRef(null);
  const closeRef = useRef(null);

  const closeViewer = () => {
    setIsOpen(false);
  };

  const goToNext = () => {
    setCurrentIndex((prev) => (prev + 1) % imageArray.length);
  };

  const goToPrevious = () => {
    setCurrentIndex((prev) => (prev - 1 + imageArray.length) % imageArray.length);
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    const count = imageArray.length;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        // Only the photo closes, not the dialog it was opened from.
        e.stopPropagation();
        setIsOpen(false);
      }
      if (e.key === 'ArrowRight') setCurrentIndex((prev) => (prev + 1) % count);
      if (e.key === 'ArrowLeft') setCurrentIndex((prev) => (prev - 1 + count) % count);
    };

    // Put back whatever was there: the dialog behind may still need the page locked.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown, true);
    const trigger = triggerRef.current;
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
      trigger?.focus();
    };
  }, [isOpen, imageArray.length]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        onClick={() => openViewer(initialIndex)}
        className="block w-full cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
      >
        {children}
      </button>

      {/* Full-screen image viewer */}
      {isOpen && (
        <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-[100] flex items-center justify-center">
          {/* Background overlay - click to close */}
          <div
            className="absolute inset-0 bg-black/95"
            onClick={closeViewer}
          />

          {/* Close button */}
          <button
            ref={closeRef}
            type="button"
            onClick={closeViewer}
            className="absolute top-2 right-2 p-2 text-white hover:text-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white z-20"
            aria-label="Close"
          >
            <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* Image counter */}
          {imageArray.length > 1 && (
            <div className="absolute top-4 left-1/2 transform -translate-x-1/2 text-white bg-black/50 px-4 py-2 rounded-full z-20">
              {currentIndex + 1} / {imageArray.length}
            </div>
          )}

          {/* Previous button */}
          {imageArray.length > 1 && (
            <button
              type="button"
              onClick={goToPrevious}
              className="absolute left-2 sm:left-4 text-white hover:text-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white bg-black/50 rounded-full p-2 sm:p-3 z-20"
              aria-label="Previous"
            >
              <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
          )}

          {/* Image */}
          <div className="relative z-10 max-w-7xl p-2 sm:p-4">
            <img
              src={imageArray[currentIndex]}
              alt={`Image ${currentIndex + 1}`}
              className="max-w-full max-h-[80dvh] object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>

          {/* Next button */}
          {imageArray.length > 1 && (
            <button
              type="button"
              onClick={goToNext}
              className="absolute right-2 sm:right-4 text-white hover:text-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-white bg-black/50 rounded-full p-2 sm:p-3 z-20"
              aria-label="Next"
            >
              <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>
      )}
    </>
  );
};
