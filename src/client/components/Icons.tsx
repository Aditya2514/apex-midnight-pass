import type { ReactNode } from 'react';

type P = { size?: number };

const S = ({ size = 18, children }: P & { children: ReactNode }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const IconFlag = (p: P) => (
  <S {...p}>
    <path d="M5 21V4" />
    <path d="M5 4h11l-2 4 2 4H5" />
  </S>
);
export const IconTrophy = (p: P) => (
  <S {...p}>
    <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4" />
  </S>
);
export const IconRoad = (p: P) => (
  <S {...p}>
    <path d="M7 21 10 3M17 21 14 3M12 6v2M12 11v2M12 16v2" />
  </S>
);
export const IconCalendar = (p: P) => (
  <S {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </S>
);
export const IconSound = ({ size = 18, on }: P & { on: boolean }) => (
  <S size={size}>
    <path d="M4 9h4l5-4v14l-5-4H4z" />
    {on ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /> : <path d="m16 9 5 6M21 9l-5 6" />}
  </S>
);
export const IconHelp = (p: P) => (
  <S {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01" />
  </S>
);
export const IconUndo = (p: P) => (
  <S {...p}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </S>
);
export const IconTrash = (p: P) => (
  <S {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </S>
);
export const IconBack = (p: P) => (
  <S {...p}>
    <path d="M15 18 9 12l6-6" />
  </S>
);
export const IconHeart = ({ size = 16, filled = false }: P & { filled?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M12 20s-7-4.4-9.3-9A5 5 0 0 1 12 5.5 5 5 0 0 1 21.3 11c-2.3 4.6-9.3 9-9.3 9z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
    />
  </svg>
);
export const IconPlay = (p: P) => (
  <S {...p}>
    <path d="M7 4v16l13-8z" />
  </S>
);
export const IconForward = (p: P) => (
  <S {...p}>
    <path d="M4 5v14l8-7zM12 5v14l8-7z" />
  </S>
);
export const IconRain = (p: P) => (
  <S {...p}>
    <path d="M7 15a4 4 0 0 1 .5-8A5 5 0 0 1 17 8a3.5 3.5 0 0 1 0 7" />
    <path d="M9 18l-1 2M13 18l-1 2M17 18l-1 2" />
  </S>
);
