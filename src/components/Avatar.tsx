import React from 'react';
import { BADGE_THEMES } from '../constants/themes';
import { getInitials } from '../utils/names';

interface AvatarProps {
  name: string;
  themeIndex?: number;
  photoDataUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-14 h-14 text-lg',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  themeIndex = 0,
  photoDataUrl,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [photoDataUrl]);

  const safeTheme = BADGE_THEMES[themeIndex] ?? BADGE_THEMES[0];
  const sizeCls = SIZE_CLASSES[size];

  if (photoDataUrl && !imgFailed) {
    return (
      <div
        className={`relative rounded-full overflow-hidden shrink-0 border border-[var(--nook-border)] bg-[var(--nook-surface-muted)] ${sizeCls} ${className}`}
      >
        <img
          src={photoDataUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`rounded-full shrink-0 flex items-center justify-center font-display font-bold text-white select-none shadow-xs ${sizeCls} ${className}`}
      style={{ backgroundColor: safeTheme.swatch }}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
};
