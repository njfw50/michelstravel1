import { useEffect, useRef, useState } from "react";
import { Camera, Upload, CheckCircle2, AlertTriangle, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import {
  OnDeviceDocumentScanner,
  parseMrzLinesToPassengerFields,
} from "@/lib/document-scanner/scanner-engine";
import type { ScannedPassengerFields } from "@/lib/document-scanner/types";

interface BookingDocumentScannerCardProps {
  passengerIndex: number;
  onConfirm: (fields: ScannedPassengerFields) => void;
  onCancel: () => void;
}

export default function BookingDocumentScannerCard({
  passengerIndex,
  onConfirm,
  onCancel,
}: BookingDocumentScannerCardProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scannerRef = useRef<OnDeviceDocumentScanner | null>(null);

  const [scanMode, setScanMode] = useState<"passport_mrz" | "drivers_license_pdf417">("passport_mrz");
  const [cameraActive, setCameraActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [mrzPasteText, setMrzPasteText] = useState("");

  useEffect(() => {
    scannerRef.current = new OnDeviceDocumentScanner();
    return () => {
      stopCamera();
      scannerRef.current?.terminate();
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setStatusMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setStatusMessage({
        type: "error",
        text:
          t("scanner.error_unreadable") ||
          "Não foi possível ler o documento automaticamente. Preencha os campos manualmente abaixo.",
      });
    }
  };

  const extractImageDataFromElement = (
    source: HTMLVideoElement | HTMLImageElement,
    width: number,
    height: number,
  ): ImageData | null => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return null;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(source, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
  };

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    const scanner = scannerRef.current;
    if (!video || !scanner) return;

    const imageData = extractImageDataFromElement(video, video.videoWidth, video.videoHeight);
    if (!imageData) return;

    setProcessing(true);
    setStatusMessage(null);
    try {
      const parsed = await scanner.scanImageData(imageData, scanMode, "camera");
      if (!parsed) {
        setStatusMessage({
          type: "error",
          text:
            t("scanner.error_unreadable") ||
            "Não foi possível ler o documento automaticamente. Preencha os campos manualmente abaixo.",
        });
        return;
      }
      stopCamera();
      setStatusMessage({
        type: "success",
        text:
          t("scanner.success_extracted") ||
          "Dados extraídos. Revise cada campo antes de confirmar.",
      });
      onConfirm(parsed);
    } catch {
      setStatusMessage({
        type: "error",
        text:
          t("scanner.error_unreadable") ||
          "Não foi possível ler o documento automaticamente. Preencha os campos manualmente abaixo.",
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    const scanner = scannerRef.current;
    if (!file || !scanner) return;

    setProcessing(true);
    setStatusMessage(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Invalid image file"));
        img.src = objectUrl;
      });
      const imageData = extractImageDataFromElement(img, img.naturalWidth, img.naturalHeight);
      if (!imageData) throw new Error("Canvas extraction failed");

      const parsed = await scanner.scanImageData(imageData, scanMode, "file");
      if (!parsed) {
        setStatusMessage({
          type: "error",
          text:
            t("scanner.error_unreadable") ||
            "Não foi possível ler o documento automaticamente. Preencha os campos manualmente abaixo.",
        });
        return;
      }
      setStatusMessage({
        type: "success",
        text:
          t("scanner.success_extracted") ||
          "Dados extraídos. Revise cada campo antes de confirmar.",
      });
      onConfirm(parsed);
    } catch {
      setStatusMessage({
        type: "error",
        text:
          t("scanner.error_unreadable") ||
          "Não foi possível ler o documento automaticamente. Preencha os campos manualmente abaixo.",
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
      setProcessing(false);
    }
  };

  const handleMrzTextSubmit = () => {
    const lines = mrzPasteText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const parsed = parseMrzLinesToPassengerFields(lines, "manual_mrz_paste");
    if (!parsed) {
      setStatusMessage({
        type: "error",
        text:
          t("scanner.error_unreadable") ||
          "Não foi possível ler o documento automaticamente. Preencha os campos manualmente abaixo.",
      });
      return;
    }
    setStatusMessage({
      type: "success",
      text:
        t("scanner.success_extracted") ||
        "Dados extraídos. Revise cada campo antes de confirmar.",
    });
    onConfirm(parsed);
  };

  return (
    <div
      className="space-y-4 rounded-[5px] bg-[#FFFFFF] border border-[#D1D5DB] p-4 text-[#111827]"
      data-testid={`scanner-drawer-${passengerIndex}`}
    >
      {/* Document Mode Selector */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setScanMode("passport_mrz")}
          className={`min-h-[48px] px-3.5 rounded-[5px] text-sm font-bold border ${
            scanMode === "passport_mrz"
              ? "border-[#3D4EAB] bg-[#3D4EAB] text-white"
              : "border-[#D1D5DB] bg-[#F4F6F9] text-[#111827]"
          }`}
        >
          {t("scanner.mode_passport") || "Passaporte (MRZ)"}
        </button>
        <button
          type="button"
          onClick={() => setScanMode("drivers_license_pdf417")}
          className={`min-h-[48px] px-3.5 rounded-[5px] text-sm font-bold border ${
            scanMode === "drivers_license_pdf417"
              ? "border-[#3D4EAB] bg-[#3D4EAB] text-white"
              : "border-[#D1D5DB] bg-[#F4F6F9] text-[#111827]"
          }`}
        >
          {t("scanner.mode_license") || "Driver's License (PDF417)"}
        </button>
      </div>

      {/* Camera Viewfinder Frame (240px mobile / 300px desktop) */}
      <div className="relative h-[240px] md:h-[300px] w-full overflow-hidden rounded-[5px] bg-[#111827] border border-[#D1D5DB] flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover ${cameraActive ? "block" : "hidden"}`}
        />
        {cameraActive && (
          <div className="pointer-events-none absolute inset-4 rounded-[5px] border-2 border-dashed border-white/80 flex items-end justify-center pb-2">
            <span className="rounded-[5px] bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">
              {scanMode === "passport_mrz"
                ? "Alinhe as 2 linhas MRZ na base do passaporte"
                : "Alinhe o código de barras PDF417 no verso"}
            </span>
          </div>
        )}
        {!cameraActive && !processing && (
          <div className="text-center px-4 space-y-3">
            <p className="text-sm text-white/90">
              {t("scanner.camera_prompt") || "Use a câmera do dispositivo ou envie uma foto nítida do documento."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                onClick={startCamera}
                className="min-h-[48px] bg-[#005A8E] hover:bg-[#004872] text-white font-bold text-base px-4 gap-2"
              >
                <Camera className="h-5 w-5" />
                {t("scanner.start_camera") || "Ativar câmera"}
              </Button>
              <label className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-[5px] bg-white text-[#111827] font-bold text-base cursor-pointer hover:bg-[#F4F6F9]">
                <Upload className="h-5 w-5 text-[#005A8E]" />
                <span>{t("scanner.upload_file") || "Enviar foto"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>
        )}

        {processing && (
          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2 text-white px-4 text-center" aria-live="polite">
            <Loader2 className="h-7 w-7 animate-spin" />
            <p className="text-base font-semibold">
              {t("scanner.processing") || "Lendo dados do documento no navegador..."}
            </p>
          </div>
        )}
      </div>

      {/* Camera Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {cameraActive ? (
          <Button
            type="button"
            disabled={processing}
            onClick={handleCaptureFrame}
            className="min-h-[48px] bg-[#FA5F52] hover:bg-[#e54d40] text-white font-bold text-base px-5"
          >
            {t("scanner.capture") || "Capturar"}
          </Button>
        ) : (
          <div />
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            stopCamera();
            onCancel();
          }}
          className="min-h-[48px] border-[#D1D5DB] text-[#111827] font-semibold text-base gap-1.5"
        >
          <X className="h-4 w-4" />
          {t("scanner.close_button") || "Cancelar scanner"}
        </Button>
      </div>

      {/* Optional MRZ 2-Line Paste Helper */}
      {scanMode === "passport_mrz" && (
        <details className="rounded-[5px] border border-[#D1D5DB] bg-[#F4F6F9] p-3">
          <summary className="cursor-pointer text-sm font-semibold text-[#005A8E]">
            {t("scanner.paste_mrz_summary") || "Colar linhas MRZ manualmente (opcional)"}
          </summary>
          <div className="mt-2.5 space-y-2">
            <textarea
              rows={2}
              value={mrzPasteText}
              onChange={(e) => setMrzPasteText(e.target.value)}
              placeholder={"P<BRASILVA<<MICHEL<<<<<<<<<<<<<<<<<<<<<<<<<<\nAB12345678BRA8702265M3201019<<<<<<<<<<<<<<04"}
              className="w-full rounded-[5px] border border-[#D1D5DB] bg-white p-2.5 font-mono text-sm text-[#111827]"
            />
            <Button
              type="button"
              onClick={handleMrzTextSubmit}
              className="min-h-[48px] bg-[#3D4EAB] text-white font-bold text-sm px-4"
            >
              {t("scanner.apply_mrz") || "Validar e preencher"}
            </Button>
          </div>
        </details>
      )}

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2.5 rounded-[5px] p-3 text-sm font-semibold ${
            statusMessage.type === "success"
              ? "bg-[#ECFDF5] text-[#0F766E] border border-[#0F766E]/30"
              : "bg-[#FFFBEB] text-[#B45309] border border-[#B45309]/30"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
