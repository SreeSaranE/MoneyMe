export type TransactionDirection = "debit" | "credit";

export interface ParsedTransaction {
  occurredAt: number;
  amountMinor: number;
  currency: string;
  direction: TransactionDirection;
  recipientDisplayName: string;
  recipientNormalizedName: string;
  fingerprint: string;
  rawTitle: string;
  strategy: string;
}

export type ParseResult =
  | {
      ok: true;
      data: ParsedTransaction;
    }
  | {
      ok: false;
      reason: string;
      rawTitle: string;
    };
