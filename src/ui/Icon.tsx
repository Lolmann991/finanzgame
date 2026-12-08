import type { AppId } from '../store';

// Einfache Strichsymbole für das Dock.
const PATHS: Record<AppId, React.JSX.Element> = {
  market: <path d="M4 18l5-6 4 3 7-9M15 6h5v5" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17v.5" />
    </>
  ),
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
  firm: (
    <>
      <path d="M4 21V8l8-5 8 5v13" />
      <path d="M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01" />
    </>
  ),
  staff: (
    <>
      <circle cx="12" cy="7" r="3.5" />
      <path d="M5 21c.6-4 3.4-6.5 7-6.5s6.4 2.5 7 6.5M10.5 14.6L12 17l1.5-2.4" />
    </>
  ),
  mandates: (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h4" />
    </>
  ),
  investors: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M14.8 9.2c-.5-1-1.6-1.6-2.8-1.6-1.6 0-2.8.9-2.8 2.1 0 2.9 5.8 1.6 5.8 4.6 0 1.2-1.3 2.1-3 2.1-1.3 0-2.5-.6-3-1.7M12 6v1.6M12 16.4V18" />
    </>
  ),
  deals: (
    <>
      <path d="M3 21h18M5 21V10l5 3V10l5 3V6l4 2v13" />
      <path d="M8 17h1M12 17h1M16 17h1" />
    </>
  ),
  career: (
    <>
      <path d="M5 21V4h10l-1.5 3.5L15 11H5" />
      <path d="M5 21h4" />
    </>
  ),
  media: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M8 3l4 3 4-3M7 10h6M7 14h4M16.5 10.5v3" />
    </>
  ),
  life: (
    <>
      <path d="M3 11l9-7 9 7" />
      <path d="M5 10v10h14V10M10 20v-4.5a2 2 0 014 0V20" />
    </>
  ),
  offshore: (
    <>
      <path d="M12 3v15M8 7h8" />
      <path d="M4 14c0 4 3.6 6 8 6s8-2 8-6M4 14l-1.5 1.5M20 14l1.5 1.5" />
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
