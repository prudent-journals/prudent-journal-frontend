import Image from 'next/image';
import { cn } from '@/lib/utils';

// The artwork has a white ground, so it always sits on a white tile; the navy
// in the mark would vanish against the dark panels otherwise. Decorative
// (empty alt) because every use sits next to the written name.
export default function BrandMark({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn('relative block flex-shrink-0 overflow-hidden rounded-lg bg-white', className)}>
      <Image src="/brand/mark.png" alt="" fill sizes="64px" priority={priority} className="object-contain p-0.5" />
    </span>
  );
}
