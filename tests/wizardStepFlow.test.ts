import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getNextSelfTransferStep,
  getNextTransactionStep,
  getPrevSelfTransferStep,
  getPrevTransactionStep,
  getSelfTransferProgressSteps,
  getSelfTransferWizardSteps,
  getTransactionProgressSteps,
  getTransactionWizardSteps,
  resolveTransactionStepOnDirectionChange,
} from "@/utils/wizardStepFlow";

describe("wizardStepFlow — transaction form", () => {
  it("uses full 3-bar flow when 2+ accounts exist", () => {
    assert.deepEqual(getTransactionWizardSteps("debit", 2), [
      "amount",
      "from",
      "to",
      "details",
    ]);
    assert.deepEqual(getTransactionProgressSteps("debit", 2), [
      "amount",
      "from",
      "to",
    ]);
    assert.equal(getNextTransactionStep("amount", "debit", 3), "from");
    assert.equal(getNextTransactionStep("from", "debit", 3), "to");
    assert.equal(getNextTransactionStep("to", "debit", 3), "details");
    assert.equal(getNextTransactionStep("details", "debit", 3), "details");

    assert.equal(getPrevTransactionStep("amount", "debit", 3), null);
    assert.equal(getPrevTransactionStep("from", "debit", 3), "amount");
    assert.equal(getPrevTransactionStep("to", "debit", 3), "from");
    assert.equal(getPrevTransactionStep("details", "debit", 3), "to");
  });

  it("skips AccountStep cleanly for single-account users (2 bars)", () => {
    assert.deepEqual(getTransactionWizardSteps("debit", 1), [
      "amount",
      "to",
      "details",
    ]);
    assert.deepEqual(getTransactionProgressSteps("debit", 1), ["amount", "to"]);
    assert.equal(getNextTransactionStep("amount", "debit", 1), "to");
    assert.equal(getNextTransactionStep("to", "debit", 1), "details");
    assert.equal(getPrevTransactionStep("to", "debit", 1), "amount");
    assert.equal(getPrevTransactionStep("details", "debit", 1), "to");
    // Defensive fallback if step was somehow skipped "from"
    assert.equal(getPrevTransactionStep("from", "debit", 1), "amount");

    assert.deepEqual(getTransactionWizardSteps("credit", 1), [
      "amount",
      "from",
      "details",
    ]);
    assert.deepEqual(getTransactionProgressSteps("credit", 1), [
      "amount",
      "from",
    ]);
    assert.equal(getNextTransactionStep("amount", "credit", 1), "from");
    assert.equal(getNextTransactionStep("from", "credit", 1), "details");
    assert.equal(getPrevTransactionStep("from", "credit", 1), "amount");
    assert.equal(getPrevTransactionStep("details", "credit", 1), "from");
    assert.equal(getPrevTransactionStep("to", "credit", 1), "amount");
  });

  it("resolves step cleanly when toggling direction", () => {
    // Amount and details never move
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "amount",
        nextDirection: "credit",
        accountCount: 1,
        hasCounterparty: false,
      }),
      "amount"
    );
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "details",
        nextDirection: "debit",
        accountCount: 2,
        hasCounterparty: true,
      }),
      "details"
    );

    // Single-account stays on PartyStep
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "to",
        nextDirection: "credit",
        accountCount: 1,
        hasCounterparty: false,
      }),
      "from"
    );
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "from",
        nextDirection: "debit",
        accountCount: 1,
        hasCounterparty: true,
      }),
      "to"
    );

    // Multi-account matches prior behavior
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "to",
        nextDirection: "credit",
        accountCount: 2,
        hasCounterparty: true,
      }),
      "to"
    );
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "to",
        nextDirection: "credit",
        accountCount: 2,
        hasCounterparty: false,
      }),
      "from"
    );
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "to",
        nextDirection: "debit",
        accountCount: 2,
        hasCounterparty: true,
      }),
      "from"
    );
    assert.equal(
      resolveTransactionStepOnDirectionChange({
        currentStep: "from",
        nextDirection: "credit",
        accountCount: 2,
        hasCounterparty: false,
      }),
      "from"
    );
  });
});

describe("wizardStepFlow — self transfer", () => {
  it("skips redundant To step when exactly 2 accounts exist (2 bars)", () => {
    assert.deepEqual(getSelfTransferWizardSteps(2), [
      "amount",
      "from",
      "details",
    ]);
    assert.deepEqual(getSelfTransferProgressSteps(2), ["amount", "from"]);
    assert.equal(getNextSelfTransferStep("amount", 2), "from");
    assert.equal(getNextSelfTransferStep("from", 2), "details");
    assert.equal(getNextSelfTransferStep("details", 2), "details");
    assert.equal(getPrevSelfTransferStep("amount", 2), null);
    assert.equal(getPrevSelfTransferStep("from", 2), "amount");
    assert.equal(getPrevSelfTransferStep("details", 2), "from");
    assert.equal(getPrevSelfTransferStep("to", 2), "amount");
  });

  it("keeps full 3-bar flow for <2 (guard reachable) and 3+ accounts", () => {
    for (const count of [0, 1, 3, 5]) {
      assert.deepEqual(getSelfTransferWizardSteps(count), [
        "amount",
        "from",
        "to",
        "details",
      ]);
      assert.deepEqual(getSelfTransferProgressSteps(count), [
        "amount",
        "from",
        "to",
      ]);
      assert.equal(getNextSelfTransferStep("amount", count), "from");
      assert.equal(getNextSelfTransferStep("from", count), "to");
      assert.equal(getNextSelfTransferStep("to", count), "details");
      assert.equal(getPrevSelfTransferStep("from", count), "amount");
      assert.equal(getPrevSelfTransferStep("to", count), "from");
      assert.equal(getPrevSelfTransferStep("details", count), "to");
    }
  });
});
