import type { AppId } from '../store';

// Einfache Strichsymbole für das Dock.
const PATHS: Record<AppId, React.JSX.Element> = {
  market: <path d="M4 18l5-6 4 3 7-9M15 6h5v5" />,
  portfolio: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 13h18" />
    </>
  ),
  contacts: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 010 7M18 14.8c2 .8 3.2 2.6 3.6 5.2" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 6l8.5 7 8.5-7" />
    </>
  ),
  news: (
    <>
      <rect x="3" y="4" width="15" height="16" rx="1.5" />
      <path d="M18 8h3v10a2 2 0 01-2 2M6.5 8h8M6.5 12h8M6.5 16h5" />
    </>
  ),
  risk: (
    <>
      <path d="M12 3l9 16H3z" />
      <path d="M12 10v4M12 16.8v.2" />
    </>
  ),
  tutorial: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M8 10l2 2 4-4M8 15h8" />
    </>
  ),
};

export function Icon({ name }: { name: AppId }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
