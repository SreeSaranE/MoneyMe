import { useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useShareIntentContext, type ShareIntent } from "expo-share-intent";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  KeyValueRow,
  PillButton,
  SectionLabel,
  StatusDot,
  SurfaceCard,
  TopBar,
} from "@/components/ui";
import { getDatabase } from "@/data/db/client";
import { buildCapturedShareEvent } from "@/features/share-intake/probeUtils";
import { runBackgroundShareTask } from "@/features/share-intake/registerBackgroundShareTask";
import { useTransactionStore } from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";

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
  const { colors, radii, spacing, typography } = useTheme();
  const { isReady, hasShareIntent, error, resetShareIntent } =
    useShareIntentContext();
  const lastRawSharePayload = useTransactionStore(
    (s) => s.lastRawSharePayload
  );
  const handleIncomingShare = useTransactionStore(
    (s) => s.handleIncomingShare
  );

  const [sqliteStatus] = useState<string>(() => probeSqliteVersion());

  const captured = useMemo(
    () =>
      lastRawSharePayload ? buildCapturedShareEvent(lastRawSharePayload) : null,
    [lastRawSharePayload]
  );
  const formattedPayloadJson = useMemo(
    () => (captured ? JSON.stringify(captured.payload, null, 2) : ""),
    [captured]
  );
  const latestFile = captured?.payload.files?.[0] ?? null;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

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
      handleBack();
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

  const handleSimulateBackgroundShare = () => {
    const epochSec = Math.floor(Date.now() / 1000);
    void runBackgroundShareTask({
      payloadJson: JSON.stringify({
        files: [
          {
            fileName: `${epochSec} - 10.00 To K M STORES on Google Pay.png`,
            mimeType: "image/png",
            path: "",
            size: 197046,
          },
        ],
        receivedAtMs: Date.now(),
      }),
    });
  };

  const handleSimulateBackgroundUnmatchedShare = () => {
    void runBackgroundShareTask({
      payloadJson: JSON.stringify({
        files: [
          {
            fileName: `Screenshot_${Date.now()}.png`,
            mimeType: "image/png",
            path: "",
            size: 120000,
          },
        ],
        receivedAtMs: Date.now(),
      }),
    });
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.canvas }]}
      edges={["top", "bottom"]}
    >
      <TopBar
        variant="back"
        onBack={handleBack}
        right={
          <Text style={[styles.diagRight, { color: colors.textTertiary }]}>
            Diagnostics
          </Text>
        }
      />

      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: spacing.screenBottom,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text
          style={[
            typography.heroTitle,
            styles.heroTitle,
            { color: colors.text },
          ]}
        >
          Share Probe
        </Text>

        <SectionLabel tight>Native Health</SectionLabel>
        <SurfaceCard>
          <KeyValueRow
            label="Database"
            value={sqliteStatus}
            valueColor={
              sqliteStatus.startsWith("SQLite Error")
                ? colors.danger
                : colors.accentGreen
            }
            isFirst
          />
          <KeyValueRow
            label="Share Module"
            value={`${isReady ? "Ready" : "Initializing..."} · ${
              hasShareIntent ? "Active Intent" : "Idle"
            }`}
            showTopDivider
            isLast
          />
          {error ? (
            <Text style={[styles.errorText, { color: colors.danger }]}>
              Error: {error}
            </Text>
          ) : null}
        </SurfaceCard>

        <SectionLabel>Simulate Incoming Share</SectionLabel>
        <SurfaceCard style={styles.simCard}>
          <PillButton
            label="Simulate GPay Share (₹10.00 To K M STORES)"
            variant="primary"
            size="lg"
            fullWidth
            onPress={handleSimulateSampleShare}
          />
          <PillButton
            label="Simulate Unmatched Screenshot Fallback"
            variant="outline"
            size="md"
            fullWidth
            onPress={handleSimulateUnmatchedShare}
          />
          <PillButton
            label="Simulate Background Share (Notification)"
            variant="outline"
            size="md"
            fullWidth
            onPress={handleSimulateBackgroundShare}
          />
          <PillButton
            label="Simulate Background Error Notification"
            variant="outline"
            size="md"
            fullWidth
            onPress={handleSimulateBackgroundUnmatchedShare}
          />
          <PillButton
            label="Reset Native Intent State"
            variant="outline"
            size="md"
            fullWidth
            onPress={() => resetShareIntent()}
          />
        </SurfaceCard>

        <SectionLabel>Last Raw ShareIntent Payload</SectionLabel>
        <SurfaceCard style={styles.payloadCard}>
          {!captured ? (
            <Text style={[typography.body, { color: colors.textSecondary }]}>
              No share received in this session yet. Share a GPay screenshot to
              MoneyMe or run a simulation above.
            </Text>
          ) : (
            <>
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: colors.surface,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <StatusDot
                  size={7}
                  tone={captured.matchesGPayPattern ? "success" : "warning"}
                />
                <Text style={[styles.badgeText, { color: colors.text }]}>
                  {captured.matchesGPayPattern
                    ? "Matches GPay title pattern"
                    : "Did not match GPay title pattern"}
                </Text>
              </View>

              <View style={styles.fieldRow}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textTertiary }]}
                >
                  Candidate Title
                </Text>
                <Text
                  style={[styles.monoValue, { color: colors.text }]}
                  selectable
                >
                  {captured.candidateTitle ?? "(none)"}
                </Text>
              </View>

              {latestFile?.path ? (
                <Image
                  source={{ uri: latestFile.path }}
                  style={[
                    styles.previewImage,
                    { backgroundColor: colors.surface },
                  ]}
                  resizeMode="contain"
                />
              ) : null}

              <View
                style={[
                  styles.codeBox,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.separator,
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text
                  style={[styles.codeText, { color: colors.text }]}
                  selectable
                >
                  {formattedPayloadJson}
                </Text>
              </View>
            </>
          )}
        </SurfaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    paddingTop: 4,
  },
  diagRight: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  heroTitle: {
    marginBottom: 12,
  },
  errorText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 13,
    marginTop: 8,
  },
  simCard: {
    gap: 8,
  },
  payloadCard: {
    gap: 10,
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
  },
  fieldRow: {
    gap: 2,
  },
  fieldLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  monoValue: {
    fontSize: 13,
    fontFamily: "monospace",
  },
  previewImage: {
    width: "100%",
    height: 180,
    borderRadius: 10,
  },
  codeBox: {
    borderWidth: 1,
    padding: 12,
  },
  codeText: {
    fontSize: 12,
    fontFamily: "monospace",
  },
});
