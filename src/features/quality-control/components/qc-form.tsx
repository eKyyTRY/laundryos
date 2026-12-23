"use client";

import { CircleAlert, ImagePlus, LoaderCircle, Save, X } from "lucide-react";
import { useActionState, useRef, useState, type FormEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { submitQualityCheckAction } from "@/features/quality-control/actions";
import { initialFormState } from "@/features/shared/form-state";
import type { QualityCheckDTO } from "@/services/quality-control.service";

type QcFormProps = {
  check: QualityCheckDTO;
};

type ItemResult = {
  id: string;
  label: string;
  required: boolean;
  is_passed: boolean | null;
  notes: string;
};

function toSelectValue(value: boolean | null): string {
  if (value === true) return "true";
  if (value === false) return "false";
  return "";
}

export function QcForm({ check }: QcFormProps) {
  const [state, formAction, isPending] = useActionState(
    submitQualityCheckAction,
    initialFormState,
  );
  const [items, setItems] = useState<ItemResult[]>(
    check.items.map((item) => ({
      id: item.id,
      label: item.label_snapshot,
      required: item.is_required_snapshot,
      is_passed: item.is_passed,
      notes: item.notes ?? "",
    })),
  );
  const [notes, setNotes] = useState(check.notes ?? "");
  const [damageReport, setDamageReport] = useState(check.damage_report ?? "");
  const [stainReport, setStainReport] = useState(check.stain_report ?? "");
  const [photoPaths, setPhotoPaths] = useState<string[]>(check.photo_paths);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function updateItem(id: string, patch: Partial<ItemResult>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function handleUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    setUploading(true);
    const added: string[] = [];
    try {
      for (const file of Array.from(fileList)) {
        const body = new FormData();
        body.set("file", file);
        const response = await fetch(`/api/v1/qc/${check.id}/photos`, {
          method: "POST",
          body,
        });
        const payload = (await response.json()) as {
          success: boolean;
          message?: string;
          data?: { path?: string };
        };
        if (!payload.success || !payload.data?.path) {
          setUploadError(
            payload.message ?? "Foto gagal diunggah. Coba lagi.",
          );
          break;
        }
        added.push(payload.data.path);
      }
    } catch {
      setUploadError("Foto gagal diunggah. Periksa koneksi lalu coba lagi.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (added.length > 0) {
        setPhotoPaths((current) => [...current, ...added].slice(0, 10));
      }
    }
  }

  async function openPhoto(path: string) {
    setViewError(null);
    try {
      const response = await fetch(
        `/api/v1/qc/photos/sign?path=${encodeURIComponent(path)}`,
      );
      const payload = (await response.json()) as {
        success: boolean;
        message?: string;
        data?: { url?: string };
      };
      if (!payload.success || !payload.data?.url) {
        setViewError(payload.message ?? "Foto tidak dapat dibuka.");
        return;
      }
      window.open(payload.data.url, "_blank", "noopener,noreferrer");
    } catch {
      setViewError("Foto tidak dapat dibuka.");
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData();
    formData.set("id", check.id);
    formData.set(
      "items",
      JSON.stringify(
        items.map((item) => ({
          id: item.id,
          is_passed: item.is_passed,
          notes: item.notes,
        })),
      ),
    );
    formData.set("notes", notes);
    formData.set("damage_report", damageReport);
    formData.set("stain_report", stainReport);
    formData.set("photo_paths", JSON.stringify(photoPaths));
    formAction(formData);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {state.status === "error" && state.message ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert variant="success">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item.id}
            className="space-y-3 rounded-lg border border-border bg-surface-subtle/40 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-foreground">
                {item.label}
              </p>
              {item.required ? (
                <Badge variant="outline">Wajib</Badge>
              ) : (
                <Badge variant="secondary">Opsional</Badge>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
              <div className="space-y-2">
                <Label htmlFor={`qc-item-${item.id}`}>Hasil</Label>
                <Select
                  id={`qc-item-${item.id}`}
                  value={toSelectValue(item.is_passed)}
                  onChange={(event) =>
                    updateItem(item.id, {
                      is_passed:
                        event.target.value === ""
                          ? null
                          : event.target.value === "true",
                    })
                  }
                >
                  <option value="">Belum diperiksa</option>
                  <option value="true">Lulus</option>
                  <option value="false">Tidak lulus</option>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`qc-item-note-${item.id}`}>
                  Catatan item (opsional)
                </Label>
                <Input
                  id={`qc-item-note-${item.id}`}
                  value={item.notes}
                  onChange={(event) =>
                    updateItem(item.id, { notes: event.target.value })
                  }
                  placeholder="cth. Ada satu kancing lepas"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="qc-notes">Catatan QC</Label>
          <Textarea
            id="qc-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Ringkasan hasil pemeriksaan"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="qc-damage">Laporan kerusakan</Label>
          <Textarea
            id="qc-damage"
            value={damageReport}
            onChange={(event) => setDamageReport(event.target.value)}
            placeholder="cth. Ritsleting jaket rusak"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="qc-stain">Laporan noda</Label>
          <Textarea
            id="qc-stain"
            value={stainReport}
            onChange={(event) => setStainReport(event.target.value)}
            placeholder="cth. Noda tinta di kerah"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">
              Dokumentasi foto
            </p>
            <p className="text-xs text-muted-foreground">
              JPG, PNG, atau WEBP, maksimal 5 MB per foto dan 10 foto.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              id="qc-photo-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(event) => handleUpload(event.target.files)}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading || photoPaths.length >= 10}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <ImagePlus aria-hidden="true" />
              )}
              {uploading ? "Mengunggah..." : "Unggah foto"}
            </Button>
          </div>
        </div>

        {uploadError ? (
          <p role="alert" className="text-sm text-danger">
            {uploadError}
          </p>
        ) : null}
        {viewError ? (
          <p role="alert" className="text-sm text-danger">
            {viewError}
          </p>
        ) : null}

        {photoPaths.length > 0 ? (
          <ul className="space-y-2">
            {photoPaths.map((path) => (
              <li
                key={path}
                className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface px-3 py-2 text-xs"
              >
                <span className="truncate font-mono text-muted-foreground">
                  {path.split("/").pop()}
                </span>
                <span className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => openPhoto(path)}
                  >
                    Lihat
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="Hapus foto dari daftar"
                    onClick={() =>
                      setPhotoPaths((current) =>
                        current.filter((item) => item !== path),
                      )
                    }
                  >
                    <X aria-hidden="true" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Belum ada foto.</p>
        )}
      </div>

      <Button type="submit" disabled={isPending || uploading}>
        {isPending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Save aria-hidden="true" />
        )}
        {isPending ? "Menyimpan..." : "Simpan hasil QC"}
      </Button>
    </form>
  );
}
