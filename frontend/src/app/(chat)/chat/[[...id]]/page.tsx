import type { Metadata } from "next";
import { Suspense } from "react";

import { ChatView } from "@/components/chat/chat-view";

export const metadata: Metadata = { title: "گفتگو با دستیار", robots: { index: false } };

/** Resolves the conversation id on the server so client components don't depend on
 * runtime URL hooks (which suspend for fallback params under Cache Components). */
async function ChatRoute({ params }: { params: Promise<{ id?: string[] }> }) {
  const { id } = await params;
  return <ChatView routeId={id?.[0] ?? null} />;
}

export default function ChatPage({ params }: PageProps<"/chat/[[...id]]">) {
  return (
    <Suspense>
      <ChatRoute params={params} />
    </Suspense>
  );
}
