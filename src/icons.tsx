import type { ReactNode } from 'react';

export type WindowId = 'call' | 'help';

export function CaptionIcon({ kind }: { kind: 'min' | 'max' | 'restore' | 'close' }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      {kind === 'min' && <path d="M3 11.5h10" stroke="currentColor" strokeWidth="1.8" />}
      {kind === 'max' && <rect x="3.5" y="3.5" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.6" />}
      {kind === 'restore' && (
        <>
          <path d="M6 4.5h6.5V11" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3.5" y="6.5" width="7" height="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
      {kind === 'close' && <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" />}
    </svg>
  );
}

export function DesktopIcon({ id }: { id: WindowId }) {
  const icons: Record<WindowId, ReactNode> = {
    call: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="6" y="12" width="26" height="22" rx="3" fill="#2f5f9a" stroke="#16365f" />
        <rect x="10" y="16" width="18" height="14" fill="#8fd0ff" />
        <path d="M34 18l8-4v20l-8-4z" fill="#217346" stroke="#145c28" />
      </svg>
    ),
    help: (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="#f2c14e" stroke="#8a6a12" />
        <path d="M24 16c-3 0-5 2-5 5h3c0-1.2.8-2 2-2s2 .8 2 2c0 2-3 2.4-3 6h3c0-2.2 3-2.6 3-6 0-3-2.2-5-5-5z" fill="#8a6a12" />
        <circle cx="24" cy="33" r="1.6" fill="#8a6a12" />
      </svg>
    ),
  };
  return icons[id];
}
