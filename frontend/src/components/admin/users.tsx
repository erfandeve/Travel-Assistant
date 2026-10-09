"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { UsersIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { roleLabels, type Role } from "@/config/site";
import { useSession } from "@/hooks/use-session";
import { adminApi, adminKeys, type AdminUser } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { formatJalaliDate, formatRelative, toFaDigits } from "@/lib/format";

import { PageHeader, Pager, SearchBox, TableShell, td, th } from "./ui";

const ROLES = Object.entries(roleLabels) as [Role, string][];

export function UsersAdmin() {
  const qc = useQueryClient();
  const { user: me } = useSession();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("all");
  const [page, setPage] = useState(1);
  const params = { q, page, role: role === "all" ? undefined : role };
  const query = useQuery({
    queryKey: adminKeys.users(params),
    queryFn: () => adminApi.users(params),
    placeholderData: keepPreviousData,
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<AdminUser> }) =>
      adminApi.updateUser(id, body),
    onSuccess: (u) => {
      toast.success(`«${u.name || u.email || u.phone}» به‌روز شد.`);
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader title="کاربران" description="تغییر نقش و غیرفعال کردن حساب‌ها" />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px]">
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="جستجوی نام، ایمیل یا موبایل…"
        />
        <Select
          value={role}
          onValueChange={(v) => {
            setRole(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="h-10 w-full" aria-label="نقش">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">همه‌ی نقش‌ها</SelectItem>
            {ROLES.map(([v, l]) => (
              <SelectItem key={v} value={v}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {query.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : query.isError ? (
        <EmptyState
          icon={UsersIcon}
          title="بارگذاری انجام نشد"
          description={errorMessage(query.error)}
        />
      ) : query.data.results.length === 0 ? (
        <EmptyState icon={UsersIcon} title="کاربری پیدا نشد" />
      ) : (
        <>
          <TableShell label="فهرست کاربران">
            <thead className="border-b border-border bg-muted/40">
              <tr>
                <th className={th}>کاربر</th>
                <th className={th}>نقش</th>
                <th className={th}>مکان‌ها</th>
                <th className={th}>عضویت</th>
                <th className={th}>آخرین ورود</th>
                <th className={th}>فعال</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {query.data.results.map((u) => {
                const self = u.id === me?.id;
                return (
                  <tr key={u.id} className={u.is_active ? undefined : "opacity-60"}>
                    <td className={td}>
                      <p className="font-medium">
                        {u.name || "—"}
                        {self && <span className="ms-1 text-xs text-primary">(شما)</span>}
                      </p>
                      <p className="ltr text-xs text-muted-foreground">
                        {u.email || toFaDigits(u.phone ?? "")}
                      </p>
                    </td>
                    <td className={td}>
                      <Select
                        value={u.role}
                        disabled={self}
                        onValueChange={(v) =>
                          update.mutate({ id: u.id, body: { role: v as Role } })
                        }
                      >
                        <SelectTrigger className="h-8 w-36" aria-label={`نقش ${u.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map(([v, l]) => (
                            <SelectItem key={v} value={v}>
                              {l}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className={`${td} tabular-nums`}>{toFaDigits(u.place_count)}</td>
                    <td className={`${td} text-muted-foreground`}>
                      {formatJalaliDate(u.date_joined)}
                    </td>
                    <td className={`${td} text-muted-foreground`}>
                      {u.last_login ? formatRelative(u.last_login) : "—"}
                    </td>
                    <td className={td}>
                      <Switch
                        checked={u.is_active}
                        disabled={self}
                        onCheckedChange={(c) => update.mutate({ id: u.id, body: { is_active: c } })}
                        aria-label={`فعال بودن ${u.name}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableShell>
          <Pager page={page} count={query.data.count} onPage={setPage} />
        </>
      )}
    </div>
  );
}
