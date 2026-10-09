import { Suspense } from "react";

import { ConversationsAdmin } from "@/components/admin/conversations";

export const metadata = { title: "گفتگوها" };

async function Route({ searchParams }: { searchParams: Promise<{ errors?: string }> }) {
  const { errors } = await searchParams;
  return <ConversationsAdmin initialErrorsOnly={errors === "1"} />;
}

export default function ConversationsPage({ searchParams }: PageProps<"/admin/conversations">) {
  return (
    <Suspense>
      <Route searchParams={searchParams as Promise<{ errors?: string }>} />
    </Suspense>
  );
}
