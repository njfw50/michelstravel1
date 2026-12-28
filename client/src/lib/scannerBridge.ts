// REMOVED: Mobile Scanner Bridge is deprecated. Typed no-op stubs keep
// existing call sites compiling without reviving the removed bridge.
export interface ScannerLinkOptions {
  sessionId: string;
  lang: string;
  origin: string;
}

export type ScanResultHandler = (data: unknown) => void;

export const generateSessionId = (): string => "";
export const buildScannerLink = (_options: ScannerLinkOptions): string => "";
export const listenForScanResult = (
  _sessionId: string,
  _handler: ScanResultHandler,
): (() => void) => () => {};
