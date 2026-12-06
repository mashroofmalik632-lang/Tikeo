import { BadgeCheck } from 'lucide-react';

export function VerifiedBadge({
  verified,
  size = 'sm',
}: {
  verified?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  if (!verified) return null;
  const cls =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'md'
        ? 'w-4.5 h-4.5'
        : 'w-4 h-4';
  return (
    <BadgeCheck
      aria-label="Verified account"
      className={`${cls} text-[#25F4EE] fill-[#25F4EE]/20 shrink-0 inline-block`}
    />
  );
}
