import { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useShareIntentContext, type ShareIntent } from "expo-share-intent";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  BorderedCard,
  KeyValueRow,
  PillButton,
  SectionLabel,
  StatusDot,
  SurfaceCard,
  TopBar,
} from "@/components/ui";
import { getDatabase } from "@/data/db/client";
import { buildCapturedShareEvent } from "@/features/share-intake/probeUtils";
import { useTransactionStore } from "@/store/useTransactionStore";
import { useTheme } from "@/theme";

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
  const { colors, isDark, radii, spacing, typography } = useTheme();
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg }]}
      edges={["top", "bottom"]}
    >
      <TopBar variant="back" onBack={() => router.back()} />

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

        <SectionLabel style={styles.firstSectionLabel}>
          Native Health
        </SectionLabel>
        <BorderedCard>
          <KeyValueRow label="Database" value={sqliteStatus} isFirst />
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
        </BorderedCard>

        <SectionLabel>Quick Dev Simulation</SectionLabel>
        <SurfaceCard style={styles.simCard}>
          <PillButton
            label="Simulate GPay Share (₹10.00 To K M STORES)"
            variant="primary"
            size="md"
            fullWidth
            onPress={handleSimulateSampleShare}
            style={styles.simBtn}
          />
          <PillButton
            label="Simulate Unmatched Screenshot Fallback"
            variant="card"
            size="md"
            fullWidth
            onPress={handleSimulateUnmatchedShare}
            style={styles.simBtn}
          />
          <PillButton
            label="Reset Native Intent State"
            variant="card"
            size="md"
            fullWidth
            onPress={() => resetShareIntent()}
            style={styles.simBtn}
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
                    backgroundColor: isDark ? colors.pill : colors.card,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <StatusDot
                  size={8}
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
                    { backgroundColor: isDark ? colors.bg : colors.card },
                  ]}
                  resizeMode="contain"
                />
              ) : null}

              <View
                style={[
                  styles.codeBox,
                  {
                    backgroundColor: isDark ? colors.bg : colors.card,
                    borderColor: colors.separator,
                  },
                ]}
              >
                <Text
                  style={[styles.codeText, { color: colors.text }]}
                  selectable
                >
                  {JSON.stringify(captured.payload, null, 2)}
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
    paddingTop: 8,
  },
  heroTitle: {
    marginBottom: 4,
  },
  firstSectionLabel: {
    marginTop: 8,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 8,
  },
  simCard: {
    gap: 8,
  },
  simBtn: {
    height: 44,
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
    fontSize: 12,
    fontWeight: "600",
  },
  fieldRow: {
    gap: 2,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "600",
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
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  codeText: {
    fontSize: 12,
    fontFamily: "monospace",
  },
});
