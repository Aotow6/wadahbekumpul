import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, description, onClose, children, maxWidth = 'max-w-lg' }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-brand-maroon/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`my-auto w-full ${maxWidth} rounded-3xl border-2 border-brand-maroon bg-brand-cream p-5 shadow-[6px_6px_0px_#3E1A2B] sm:p-6`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="font-display text-xl font-extrabold text-brand-maroon">{title}</h2>
            {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup dialog" className="rounded-lg p-2 text-brand-maroon hover:bg-brand-maroon/10">
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
