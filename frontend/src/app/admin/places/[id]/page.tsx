import { Suspense } from "react";

import { AdminPlaceEditor } from "@/components/admin/admin-place-editor";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "ویرایش مکان" };

async function Route({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminPlaceEditor id={id} />;
}

export default function AdminPlacePage({ params }: PageProps<"/admin/places/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Route params={params} />
    </Suspense>
  );
}
