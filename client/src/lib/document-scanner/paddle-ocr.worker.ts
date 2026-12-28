/// <reference lib="webworker" />
import type { OcrWorkerRequest, OcrWorkerResponse } from "./types";

const SELF_HOSTED_ASSET_BASE = "/scanner-assets/paddleocr";
const REQUIRED_SELF_HOSTED_FILES = [
  `${SELF_HOSTED_ASSET_BASE}/det.onnx`,
  `${SELF_HOSTED_ASSET_BASE}/rec.onnx`,
  `${SELF_HOSTED_ASSET_BASE}/ppocr_keys_v1.txt`,
] as const;

function assertSameOriginAssetUrl(assetPath: string): string {
  const resolved = new URL(assetPath, self.location.origin);
  if (resolved.origin !== self.location.origin) {
    throw new Error(`Blocked non-same-origin scanner asset: ${resolved.href}`);
  }
  return resolved.pathname;
}

let assetsVerified = false;
let dictionary: string[] = [];

async function ensureSelfHostedAssetsLoaded(): Promise<void> {
  if (assetsVerified) return;

  for (const path of REQUIRED_SELF_HOSTED_FILES) {
    assertSameOriginAssetUrl(path);
  }

  const [dictRes, detHead, recHead] = await Promise.all([
    fetch(assertSameOriginAssetUrl(`${SELF_HOSTED_ASSET_BASE}/ppocr_keys_v1.txt`), {
      credentials: "same-origin",
    }),
    fetch(assertSameOriginAssetUrl(`${SELF_HOSTED_ASSET_BASE}/det.onnx`), {
      method: "HEAD",
      credentials: "same-origin",
    }),
    fetch(assertSameOriginAssetUrl(`${SELF_HOSTED_ASSET_BASE}/rec.onnx`), {
      method: "HEAD",
      credentials: "same-origin",
    }),
  ]);

  if (!dictRes.ok || !detHead.ok || !recHead.ok) {
    throw new Error("Self-hosted PaddleOCR assets missing under /scanner-assets/paddleocr/");
  }

  const dictText = await dictRes.text();
  dictionary = dictText.split(/\r?\n/);
  assetsVerified = true;
}

async function runOnDeviceMrzOcr(imageData: ImageData): Promise<string[]> {
  await ensureSelfHostedAssetsLoaded();

  const runtime = (self as unknown as {
    __PADDLE_OCR_RUNTIME__?: {
      recognizeLines: (img: ImageData, config: { detPath: string; recPath: string; dict: string[] }) => Promise<string[]>;
    };
  }).__PADDLE_OCR_RUNTIME__;

  if (runtime && typeof runtime.recognizeLines === "function") {
    return runtime.recognizeLines(imageData, {
      detPath: assertSameOriginAssetUrl(`${SELF_HOSTED_ASSET_BASE}/det.onnx`),
      recPath: assertSameOriginAssetUrl(`${SELF_HOSTED_ASSET_BASE}/rec.onnx`),
      dict: dictionary,
    });
  }

  return [];
}

self.onmessage = async (event: MessageEvent<OcrWorkerRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== "RECOGNIZE_MRZ") return;

  try {
    const lines = await runOnDeviceMrzOcr(msg.imageData);
    const response: OcrWorkerResponse = {
      id: msg.id,
      ok: true,
      lines,
    };
    self.postMessage(response);
  } catch (err: any) {
    const response: OcrWorkerResponse = {
      id: msg.id,
      ok: false,
      lines: [],
      error: err?.message || "On-device OCR worker failed",
    };
    self.postMessage(response);
  }
};
