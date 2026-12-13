import { useEffect, useRef } from 'react';
import { SkyBackground } from './SkyBackground.jsx';
import './UnrollSheet.css';

/**
 * Full-screen cloth surface that unrolls smoothly from top to bottom,
 * keeping keyboard Escape dismissal and focus contained cleanly.
 */
export function UnrollSheet({ ariaLabel, onClose, children }) {
  const sheetRef = useRef(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    sheetRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, [onClose]);

  return (
    <div
      ref={sheetRef}
      className="unroll-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      tabIndex={-1}
    >
      <SkyBackground contained />
      <div className="unroll-sheet__crease" aria-hidden="true" />
      <div className="unroll-sheet__scroll">
        <div className="unroll-sheet__frame">{children}</div>
      </div>
    </div>
  );
}
