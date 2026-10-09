import type { Metadata } from "next";
import { Suspense } from "react";

import { PlaceEditor } from "@/components/business/place-editor";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "ویرایش کسب‌وکار", robots: { index: false } };

async function EditorRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlaceEditor id={id} />;
}

export default function BusinessPlacePage({ params }: PageProps<"/business/places/[id]">) {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <EditorRoute params={params} />
      </Suspense>
    </div>
  );
}
