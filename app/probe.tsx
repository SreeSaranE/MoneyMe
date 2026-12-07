import { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { useShareIntentContext, type ShareIntent } from "expo-share-intent";
import { SafeAreaView } from "react-native-safe-area-context";

import { getDatabase } from "@/data/db/client";
import { buildCapturedShareEvent } from "@/features/share-intake/probeUtils";
import { useTransactionStore } from "@/store/useTransactionStore";

function probeSqliteVersion(): string {
  try {
    const db = getDatabase();
    const row = db.getFirstSync<{ version: string }>(
      "SELECT sqlite_version() AS version"
    );
    return row?.version ? `SQLite ${row.version}` : "SQLite OK";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `SQLite Error: ${message}`;
  }
}

export default function ShareProbeScreen() {
  const { isReady, hasShareIntent, error, resetShareIntent } =
    useShareIntentContext();
  const lastRawSharePayload = useTransactionStore(
    (s) => s.lastRawSharePayload
  );
  const handleIncomingShare = useTransactionStore(
    (s) => s.handleIncomingShare
  );

  const [sqliteStatus] = useState<string>(() => probeSqliteVersion());

  const captured = lastRawSharePayload
    ? buildCapturedShareEvent(lastRawSharePayload)
    : null;
  const latestFile = captured?.payload.files?.[0] ?? null;

  const handleSimulateSampleShare = () => {
    const epochSec = Math.floor(Date.now() / 1000);
    const simulated: ShareIntent = {
      type: "media",
      files: [
        {
          fileName: `${epochSec} - 10.00 To K M STORES on Google Pay.png`,
          mimeType: "image/png",
          path: "",
          size: 197046,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: null,
    };

    const outcome = handleIncomingShare(simulated);
    if (outcome.kind === "created" || outcome.kind === "duplicate") {
      router.back();
    }
  };

  const handleSimulateUnmatchedShare = () => {
    const simulated: ShareIntent = {
      type: "media",
      files: [
        {
          fileName: "Screenshot_20261204_130122.png",
          mimeType: "image/png",
          path: "",
          size: 120000,
          width: 1080,
          height: 2400,
          duration: null,
        },
      ],
      text: null,
      webUrl: null,
      meta: null,
    };

    const outcome = handleIncomingShare(simulated);
    if (outcome.kind === "unmatched") {
      router.replace("/transaction-form?mode=fallback");
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Native Health</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Database</Text>
            <Text style={styles.value}>{sqliteStatus}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Share Module</Text>
            <Text style={styles.value}>
              {isReady ? "Ready" : "Initializing..."} ·{" "}
              {hasShareIntent ? "Active Intent" : "Idle"}
            </Text>
          </View>
          {error ? <Text style={styles.errorText}>Error: {error}</Text> : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Quick Dev Simulation</Text>
          <View style={styles.buttonColumn}>
            <Pressable style={styles.button} onPress={handleSimulateSampleShare}>
              <Text style={styles.buttonText}>
                Simulate GPay Share (₹10.00 To K M STORES)
              </Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.secondaryButton]}
              onPress={handleSimulateUnmatchedShare}
            >
              <Text style={[styles.buttonText, styles.secondaryButtonText]}>
                Simulate Unmatched Screenshot Fallback
              </Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.secondaryButton]}
              onPress={() => resetShareIntent()}
            >
              <Text style={[styles.buttonText, styles.secondaryButtonText]}>
                Reset Native Intent State
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Last Raw ShareIntent Payload</Text>
          {!captured ? (
            <Text style={styles.emptyText}>
              No share received in this session yet. Share a GPay screenshot to
              MoneyMe or run a simulation above.
            </Text>
          ) : (
            <>
              <View
                style={[
                  styles.badge,
                  captured.matchesGPayPattern
                    ? styles.badgeSuccess
                    : styles.badgeWarn,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    captured.matchesGPayPattern
                      ? styles.badgeSuccessText
                      : styles.badgeWarnText,
                  ]}
                >
                  {captured.matchesGPayPattern
                    ? "Matches GPay title pattern"
                    : "Did not match GPay title pattern"}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Candidate Title</Text>
                <Text style={styles.monoValue} selectable>
                  {captured.candidateTitle ?? "(none)"}
                </Text>
              </View>

              {latestFile?.path ? (
                <Image
                  source={{ uri: latestFile.path }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              ) : null}

              <View style={styles.codeBox}>
                <Text style={styles.codeText} selectable>
                  {JSON.stringify(captured.payload, null, 2)}
                </Text>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    padding: 16,
    gap: 14,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  row: {
    gap: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  value: {
    fontSize: 14,
    color: "#0F172A",
  },
  monoValue: {
    fontSize: 13,
    fontFamily: "monospace",
    color: "#0F172A",
  },
  emptyText: {
    fontSize: 14,
    color: "#64748B",
  },
  errorText: {
    fontSize: 13,
    color: "#DC2626",
    fontWeight: "600",
  },
  buttonColumn: {
    gap: 8,
  },
  button: {
    backgroundColor: "#0F172A",
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  secondaryButton: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#CBD5E1",
  },
  secondaryButtonText: {
    color: "#0F172A",
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeSuccess: {
    backgroundColor: "#DCFCE7",
  },
  badgeWarn: {
    backgroundColor: "#FEF3C7",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  badgeSuccessText: {
    color: "#166534",
  },
  badgeWarnText: {
    color: "#92400E",
  },
  previewImage: {
    width: "100%",
    height: 180,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },
  codeBox: {
    backgroundColor: "#0F172A",
    borderRadius: 8,
    padding: 12,
  },
  codeText: {
    fontSize: 12,
    fontFamily: "monospace",
    color: "#E2E8F0",
  },
});
