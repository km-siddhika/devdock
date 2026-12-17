import { useState } from 'react';

const LOGO_SRC = '/src/assets/images/devdock_temple_logo_1797488856335.jpg';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-8 h-8 rounded-md',
  md: 'w-10 h-10 rounded-lg',
  lg: 'w-14 h-14 rounded-xl',
};

export function BrandLogo({ size = 'sm', showWordmark = true }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      {imgFailed ? (
        <span
          aria-hidden="true"
          className={`${SIZE_CLASSES[size]} bg-[#0b120a] border border-[#3a4f30] inline-flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none">
            <path d="M6 16L11 11V21L6 16Z" fill="#d9a441" />
            <path d="M26 16L21 11V21L26 16Z" fill="#d9a441" />
            <path d="M13 8H19L21 12V20L16 25L11 20V12L13 8Z" stroke="#a3ff12" strokeWidth="1.8" />
          </svg>
        </span>
      ) : (
        <img
          src={LOGO_SRC}
          alt="DevDock temple emblem"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} object-cover shrink-0 border border-[#2c3d24] bg-[#050805]`}
        />
      )}

      {showWordmark && (
        <span className="font-display text-2xl font-extrabold tracking-wide text-[#f4f6ef] whitespace-nowrap shrink-0">
          DEVDOCK<span className="text-[#a3ff12]">.</span>
        </span>
      )}
    </span>
  );
}
