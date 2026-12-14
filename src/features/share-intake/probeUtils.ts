import type { ShareIntent } from "expo-share-intent";

import {
  parseGPayTitle,
  parseShareCandidates,
} from "@/features/parser/gpayParser";

export interface CapturedShareEvent {
  id: string;
  receivedAt: string;
  payload: ShareIntent;
  candidateTitle: string | null;
  matchesGPayPattern: boolean;
}

function collectShareCandidates(
  shareIntent: ShareIntent
): (string | null | undefined)[] {
  const firstFile = shareIntent.files?.[0];
  return [
    firstFile?.fileName,
    firstFile?.path,
    shareIntent.meta?.title,
    shareIntent.text,
  ];
}

export function extractCandidateTitle(shareIntent: ShareIntent): string | null {
  const candidates = collectShareCandidates(shareIntent);
  const parsed = parseShareCandidates(candidates);
  if (parsed.ok) {
    return parsed.data.rawTitle;
  }

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed) {
      return trimmed;
    }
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
  const parsed = parseShareCandidates(collectShareCandidates(shareIntent));
  const candidateTitle = parsed.ok
    ? parsed.data.rawTitle
    : extractCandidateTitle(shareIntent);

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    receivedAt: new Date().toISOString(),
    payload: shareIntent,
    candidateTitle,
    matchesGPayPattern: parsed.ok,
  };
}
