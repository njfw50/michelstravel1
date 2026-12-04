import { normalizeCountryToAlpha2 } from "./country-normalizer";
import { parseAamvaPdf417 } from "./pdf417-parser";
import { realignAndValidateTd3 } from "./td3-realigner";
import type { OcrWorkerRequest, OcrWorkerResponse, ScannedPassengerFields } from "./types";

const SELF_HOSTED_ZXING_WASM = "/scanner-assets/zxing/zxing_reader.wasm";

function assertSameOriginPath(path: string): string {
  const resolved = new URL(path, window.location.origin);
  if (resolved.origin !== window.location.origin) {
    throw new Error(`Blocked external scanner resource: ${resolved.href}`);
  }
  return resolved.pathname;
}

export function parseMrzLinesToPassengerFields(
  lines: string[],
  sourceMethod: ScannedPassengerFields["sourceMethod"],
): ScannedPassengerFields | null {
  const td3 = realignAndValidateTd3(lines);
  if (!td3 || !td3.valid) return null;

  return {
    documentType: "passport",
    givenName: td3.givenName,
    familyName: td3.familyName,
    bornOn: td3.bornOn,
    gender: td3.gender,
    documentNumber: td3.documentNumber,
    documentExpiryDate: td3.documentExpiryDate,
    documentIssuingCountry: normalizeCountryToAlpha2(td3.issuingCountryAlpha3),
    nationality: normalizeCountryToAlpha2(td3.nationalityAlpha3),
    rawMrzValidated: true,
    sourceMethod,
  };
}

export class OnDeviceDocumentScanner {
  private worker: Worker | null = null;

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL("./paddle-ocr.worker.ts", import.meta.url), {
        type: "module",
      });
    }
    return this.worker;
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  public async scanImageData(
    imageData: ImageData,
    mode: "passport_mrz" | "drivers_license_pdf417",
    originType: "camera" | "file",
  ): Promise<ScannedPassengerFields | null> {
    if (mode === "drivers_license_pdf417") {
      return this.scanPdf417Only(imageData, originType);
    }

    const ocrLines = await this.recognizeMrzLinesInWorker(imageData);
    return parseMrzLinesToPassengerFields(
      ocrLines,
      originType === "camera" ? "camera_mrz" : "file_mrz",
    );
  }

  private recognizeMrzLinesInWorker(imageData: ImageData): Promise<string[]> {
    const worker = this.getWorker();
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        worker.removeEventListener("message", onMessage);
        reject(new Error("OCR worker timed out"));
      }, 12000);

      const onMessage = (event: MessageEvent<OcrWorkerResponse>) => {
        if (event.data?.id !== requestId) return;
        window.clearTimeout(timeout);
        worker.removeEventListener("message", onMessage);
        if (!event.data.ok) {
          reject(new Error(event.data.error || "OCR recognition error"));
          return;
        }
        resolve(event.data.lines || []);
      };

      worker.addEventListener("message", onMessage);
      const payload: OcrWorkerRequest = {
        id: requestId,
        type: "RECOGNIZE_MRZ",
        imageData,
      };
      worker.postMessage(payload);
    });
  }

  /**
   * Scans PDF417 barcodes strictly for Driver's Licenses using self-hosted WASM.
   * Zero QRCode fallback for MRZ.
   */
  private async scanPdf417Only(
    imageData: ImageData,
    originType: "camera" | "file",
  ): Promise<ScannedPassengerFields | null> {
    const wasmPath = assertSameOriginPath(SELF_HOSTED_ZXING_WASM);
    const zxingModule = await import("zxing-wasm/reader").catch(() => null);
    if (!zxingModule || typeof zxingModule.readBarcodesFromImageData !== "function") {
      return null;
    }

    if (typeof zxingModule.setZXingModuleOverrides === "function") {
      zxingModule.setZXingModuleOverrides({
        locateFile: (file: string) =>
          file.endsWith(".wasm") ? wasmPath : assertSameOriginPath(`/scanner-assets/zxing/${file}`),
      });
    }

    const results = await zxingModule.readBarcodesFromImageData(imageData, {
      formats: ["PDF417"],
      tryHarder: true,
      maxNumberOfSymbols: 1,
    });

    const rawText = results?.[0]?.text;
    if (!rawText) return null;

    const parsed = parseAamvaPdf417(rawText);
    if (!parsed) return null;

    return {
      ...parsed,
      sourceMethod: originType === "camera" ? "camera_pdf417" : "file_pdf417",
    };
  }
}
