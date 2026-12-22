////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////////??

interface Props {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}

/** A centred dialog. Escape and a click on the backdrop close it. */
export default function Modal({ title, onClose, children, footer, width = 420 }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  const latestOnClose = useRef(onClose);
  latestOnClose.current = onClose;

  // Once, as it opens. Whoever types in it draws it again with every letter, and the focus has to stay in their field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        latestOnClose.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    const dialog = ref.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      (dialog.querySelector<HTMLElement>('input, textarea, select') ?? dialog.querySelector('button'))?.focus();
    }
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <div className="modal-backdrop" onPointerDown={onClose}>
      <div className="modal" style={{ width }} ref={ref} role="dialog" aria-modal="true" aria-label={title} onPointerDown={e => e.stopPropagation()}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}
