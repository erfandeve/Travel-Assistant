import { Suspense } from "react";

import { ConversationReview } from "@/components/admin/conversations";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "بررسی گفتگو" };

async function Route({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ConversationReview id={id} />;
}

export default function ConversationPage({ params }: PageProps<"/admin/conversations/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
      <Route params={params} />
    </Suspense>
  );
}
