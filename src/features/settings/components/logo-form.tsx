"use client";

import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  removeLogoAction,
  uploadLogoAction,
} from "@/features/settings/actions";
import { initialFormState } from "@/features/shared/form-state";

type LogoFormProps = {
  logoUrl: string | null;
};

export function LogoForm({ logoUrl }: LogoFormProps) {
  const [uploadState, uploadAction, uploading] = useActionState(
    uploadLogoAction,
    initialFormState,
  );
  const [removeState, removeAction, removing] = useActionState(
    removeLogoAction,
    initialFormState,
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt="Logo bisnis saat ini"
            className="h-16 w-auto max-w-40 rounded-md border border-border bg-white object-contain p-1"
          />
        ) : (
          <div className="flex size-16 items-center justify-center rounded-md border border-dashed border-border bg-surface-muted text-muted-foreground">
            <ImagePlus aria-hidden="true" className="size-5" />
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          {logoUrl ? "Logo aktif" : "Belum ada logo"}
        </p>
      </div>

      <form action={uploadAction} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="logo_file">Unggah logo</Label>
          <Input
            id="logo_file"
            name="file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            required
            aria-describedby="logo_file-help"
          />
          <p id="logo_file-help" className="text-xs text-muted-foreground">
            PNG, JPEG, atau WebP, maksimal 1 MB. SVG tidak diizinkan.
          </p>
        </div>
        <Button type="submit" variant="outline" disabled={uploading}>
          {uploading ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <ImagePlus aria-hidden="true" />
          )}
          {uploading ? "Mengunggah..." : "Unggah logo"}
        </Button>
        {uploadState.status === "error" && uploadState.message ? (
          <Alert variant="destructive">
            <AlertDescription>{uploadState.message}</AlertDescription>
          </Alert>
        ) : null}
        {uploadState.status === "success" && uploadState.message ? (
          <Alert variant="success">
            <AlertDescription>{uploadState.message}</AlertDescription>
          </Alert>
        ) : null}
      </form>

      {logoUrl ? (
        <form
          action={removeAction}
          onSubmit={(event) => {
            if (!window.confirm("Hapus logo bisnis?")) {
              event.preventDefault();
            }
          }}
        >
          <Button type="submit" variant="destructive" size="sm" disabled={removing}>
            {removing ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {removing ? "Menghapus..." : "Hapus logo"}
          </Button>
          {removeState.status === "error" && removeState.message ? (
            <Alert variant="destructive" className="mt-2">
              <AlertDescription>{removeState.message}</AlertDescription>
            </Alert>
          ) : null}
          {removeState.status === "success" && removeState.message ? (
            <Alert variant="success" className="mt-2">
              <AlertDescription>{removeState.message}</AlertDescription>
            </Alert>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
