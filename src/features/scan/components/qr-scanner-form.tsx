"use client";

import { Camera, CircleAlert, LoaderCircle, QrCode, Search } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialFormState } from "@/features/shared/form-state";
import { resolveQrAction } from "@/features/scan/actions";

type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>;
};

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

export function QrScannerForm() {
  const [state, formAction, isPending] = useActionState(
    resolveQrAction,
    initialFormState,
  );
  const [tokenInput, setTokenInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);

  function stopCamera() {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop();
      }
    };
  }, []);

  async function startCamera() {
    setCameraMessage(null);
    const Detector = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;
    if (!Detector) {
      setCameraMessage(
        "Browser ini belum mendukung pemindaian kamera. Masukkan token atau tautan QR secara manual.",
      );
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage("Kamera tidak tersedia di perangkat ini.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const detector = new Detector({ formats: ["qr_code"] });
      let lastScan = 0;
      const tick = async (time: number) => {
        if (!streamRef.current) return;
        if (time - lastScan > 350 && videoRef.current) {
          lastScan = time;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              setTokenInput(codes[0].rawValue);
              setCameraMessage("QR terbaca. Tekan Cari pesanan untuk membuka.");
              stopCamera();
              return;
            }
          } catch {
            // Lanjutkan pemindaian pada frame berikutnya.
          }
        }
        frameRef.current = requestAnimationFrame((next) => {
          void tick(next);
        });
      };
      frameRef.current = requestAnimationFrame((next) => {
        void tick(next);
      });
    } catch {
      setCameraMessage(
        "Kamera tidak dapat diakses. Periksa izin kamera lalu coba lagi.",
      );
      stopCamera();
    }
  }

  return (
    <div className="space-y-5">
      <form action={formAction} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="token">Token atau tautan QR</Label>
          <Input
            id="token"
            name="token"
            value={tokenInput}
            onChange={(event) => setTokenInput(event.target.value)}
            placeholder="Tempel isi QR atau tautan scan"
            autoComplete="off"
            required
            aria-invalid={state.status === "error"}
          />
          <p className="text-xs text-muted-foreground">
            Token QR tidak memuat data pribadi pelanggan. Hanya pengguna
            terautentikasi yang dapat membuka pesanan.
          </p>
        </div>

        {state.status === "error" && state.message ? (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={isPending}>
            {isPending ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" />
            ) : (
              <Search aria-hidden="true" />
            )}
            {isPending ? "Mencari..." : "Cari pesanan"}
          </Button>
          {scanning ? (
            <Button type="button" variant="outline" onClick={stopCamera}>
              <Camera aria-hidden="true" />
              Hentikan kamera
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={startCamera}>
              <QrCode aria-hidden="true" />
              Scan dengan kamera
            </Button>
          )}
        </div>
      </form>

      {cameraMessage ? (
        <Alert variant="info">
          <AlertDescription>{cameraMessage}</AlertDescription>
        </Alert>
      ) : null}

      <div
        className={
          scanning
            ? "overflow-hidden rounded-xl border border-border bg-black"
            : "hidden"
        }
      >
        <video
          ref={videoRef}
          muted
          playsInline
          className="aspect-square w-full object-cover sm:aspect-video"
        />
      </div>
    </div>
  );
}
