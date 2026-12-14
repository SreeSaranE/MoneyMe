export type CashflowDirection = "debit" | "credit";
export type TransactionDirection = CashflowDirection | "transfer";

export interface ParsedTransaction {
  occurredAt: number;
  amountMinor: number;
  currency: string;
  direction: CashflowDirection;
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
