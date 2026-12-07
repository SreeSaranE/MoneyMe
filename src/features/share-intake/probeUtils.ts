import type { ShareIntent } from "expo-share-intent";

import { parseGPayTitle } from "@/features/parser/gpayParser";

export interface CapturedShareEvent {
  id: string;
  receivedAt: string;
  payload: ShareIntent;
  candidateTitle: string | null;
  matchesGPayPattern: boolean;
}

export function extractCandidateTitle(shareIntent: ShareIntent): string | null {
  const firstFileName = shareIntent.files?.[0]?.fileName?.trim();
  if (firstFileName) {
    return firstFileName;
  }

  const metaTitle = shareIntent.meta?.title?.trim();
  if (metaTitle) {
    return metaTitle;
  }

  const text = shareIntent.text?.trim();
  if (text) {
    return text;
  }

  return null;
}

export function checkGPayTitlePattern(candidate: string | null): boolean {
  if (!candidate) {
    return false;
  }
  return parseGPayTitle(candidate).ok;
}

export function buildCapturedShareEvent(
  shareIntent: ShareIntent
): CapturedShareEvent {
  const candidateTitle = extractCandidateTitle(shareIntent);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    receivedAt: new Date().toISOString(),
    payload: shareIntent,
    candidateTitle,
    matchesGPayPattern: checkGPayTitlePattern(candidateTitle),
  };
}
