import { motion } from "framer-motion";

export function ThinkingIndicator({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-1" role="status" aria-live="polite">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-1.5 rounded-full bg-primary"
            animate={{ opacity: [0.25, 1, 0.25], y: [0, -3, 0] }}
            transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </span>
      <span className="bg-[linear-gradient(90deg,var(--muted-foreground)_0%,var(--foreground)_50%,var(--muted-foreground)_100%)] bg-[length:200%_100%] bg-clip-text text-sm text-transparent motion-safe:animate-[shimmer_2s_linear_infinite]">
        {label || "در حال فکر کردن…"}
      </span>
    </div>
  );
}
