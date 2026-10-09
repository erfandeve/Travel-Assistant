"use client";

import { motion } from "framer-motion";

export function SuggestionChips({
  items,
  onSelect,
  className,
}: {
  items: string[];
  onSelect: (text: string) => void;
  className?: string;
}) {
  return (
    <ul className={className ?? "flex flex-wrap gap-2"} aria-label="سؤال‌های پیشنهادی">
      {items.map((item, i) => (
        <motion.li
          key={item}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05 }}
        >
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="rounded-full border border-border bg-card px-3.5 py-1.5 text-start text-sm leading-6 shadow-soft transition-colors hover:border-primary/50 hover:bg-secondary/60 focus-visible:outline-2"
          >
            {item}
          </button>
        </motion.li>
      ))}
    </ul>
  );
}
