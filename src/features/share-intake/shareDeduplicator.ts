import type { ShareIntent } from "expo-share-intent";

export const SHARE_BURST_DEDUPE_WINDOW_MS = 3000;

/**
 * Builds a deterministic signature for an incoming ShareIntent payload so
 * duplicate native emissions for the same share can be recognized even if
 * temporary cache file paths differ.
 */
export function buildShareIntentSignature(shareIntent: ShareIntent): string {
  const files = (shareIntent.files ?? []).map((file) => {
    const fileName = file?.fileName?.trim() ?? "";
    return {
      fileName,
      // When display fileName is present (e.g. GPay screenshot filename), omit
      // the generated cache path so a re-copied temp file matches the same share.
      path: fileName ? "" : (file?.path?.trim() ?? ""),
      mimeType: file?.mimeType?.trim() ?? "",
      size: file?.size ?? null,
    };
  });

  return JSON.stringify({
    type: shareIntent.type ?? "",
    text: shareIntent.text?.trim() ?? "",
    webUrl: shareIntent.webUrl?.trim() ?? "",
    metaTitle: shareIntent.meta?.title?.trim() ?? "",
    files,
  });
}

export interface ShareIntentDeduplicator {
  shouldProcess: (shareIntent: ShareIntent, nowMs?: number) => boolean;
  reset: () => void;
}

/**
 * Prevents duplicate `expo-share-intent` emissions within a single foreground
 * share delivery burst (even after `resetShareIntent()` clears `hasShareIntent`)
 * while allowing intentional re-shares after backgrounding or burst expiry.
 */
export function createShareIntentDeduplicator(
  burstWindowMs: number = SHARE_BURST_DEDUPE_WINDOW_MS
): ShareIntentDeduplicator {
  let lastSignature: string | null = null;
  let lastProcessedAtMs = 0;

  return {
    shouldProcess(shareIntent: ShareIntent, nowMs: number = Date.now()): boolean {
      const signature = buildShareIntentSignature(shareIntent);
      if (
        lastSignature !== null &&
        signature === lastSignature &&
        nowMs - lastProcessedAtMs < burstWindowMs
      ) {
        return false;
      }

      lastSignature = signature;
      lastProcessedAtMs = nowMs;
      return true;
    },
    reset() {
      lastSignature = null;
      lastProcessedAtMs = 0;
    },
  };
}
