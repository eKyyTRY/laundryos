import { Bell, CheckCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import { ActionForm } from "@/features/shared/components/action-form";
import { requirePagePermission } from "@/lib/auth/guards";
import { NOTIFICATION_TYPE_LABELS } from "@/lib/domain/constants";
import { formatDateTime } from "@/lib/utils/format";
import {
  toSearchRecord,
  type RawSearchParams,
} from "@/lib/utils/search-params";
import {
  countUnreadNotifications,
  generateOrderReminders,
  listNotifications,
} from "@/services/notification.service";

export const metadata: Metadata = {
  title: "Notifikasi",
};

type NotificationsPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function NotificationsPage({
  searchParams,
}: NotificationsPageProps) {
  const context = await requirePagePermission("notifications.view");
  const search = toSearchRecord(await searchParams);

  await generateOrderReminders(context).catch(() => undefined);

  const [result, unread] = await Promise.all([
    listNotifications(search, context),
    countUnreadNotifications(context),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifikasi"
        description="Pesanan baru, jatuh tempo, keterlambatan, dan aktivitas penting untuk akun Anda."
        actions={
          unread > 0 ? (
            <ActionForm
              action={markAllNotificationsReadAction}
              label="Tandai semua dibaca"
              pendingLabel="Memproses..."
              variant="outline"
            />
          ) : null
        }
      />

      <Card className="py-4">
        <CardContent>
          <form
            method="get"
            className="flex flex-wrap items-end gap-3"
          >
            <div className="w-48 space-y-2">
              <Label htmlFor="unread">Filter</Label>
              <Select id="unread" name="unread" defaultValue={search.unread ?? ""}>
                <option value="">Semua notifikasi</option>
                <option value="true">Belum dibaca</option>
              </Select>
            </div>
            <Button type="submit">Terapkan</Button>
            {search.unread ? (
              <Button asChild variant="ghost">
                <Link href="/notifications">Reset</Link>
              </Button>
            ) : null}
            <span className="ml-auto text-sm text-muted-foreground">
              {unread} belum dibaca
            </span>
          </form>
        </CardContent>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Belum ada notifikasi"
          description="Notifikasi operasional akan muncul di sini saat ada aktivitas."
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {result.items.map((notification) => {
              const entityHref =
                notification.entity_type === "orders" &&
                notification.entity_id
                  ? `/orders/${notification.entity_id}`
                  : null;
              return (
                <li
                  key={notification.id}
                  className={
                    notification.is_read
                      ? "rounded-xl border border-border bg-card p-4"
                      : "rounded-xl border border-primary/30 bg-secondary/40 p-4"
                  }
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {!notification.is_read ? (
                          <span
                            aria-label="Belum dibaca"
                            className="size-2 rounded-full bg-primary"
                          />
                        ) : null}
                        <Badge variant={notification.is_read ? "secondary" : "info"}>
                          {NOTIFICATION_TYPE_LABELS[notification.type] ??
                            notification.type}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(notification.created_at)}
                        </span>
                      </div>
                      <p className="font-medium text-foreground">
                        {notification.title}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {notification.message}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {entityHref ? (
                        <Button asChild variant="outline" size="sm">
                          <Link href={entityHref}>Buka pesanan</Link>
                        </Button>
                      ) : null}
                      {!notification.is_read ? (
                        <ActionForm
                          action={markNotificationReadAction}
                          hiddenFields={{ id: notification.id }}
                          label="Tandai dibaca"
                          pendingLabel="Memproses..."
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          <CheckCheck aria-hidden="true" className="size-3.5" />
                          Sudah dibaca
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            meta={result.meta}
            basePath="/notifications"
            searchParams={search}
          />
        </div>
      )}
    </div>
  );
}
