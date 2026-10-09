import type { PlaceListBlock as PlaceListBlockData } from "@/lib/chat/types";

import { PlaceCard } from "./place-card";

export function PlaceListBlock({ block }: { block: PlaceListBlockData }) {
  return (
    <section aria-label={block.title} className="space-y-3">
      <h3 className="text-sm font-semibold text-muted-foreground">{block.title}</h3>
      <ol className="grid gap-4 sm:grid-cols-2">
        {block.items.map((item) => (
          <li key={item.place.id} className="flex">
            <PlaceCard
              className="w-full"
              place={item.place}
              rank={item.rank}
              reason={item.reason}
              highlight={item.highlight_item}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
