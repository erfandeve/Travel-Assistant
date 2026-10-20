"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MailIcon, MailOpenIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { adminApi, adminKeys } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { formatRelative } from "@/lib/format";

import { PageHeader, Pager } from "./ui";

export function MessagesAdmin() {
  const qc = useQueryClient();
  const [unread, setUnread] = useState(false);
  const [page, setPage] = useState(1);
  const params = { page, unread: unread || undefined };
  const query = useQuery({
    queryKey: adminKeys.messages(params),
    queryFn: () => adminApi.messages(params),
    placeholderData: keepPreviousData,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: adminKeys.allMessages });

  const mark = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => adminApi.markMessage(id, read),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => adminApi.deleteMessage(id),
    onSuccess: () => {
      toast.success("پیام حذف شد.");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="پیام‌های تماس"
        description="پیام‌هایی که از صفحه‌ی «تماس با ما» فرستاده شده‌اند"
        actions={
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={unread}
              onCheckedChange={(v) => {
                setUnread(v);
                setPage(1);
              }}
            />
            فقط خوانده‌نشده‌ها
          </label>
        }
      />
      {query.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : !query.data?.results.length ? (
        <EmptyState icon={MailIcon} title="پیامی نیست" description="هنوز پیامی دریافت نشده است." />
      ) : (
        <ul className="space-y-3">
          {query.data.results.map((m) => (
            <li
              key={m.id}
              className={
                m.is_read
                  ? "rounded-2xl border border-border bg-card p-4"
                  : "rounded-2xl border border-primary/40 bg-primary/5 p-4"
              }
            >
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <p className="font-semibold">{m.name}</p>
                <span className="text-sm text-muted-foreground" dir="ltr">
                  {m.contact}
                </span>
                {!m.is_read && <Badge>جدید</Badge>}
                <span className="ms-auto text-xs text-muted-foreground">
                  {formatRelative(m.created_at)}
                </span>
              </div>
              {m.subject && <p className="mb-1 text-sm font-medium">{m.subject}</p>}
              <p className="text-sm leading-7 whitespace-pre-line text-muted-foreground">
                {m.message}
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => mark.mutate({ id: m.id, read: !m.is_read })}
                >
                  {m.is_read ? <MailIcon /> : <MailOpenIcon />}
                  {m.is_read ? "علامت خوانده‌نشده" : "علامت خوانده‌شده"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`حذف پیام ${m.name}`}
                  onClick={() => remove.mutate(m.id)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {query.data && <Pager page={page} count={query.data.count} onPage={setPage} />}
    </div>
  );
}
