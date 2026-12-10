import { useState } from 'react';
import { EquipmentItem } from '../../types/inventory';
import { GEAR_IMAGE_MAP } from '../../data/gearImages';
import { getGearIcon } from './GearVisualBadge';

interface GearImageProps {
  item: Pick<EquipmentItem, 'id' | 'name' | 'category' | 'imageUrl'>;
  customPhotoUrl?: string;
  size?: 'sm' | 'md' | 'card';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-9 w-9 rounded-xl', dims: 72, icon: 17 },
  md: { box: 'h-12 w-12 rounded-2xl', dims: 96, icon: 22 },
  card: { box: 'h-24 w-full rounded-2xl', dims: 280, icon: 28 },
};

export function GearImage({
  item,
  customPhotoUrl,
  size = 'card',
  className = '',
}: GearImageProps) {
  const rawSrc = customPhotoUrl || item.imageUrl || GEAR_IMAGE_MAP[item.id];
  const src =
    rawSrc && rawSrc.startsWith('/') && !rawSrc.startsWith('//')
      ? `${import.meta.env.BASE_URL}${rawSrc.slice(1)}`
      : rawSrc;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const spec = SIZE_MAP[size];
  const FallbackIcon = getGearIcon(item);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-stone-400 ${spec.box} ${className}`}
      >
        <FallbackIcon size={spec.icon} weight="duotone" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-white ring-1 ring-stone-200/60 dark:bg-white dark:ring-zinc-700/60 ${spec.box} ${className}`}
    >
      {/* Skeleton Shimmer Placeholder while image lazy-loads */}
      {!loaded && (
        <div
          aria-hidden="true"
          className="skeleton-shimmer absolute inset-0"
        />
      )}

      <img
        src={src}
        alt={item.name}
        width={spec.dims}
        height={spec.dims}
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-contain transition-opacity duration-300 ease-out ${
          size === 'sm' ? 'p-0.5' : 'p-1.5'
        } ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}
