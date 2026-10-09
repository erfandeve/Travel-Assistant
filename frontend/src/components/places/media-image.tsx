import Image, { type ImageProps } from "next/image";

import { cn } from "@/lib/utils";

/**
 * Images served by the backend are already resized to WebP thumbnails, so they skip Next's
 * optimizer (which also can't always reach the backend origin from inside Docker).
 */
export function MediaImage({ className, alt, ...props }: ImageProps) {
  return <Image unoptimized alt={alt} className={cn("object-cover", className)} {...props} />;
}

export function ImageFallback({ className, label }: { className?: string; label?: string }) {
  return (
    <div
      aria-hidden={!label}
      className={cn(
        "flex items-center justify-center bg-[linear-gradient(135deg,var(--secondary),var(--accent))] text-3xl font-bold text-secondary-foreground/40",
        className,
      )}
    >
      {label?.slice(0, 1)}
    </div>
  );
}
