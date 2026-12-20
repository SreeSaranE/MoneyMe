import type { CashflowDirection } from "@/features/parser/types";

export type WizardStep = "amount" | "from" | "to" | "details";
export type WizardProgressStep = Exclude<WizardStep, "details">;

const FULL_STEPS: readonly WizardStep[] = ["amount", "from", "to", "details"];
const SINGLE_ACCOUNT_DEBIT_STEPS: readonly WizardStep[] = [
  "amount",
  "to",
  "details",
];
const SINGLE_ACCOUNT_CREDIT_STEPS: readonly WizardStep[] = [
  "amount",
  "from",
  "details",
];
const TWO_ACCOUNT_TRANSFER_STEPS: readonly WizardStep[] = [
  "amount",
  "from",
  "details",
];

const FULL_PROGRESS_STEPS: readonly WizardProgressStep[] = [
  "amount",
  "from",
  "to",
];
const SINGLE_ACCOUNT_DEBIT_PROGRESS: readonly WizardProgressStep[] = [
  "amount",
  "to",
];
const SINGLE_ACCOUNT_CREDIT_PROGRESS: readonly WizardProgressStep[] = [
  "amount",
  "from",
];
const TWO_ACCOUNT_TRANSFER_PROGRESS: readonly WizardProgressStep[] = [
  "amount",
  "from",
];

export function getTransactionWizardSteps(
  direction: CashflowDirection,
  accountCount: number
): readonly WizardStep[] {
  if (accountCount === 1) {
    return direction === "debit"
      ? SINGLE_ACCOUNT_DEBIT_STEPS
      : SINGLE_ACCOUNT_CREDIT_STEPS;
  }
  return FULL_STEPS;
}

export function getTransactionProgressSteps(
  direction: CashflowDirection,
  accountCount: number
): readonly WizardProgressStep[] {
  if (accountCount === 1) {
    return direction === "debit"
      ? SINGLE_ACCOUNT_DEBIT_PROGRESS
      : SINGLE_ACCOUNT_CREDIT_PROGRESS;
  }
  return FULL_PROGRESS_STEPS;
}

export function getNextTransactionStep(
  current: WizardStep,
  direction: CashflowDirection,
  accountCount: number
): WizardStep {
  const steps = getTransactionWizardSteps(direction, accountCount);
  const idx = steps.indexOf(current);
  if (idx === -1 || idx >= steps.length - 1) {
    return "details";
  }
  return steps[idx + 1];
}

export function getPrevTransactionStep(
  current: WizardStep,
  direction: CashflowDirection,
  accountCount: number
): WizardStep | null {
  if (current === "amount") {
    return null;
  }
  const steps = getTransactionWizardSteps(direction, accountCount);
  const idx = steps.indexOf(current);
  if (idx <= 0) {
    return "amount";
  }
  return steps[idx - 1];
}

export function resolveTransactionStepOnDirectionChange(params: {
  currentStep: WizardStep;
  nextDirection: CashflowDirection;
  accountCount: number;
  hasCounterparty: boolean;
}): WizardStep {
  const { currentStep, nextDirection, accountCount, hasCounterparty } = params;
  if (currentStep === "amount" || currentStep === "details") {
    return currentStep;
  }
  if (accountCount === 1) {
    return nextDirection === "debit" ? "to" : "from";
  }
  if (currentStep === "to") {
    if (nextDirection === "credit") {
      return hasCounterparty ? "to" : "from";
    }
    return "from";
  }
  return "from";
}

export function getSelfTransferWizardSteps(
  accountCount: number
): readonly WizardStep[] {
  if (accountCount === 2) {
    return TWO_ACCOUNT_TRANSFER_STEPS;
  }
  return FULL_STEPS;
}

export function getSelfTransferProgressSteps(
  accountCount: number
): readonly WizardProgressStep[] {
  if (accountCount === 2) {
    return TWO_ACCOUNT_TRANSFER_PROGRESS;
  }
  return FULL_PROGRESS_STEPS;
}

export function getNextSelfTransferStep(
  current: WizardStep,
  accountCount: number
): WizardStep {
  const steps = getSelfTransferWizardSteps(accountCount);
  const idx = steps.indexOf(current);
  if (idx === -1 || idx >= steps.length - 1) {
    return "details";
  }
  return steps[idx + 1];
}

export function getPrevSelfTransferStep(
  current: WizardStep,
  accountCount: number
): WizardStep | null {
  if (current === "amount") {
    return null;
  }
  const steps = getSelfTransferWizardSteps(accountCount);
  const idx = steps.indexOf(current);
  if (idx <= 0) {
    return "amount";
  }
  return steps[idx - 1];
}
