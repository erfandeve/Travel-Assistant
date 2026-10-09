"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, MessagesSquareIcon, TriangleAlertIcon, WrenchIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { BlockRenderer } from "@/components/blocks/block-renderer";
import { RichText } from "@/components/chat/rich-text";
import { EmptyState } from "@/components/common/empty-state";
import { PlaceSheetProvider } from "@/components/places/place-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { adminApi, adminKeys, type AdminMessage } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { formatJalaliDateTime, formatRelative, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

import { faInt } from "./bar-chart";
import { PageHeader, Pager, SearchBox, TableShell, td, th } from "./ui";

export function ConversationsAdmin({ initialErrorsOnly = false }: { initialErrorsOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [errorsOnly, setErrorsOnly] = useState(initialErrorsOnly);
  const [page, setPage] = useState(1);
  const params = { q, page, has_errors: errorsOnly || undefined };
  const query = useQuery({
    queryKey: adminKeys.conversations(params),
    queryFn: () => adminApi.conversations(params),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader title="گفتگوها" description="مرور فقط‌خواندنی گفتگوها برای بررسی کیفیت پاسخ‌ها" />
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <SearchBox
          className="min-w-64 flex-1"
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="جستجوی عنوان یا ایمیل/موبایل کاربر…"
        />
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={errorsOnly}
            onCheckedChange={(c) => {
              setErrorsOnly(c);
              setPage(1);
            }}
          />
          فقط گفتگوهای دارای خطا
        </label>
      </div>
      {query.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : query.isError ? (
        <EmptyState
          icon={MessagesSquareIcon}
          title="بارگذاری انجام نشد"
          description={errorMessage(query.error)}
        />
      ) : query.data.results.length === 0 ? (
        <EmptyState icon={MessagesSquareIcon} title="گفتگویی پیدا نشد" />
      ) : (
        <>
          <TableShell label="گفتگوها">
            <thead className="border-b border-border bg-muted/40">
              <tr>
                <th className={th}>عنوان</th>
                <th className={th}>کاربر</th>
                <th className={th}>پیام‌ها</th>
                <th className={th}>توکن</th>
                <th className={th}>آخرین فعالیت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {query.data.results.map((c) => (
                <tr key={c.id} className="hover:bg-muted/40">
                  <td className={td}>
                    <Link
                      href={`/admin/conversations/${c.id}`}
                      className="font-medium hover:text-primary"
                    >
                      {c.title || "بدون عنوان"}
                    </Link>
                  </td>
                  <td className={`${td} text-muted-foreground`}>{c.user_display}</td>
                  <td className={`${td} tabular-nums`}>{toFaDigits(c.message_count)}</td>
                  <td className={`${td} tabular-nums`}>{faInt(c.total_tokens)}</td>
                  <td className={`${td} text-muted-foreground`}>{formatRelative(c.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </TableShell>
          <Pager page={page} count={query.data.count} onPage={setPage} />
        </>
      )}
    </div>
  );
}

export function ConversationReview({ id }: { id: string }) {
  const query = useQuery({
    queryKey: adminKeys.conversation(id),
    queryFn: () => adminApi.conversation(id),
  });
  if (query.isPending) return <Skeleton className="h-96 rounded-2xl" />;
  if (query.isError)
    return (
      <EmptyState
        icon={TriangleAlertIcon}
        title="گفتگو بارگذاری نشد"
        description={errorMessage(query.error)}
      />
    );
  const c = query.data;
  return (
    <PlaceSheetProvider>
      <div className="space-y-6">
        <Link
          href="/admin/conversations"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowRightIcon className="size-4" /> همه‌ی گفتگوها
        </Link>
        <PageHeader
          title={c.title || "بدون عنوان"}
          description={`${c.user_display}${c.user_email ? ` · ${c.user_email}` : ""} · ${toFaDigits(c.message_count)} پیام · ${faInt(c.total_tokens)} توکن · شروع ${formatJalaliDateTime(c.created_at)}`}
        />
        <ol className="space-y-6">
          {c.messages.map((m) => (
            <li key={m.id}>
              {m.role === "user" ? <UserBubble message={m} /> : <AssistantReview message={m} />}
            </li>
          ))}
        </ol>
      </div>
    </PlaceSheetProvider>
  );
}

function UserBubble({ message }: { message: AdminMessage }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="max-w-[80%] rounded-2xl rounded-ss-md bg-primary px-4 py-2.5 leading-7 whitespace-pre-wrap text-primary-foreground">
        {message.content}
      </div>
      <span className="text-xs text-muted-foreground">
        {formatJalaliDateTime(message.created_at)}
      </span>
    </div>
  );
}

function AssistantReview({ message }: { message: AdminMessage }) {
  const issues = message.validation_issues ?? [];
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className={cn(message.status === "error" && "font-semibold text-destructive")}>
          وضعیت: {message.status}
          {message.error_code ? ` (${message.error_code})` : ""}
        </span>
        <span className="ltr">{message.model}</span>
        <span>
          ورودی {faInt(message.input_tokens)} (کش {faInt(message.cached_tokens)}) · خروجی{" "}
          {faInt(message.output_tokens)}
        </span>
        {message.cost_usd != null && (
          <span>${toFaDigits(message.cost_usd.toFixed(4)).replace(".", "٫")}</span>
        )}
        {message.latency_ms != null && (
          <span>{toFaDigits((message.latency_ms / 1000).toFixed(1)).replace(".", "٫")} ثانیه</span>
        )}
      </div>
      {message.content && <RichText text={message.content} />}
      <BlockRenderer blocks={message.blocks} />

      {(message.tool_calls?.length ?? 0) > 0 && (
        <details className="rounded-xl bg-muted/50 p-3 text-sm">
          <summary className="flex cursor-pointer items-center gap-1.5 font-medium">
            <WrenchIcon className="size-4" /> {toFaDigits(message.tool_calls.length)} فراخوانی ابزار
          </summary>
          <ol className="mt-2 space-y-2">
            {message.tool_calls.map((t, i) => (
              <li key={i} className="rounded-lg bg-card p-2">
                <p className="font-mono text-xs">
                  {t.name} →{" "}
                  {t.error ? (
                    <span className="text-destructive">{t.error}</span>
                  ) : (
                    `${toFaDigits(t.result_count)} نتیجه`
                  )}
                </p>
                <pre dir="ltr" className="mt-1 overflow-x-auto text-[11px] text-muted-foreground">
                  {JSON.stringify(t.arguments)}
                </pre>
              </li>
            ))}
          </ol>
        </details>
      )}
      {issues.length > 0 && (
        <div className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">
          <p className="mb-1 flex items-center gap-1.5 font-medium">
            <TriangleAlertIcon className="size-4 text-warning" /> {toFaDigits(issues.length)} مورد
            اصلاح‌شده توسط اعتبارسنجی سرور
          </p>
          <ul
            dir="ltr"
            className="space-y-0.5 text-start font-mono text-[11px] text-muted-foreground"
          >
            {issues.map((issue, i) => (
              <li key={i}>{JSON.stringify(issue)}</li>
            ))}
          </ul>
        </div>
      )}
      {message.intent && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">نیت استخراج‌شده</summary>
          <pre dir="ltr" className="mt-1 overflow-x-auto">
            {JSON.stringify(message.intent, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
