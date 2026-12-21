import { useEffect, useRef, useState } from 'react';
import { CloseMark } from '../common';

// Open dialogs, so the page's scroll lock lifts only when the last one closes.
let openDialogs = 0;

export function Dialog({ title, onClose, children, foot, drawer }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; drawer?: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  // The button that opened the dialog, read while rendering, before any field inside can take focus.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  // The latest onClose, so the effect below runs once and a re-render of the page does not move focus.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = opener;
    // A field that focused itself (Feedback's text box) keeps focus. The dialog takes focus otherwise.
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    // The page behind does not scroll either: a swipe or the wheel over the menu or a short dialog would
    // otherwise move the page.
    // Where the scrollbar takes room, its width goes to padding, so the page does not shift sideways.
    const root = document.documentElement;
    if (openDialogs++ === 0) {
      const bar = window.innerWidth - root.clientWidth;
      if (bar > 0) root.style.paddingRight = `${bar}px`;
      root.classList.add('scroll-locked');
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeRef.current();
      if (e.key !== 'Tab' || !ref.current) return;
      // Keep Tab inside the dialog (it is modal).
      const f = [...ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, textarea, select, summary, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (--openDialogs === 0) {
        root.classList.remove('scroll-locked');
        root.style.paddingRight = '';
      }
      // Advancing from Statistics may have already focused the new question.
      if (document.activeElement?.closest('main')) return;
      // Focus goes back to the opener without scrolling to it: the page has not moved while the dialog was open,
      // and a button in the sticky top bar would otherwise pull the page up.
      // After leaving the drawer for another dialog, return to its menu button.
      const target = prev?.getClientRects().length ? prev : document.querySelector<HTMLElement>('.menu-burger');
      target?.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={'overlay' + (drawer ? ' overlay-drawer' : '')} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'dialog' + (foot ? ' has-foot' : '') + (drawer ? ' drawer' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="dialog-head">
          <h2 className="serif">{title}</h2>
          <button className="close" onClick={onClose} aria-label="Close">
            <CloseMark />
          </button>
        </div>
        {children}
        {foot && <div className="dialog-foot">{foot}</div>}
      </div>
    </div>
  );
}
