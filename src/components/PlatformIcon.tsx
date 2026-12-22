import type { SoftwarePlatform } from '../types';

interface PlatformIconProps {
  platform: SoftwarePlatform;
  className?: string;
}

export function PlatformIcon({ platform, className = 'w-3.5 h-3.5' }: PlatformIconProps) {
  switch (platform) {
    case 'Windows':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M2 3.5 10.5 2.3v8.8H2V3.5Zm9.7-1.4L22 .7v10.4H11.7V2.1ZM2 12.6h8.5v8.9L2 20.3v-7.7Zm9.7 0H22v10.7l-10.3-1.4v-9.3Z" />
        </svg>
      );
    case 'Android':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M17.53 8.18 19.2 5.3a.5.5 0 0 0-.86-.5l-1.7 2.94A9.3 9.3 0 0 0 12 6.5c-1.7 0-3.28.45-4.64 1.24L5.66 4.8a.5.5 0 0 0-.86.5l1.67 2.88A8.38 8.38 0 0 0 3.5 14.5h17a8.38 8.38 0 0 0-2.97-6.32ZM8.5 12a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm7 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2ZM5.5 16v3.5A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V16h-13Z" />
        </svg>
      );
    case 'Chrome':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="10" />
          <circle cx="12" cy="12" r="4" />
          <line x1="21.17" y1="8" x2="12" y2="8" />
          <line x1="3.95" y1="6.06" x2="8.54" y2="14" />
          <line x1="10.88" y1="21.94" x2="15.46" y2="14" />
        </svg>
      );
    case 'macOS':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
          <path d="M16.36 13.06c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.72-1.35-.14-2.64.8-3.32.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.1 8.78.73 1.06 1.6 2.25 2.75 2.2 1.1-.04 1.52-.71 2.86-.71 1.33 0 1.71.71 2.87.69 1.19-.02 1.94-1.08 2.66-2.14.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.3-.88-2.33-3.55ZM14.2 6.61c.6-.74 1.02-1.75.91-2.77-.88.04-1.95.59-2.58 1.32-.56.65-1.06 1.69-.92 2.68.98.08 1.98-.5 2.59-1.23Z" />
        </svg>
      );
    case 'Cross-Platform':
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="10" />
          <path d="M2 12h20" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      );
  }
}
