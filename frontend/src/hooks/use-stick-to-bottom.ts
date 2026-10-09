"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const THRESHOLD_PX = 96;

/**
 * Keeps a scroll container pinned to the bottom while content grows — but only while the
 * user is already at the bottom. Scrolling up "unpins" it so streaming never yanks the view.
 */
export function useStickToBottom() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const pinned = useRef(true);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const el = scrollRef.current;
    if (!el) return;
    pinned.current = true;
    setIsAtBottom(true);
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;

    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      const atBottom = distance < THRESHOLD_PX;
      pinned.current = atBottom;
      setIsAtBottom(atBottom);
    };
    // Any user-initiated upward intent unpins immediately (before the scroll event lands).
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) pinned.current = false;
    };
    const onTouchMove = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (distance > THRESHOLD_PX) pinned.current = false;
    };

    const observer = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(content);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  return { scrollRef, contentRef, isAtBottom, scrollToBottom };
}
