// Small inline SVG icons (shared, owner Abdelrahman). Inline SVG = no icon library, no extra download.
type IconProps = { className?: string };

const base = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const SearchIcon = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg {...base} className={className}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
export const CartIcon = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg {...base} className={className}><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2" /><circle cx="10" cy="20" r="1" /><circle cx="17" cy="20" r="1" /></svg>
);
export const HeartIcon = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg {...base} className={className}><path d="M12 20s-7-4.4-9.3-9A5 5 0 0 1 12 5.5 5 5 0 0 1 21.3 11c-2.3 4.6-9.3 9-9.3 9Z" /></svg>
);
export const UserIcon = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg {...base} className={className}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
);
export const MenuIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M4 6h16M4 12h16M4 18h16" /></svg>
);
export const CloseIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const BagIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
);
export const TruckIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>
);
export const ShieldIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M12 3 5 6v6c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
);
export const ChatIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></svg>
);
export const StarIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z" /></svg>
);
export const BoltIcon = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg {...base} className={className}><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" /></svg>
);
export const ArrowRightIcon = ({ className = 'h-4 w-4' }: IconProps) => (
  <svg {...base} className={className}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const ChevronRightIcon = ({ className = 'h-4 w-4' }: IconProps) => (
  <svg {...base} className={className}><path d="m9 6 6 6-6 6" /></svg>
);
export const BellIcon = ({ className = 'h-5 w-5' }: IconProps) => (
  <svg {...base} className={className}><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>
);
