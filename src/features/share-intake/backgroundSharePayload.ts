import type { ShareIntent, ShareIntentFile } from "expo-share-intent";

import type { ShareIntakeOutcome } from "@/features/share-intake/processShareIntent";
import type { PendingShareFallback } from "@/store/transactionStoreCore";
import { formatMinorCurrency } from "@/utils/formatters";

export const BACKGROUND_SHARE_TASK_NAME = "MoneyMeBackgroundShare";

export interface NativeBackgroundShareFile {
  fileName?: string | null;
  path?: string | null;
  contentUri?: string | null;
  mimeType?: string | null;
  size?: number | null;
}

export interface NativeBackgroundSharePayload {
  files?: NativeBackgroundShareFile[] | null;
  text?: string | null;
  metaTitle?: string | null;
  receivedAtMs?: number | null;
  error?: string | null;
}

export interface BackgroundShareNotification {
  tone: "success" | "info" | "warning" | "error";
  title: string;
  body: string;
  route: string;
  fallback?: PendingShareFallback;
}

function asTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNonNegativeFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return null;
}

function normalizeNativeFile(raw: unknown): ShareIntentFile | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const fileName = asTrimmedString(record.fileName) ?? "";
  const path =
    asTrimmedString(record.path) ?? asTrimmedString(record.contentUri) ?? "";
  const mimeType = asTrimmedString(record.mimeType) ?? "image/*";
  const size = asNonNegativeFiniteNumber(record.size);

  return {
    fileName,
    path,
    mimeType,
    size,
    width: null,
    height: null,
    duration: null,
  };
}

/**
 * Parses Headless JS task data emitted by Android's ShareHeadlessTaskService
 * into the existing ShareIntent shape used by processIncomingShareIntentBatch.
 */
export function parseNativeBackgroundSharePayload(
  rawTaskData: unknown
): { ok: true; shareIntent: ShareIntent } | { ok: false; error: string } {
  if (
    typeof rawTaskData !== "object" ||
    rawTaskData === null ||
    Array.isArray(rawTaskData)
  ) {
    return { ok: false, error: "Invalid background share payload." };
  }

  let payloadObj: Record<string, unknown>;
  const outer = rawTaskData as Record<string, unknown>;

  if (typeof outer.payloadJson === "string") {
    const rawJson = outer.payloadJson.trim();
    if (!rawJson) {
      return { ok: false, error: "Empty background share payload." };
    }
    try {
      const parsed: unknown = JSON.parse(rawJson);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        return { ok: false, error: "Malformed background share payload." };
      }
      payloadObj = parsed as Record<string, unknown>;
    } catch {
      return { ok: false, error: "Could not parse background share data." };
    }
  } else {
    payloadObj = outer;
  }

  const nativeError = asTrimmedString(payloadObj.error);
  if (nativeError) {
    return { ok: false, error: nativeError };
  }

  const rawFiles = payloadObj.files;
  const files: ShareIntentFile[] = Array.isArray(rawFiles)
    ? rawFiles
        .map(normalizeNativeFile)
        .filter((f): f is ShareIntentFile => f !== null)
    : [];

  const text = asTrimmedString(payloadObj.text);
  const metaTitle = asTrimmedString(payloadObj.metaTitle);

  const shareIntent: ShareIntent = {
    type: files.length > 0 ? "media" : "text",
    files: files.length > 0 ? files : null,
    text,
    webUrl: null,
    meta: metaTitle ? { title: metaTitle } : null,
  };

  return { ok: true, shareIntent };
}

function toFallback(
  unmatched: Extract<ShareIntakeOutcome, { kind: "unmatched" }>
): PendingShareFallback {
  return {
    rawTitle: unmatched.rawTitle,
    reason: unmatched.reason,
    imageUri: unmatched.imageUri,
  };
}

/**
 * Builds the local notification banner content and tap route for a background
 * share intake result.
 */
export function buildBackgroundShareNotification(input: {
  outcomes: ShareIntakeOutcome[];
  errorMessage?: string | null;
}): BackgroundShareNotification {
  const { outcomes } = input;
  const errorMessage = asTrimmedString(input.errorMessage);

  const created = outcomes.filter(
    (o): o is Extract<ShareIntakeOutcome, { kind: "created" }> =>
      o.kind === "created"
  );
  const duplicates = outcomes.filter(
    (o): o is Extract<ShareIntakeOutcome, { kind: "duplicate" }> =>
      o.kind === "duplicate"
  );
  const unmatched = outcomes.filter(
    (o): o is Extract<ShareIntakeOutcome, { kind: "unmatched" }> =>
      o.kind === "unmatched"
  );

  const firstUnmatchedFallback =
    unmatched.length > 0 ? toFallback(unmatched[0]) : undefined;

  if (errorMessage && created.length === 0) {
    return {
      tone: "error",
      title: "MoneyMe · Couldn't save transaction",
      body: errorMessage,
      route: "/transaction-form?mode=fallback",
      ...(firstUnmatchedFallback ? { fallback: firstUnmatchedFallback } : {}),
    };
  }

  if (outcomes.length === 0) {
    return {
      tone: "error",
      title: "MoneyMe · Couldn't read receipt",
      body: "No shared receipt content found. Tap to enter manually.",
      route: "/transaction-form?mode=fallback",
    };
  }

  if (outcomes.length === 1) {
    const single = outcomes[0];
    if (single.kind === "created") {
      const tx = single.transaction;
      const amountLabel = formatMinorCurrency(tx.amountMinor, tx.currency);
      const verb = tx.direction === "credit" ? "Received" : "Paid";
      const prep = tx.direction === "credit" ? "from" : "to";

      if (single.needsCategorization) {
        return {
          tone: "success",
          title: "MoneyMe · Transaction saved",
          body: `${verb} ${amountLabel} ${prep} ${tx.recipientDisplayName} · Tap to assign category`,
          route: "/categories?tab=rules",
        };
      }

      const categorySuffix = tx.categoryName ? ` · ${tx.categoryName}` : "";
      return {
        tone: "success",
        title: "MoneyMe · Transaction saved",
        body: `${verb} ${amountLabel} ${prep} ${tx.recipientDisplayName}${categorySuffix}`,
        route: "/transactions",
      };
    }

    if (single.kind === "duplicate") {
      const tx = single.transaction;
      const amountLabel = formatMinorCurrency(tx.amountMinor, tx.currency);
      const prep = tx.direction === "credit" ? "from" : "to";
      return {
        tone: "info",
        title: "MoneyMe · Already recorded",
        body: `${amountLabel} ${prep} ${tx.recipientDisplayName} is already in your ledger.`,
        route: "/transactions",
      };
    }

    return {
      tone: "error",
      title: "MoneyMe · Couldn't read receipt",
      body: "Could not read GPay details. Tap to enter manually.",
      route: "/transaction-form?mode=fallback",
      fallback: toFallback(single),
    };
  }

  if (created.length > 0) {
    const parts = [
      `Saved ${created.length} transaction${created.length === 1 ? "" : "s"}`,
    ];
    if (duplicates.length > 0) {
      parts.push(`${duplicates.length} duplicate`);
    }
    if (unmatched.length > 0) {
      parts.push(`${unmatched.length} need manual entry`);
    }
    const anyNeedsCat = created.some((o) => o.needsCategorization);
    const route =
      unmatched.length > 0
        ? "/transaction-form?mode=fallback"
        : anyNeedsCat
          ? "/categories?tab=rules"
          : "/transactions";

    return {
      tone: unmatched.length > 0 ? "warning" : "success",
      title: `MoneyMe · Saved ${created.length} transaction${created.length === 1 ? "" : "s"}`,
      body: parts.join(" · "),
      route,
      ...(unmatched.length > 0 && firstUnmatchedFallback
        ? { fallback: firstUnmatchedFallback }
        : {}),
    };
  }

  if (unmatched.length > 0) {
    return {
      tone: "error",
      title: "MoneyMe · Couldn't read receipts",
      body: `Could not auto-read ${unmatched.length} shared items. Tap to enter manually.`,
      route: "/transaction-form?mode=fallback",
      ...(firstUnmatchedFallback ? { fallback: firstUnmatchedFallback } : {}),
    };
  }

  return {
    tone: "info",
    title: "MoneyMe · Already recorded",
    body: `All ${duplicates.length} transactions are already in your ledger.`,
    route: "/transactions",
  };
}
