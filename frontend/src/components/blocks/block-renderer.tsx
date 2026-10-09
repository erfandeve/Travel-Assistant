"use client";

import { motion } from "framer-motion";

import type { ChatBlock } from "@/lib/chat/types";

import { ItineraryBlock } from "./itinerary-block";
import { MenuBlock } from "./menu-block";
import { NoticeBlock } from "./notice-block";
import { PlaceDetailBlock } from "./place-detail-block";
import { PlaceListBlock } from "./place-list-block";

function Block({ block, messageId }: { block: ChatBlock; messageId?: string }) {
  switch (block.type) {
    case "place_list":
      return <PlaceListBlock block={block} />;
    case "place_detail":
      return <PlaceDetailBlock block={block} />;
    case "menu":
      return <MenuBlock block={block} />;
    case "itinerary":
      return <ItineraryBlock block={block} messageId={messageId} />;
    case "notice":
      return <NoticeBlock block={block} />;
    default:
      return null;
  }
}

export function BlockRenderer({ blocks, messageId }: { blocks: ChatBlock[]; messageId?: string }) {
  if (!blocks.length) return null;
  return (
    <div className="space-y-4">
      {blocks.map((block, index) => (
        <motion.div
          key={index}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <Block block={block} messageId={messageId} />
        </motion.div>
      ))}
    </div>
  );
}
