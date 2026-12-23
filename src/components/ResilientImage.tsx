import { useState } from 'react';
import { Package } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 via-teal-50/70 to-slate-100 text-emerald-800 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="w-11 h-11 rounded-xl bg-white/90 border border-emerald-200/70 flex items-center justify-center mb-3 shadow-xs">
          <Package className="w-5 h-5 stroke-[1.6] text-emerald-700" aria-hidden="true" />
        </div>
        <span className="text-xs font-semibold tracking-wide text-emerald-900">
          {fallbackLabel || 'Lot agroalimentaire'}
        </span>
        <span className="text-[11px] text-slate-500 mt-1 max-w-[200px] leading-snug line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
