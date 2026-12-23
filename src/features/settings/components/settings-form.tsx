"use client";

import { LoaderCircle, Save } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateSettingsAction } from "@/features/settings/actions";
import { initialFormState } from "@/features/shared/form-state";
import type { SettingsDTO } from "@/services/settings.service";

type TemplateOption = {
  id: string;
  name: string;
  is_active: boolean;
};

type SettingsFormProps = {
  settings: SettingsDTO;
  templates: TemplateOption[];
};

export function SettingsForm({ settings, templates }: SettingsFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateSettingsAction,
    initialFormState,
  );
  const activeTemplates = templates.filter((template) => template.is_active);
  const currentTemplate =
    settings.qc.defaultTemplateId &&
    activeTemplates.some(
      (template) => template.id === settings.qc.defaultTemplateId,
    )
      ? settings.qc.defaultTemplateId
      : "";

  return (
    <form action={formAction} className="space-y-8">
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert variant="success">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Identitas bisnis
          </h2>
          <p className="text-sm text-muted-foreground">
            Ditampilkan pada nota dan laporan.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="business_name">Nama bisnis</Label>
          <Input
            id="business_name"
            name="business_name"
            required
            maxLength={120}
            defaultValue={settings.business.name}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="business_address">Alamat</Label>
          <Textarea
            id="business_address"
            name="business_address"
            maxLength={500}
            defaultValue={settings.business.address}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="business_phone">Telepon</Label>
            <Input
              id="business_phone"
              name="business_phone"
              type="tel"
              maxLength={30}
              defaultValue={settings.business.phone}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="business_email">Email bisnis</Label>
            <Input
              id="business_email"
              name="business_email"
              type="email"
              maxLength={254}
              defaultValue={settings.business.email}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Pesanan dan jatuh tempo
          </h2>
          <p className="text-sm text-muted-foreground">
            Perubahan format nomor hanya berlaku untuk pesanan baru.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="order_number_format">Format nomor pesanan</Label>
            <Input
              id="order_number_format"
              name="order_number_format"
              required
              maxLength={40}
              defaultValue={settings.order.numberFormat}
              className="font-mono"
              aria-describedby="order_number_format-help"
            />
            <p
              id="order_number_format-help"
              className="text-xs text-muted-foreground"
            >
              Token yang didukung: {"{YYYYMMDD}"} dan {"{SEQ:n}"}, mis.
              LDR-{"{YYYYMMDD}"}-{"{SEQ:4}"}.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="order_default_due_hours">
              Jatuh tempo default (jam)
            </Label>
            <Input
              id="order_default_due_hours"
              name="order_default_due_hours"
              type="number"
              min={1}
              max={720}
              step={1}
              required
              defaultValue={settings.order.defaultDueHours}
              aria-describedby="order_default_due_hours-help"
            />
            <p
              id="order_default_due_hours-help"
              className="text-xs text-muted-foreground"
            >
              Rentang 1–720 jam. Berlaku untuk pesanan baru.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Notifikasi dan quality control
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="notifications_due_soon_hours">
              Batas pengingat jatuh tempo (jam)
            </Label>
            <Input
              id="notifications_due_soon_hours"
              name="notifications_due_soon_hours"
              type="number"
              min={1}
              max={168}
              step={1}
              required
              defaultValue={settings.notifications.dueSoonHours}
            />
            <p className="text-xs text-muted-foreground">
              Rentang 1–168 jam. Dipakai job pengingat dan tombol pengingat.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="qc_default_template_id">
              Template QC default
            </Label>
            <Select
              id="qc_default_template_id"
              name="qc_default_template_id"
              defaultValue={currentTemplate}
            >
              <option value="">Tanpa preferensi (template global tertua)</option>
              {activeTemplates.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </Select>
            <p className="text-xs text-muted-foreground">
              Template khusus layanan tetap diprioritaskan saat memulai QC.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Format nota
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="receipt_paper">Ukuran kertas</Label>
            <Select
              id="receipt_paper"
              name="receipt_paper"
              defaultValue={settings.receipt.paper}
            >
              <option value="80mm">80mm</option>
              <option value="58mm">58mm</option>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="receipt_footer">Footer nota</Label>
            <Input
              id="receipt_footer"
              name="receipt_footer"
              maxLength={200}
              defaultValue={settings.receipt.footer}
            />
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              name="receipt_show_logo"
              defaultChecked={settings.receipt.showLogo}
              className="size-4 accent-primary"
            />
            Tampilkan logo di nota
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              name="receipt_show_qr"
              defaultChecked={settings.receipt.showQr}
              className="size-4 accent-primary"
            />
            Tampilkan QR di nota
          </label>
        </div>
      </section>

      <section className="space-y-2 border-t border-border pt-6">
        <Label htmlFor="reason">Alasan perubahan (opsional)</Label>
        <Textarea
          id="reason"
          name="reason"
          maxLength={500}
          placeholder="cth. Pembaruan alamat outlet"
        />
        <p className="text-xs text-muted-foreground">
          Tercatat pada audit log bersama nilai lama dan baru.
        </p>
      </section>

      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Simpan pengaturan"}
      </Button>
    </form>
  );
}
