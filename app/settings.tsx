import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ArrowLeftIcon,
  BottomSheetModal,
  ChevronIcon,
  CloseIcon,
  DownloadIcon,
  EyeOffIcon,
  UploadIcon,
  UserIcon,
} from "@/components/ui";
import {
  pickBackupJsonFile,
  type PickedBackupFile,
} from "@/features/backup/backupFiles";
import { MAX_USER_NAME_LENGTH } from "@/features/onboarding/userName";
import { useAndroidKeyboardOverlap } from "@/hooks/useAndroidKeyboardOverlap";
import {
  useTransactionStore,
  type ThemePreference,
} from "@/store/useTransactionStore";
import { FONT_FAMILY, useTheme } from "@/theme";
import {
  formatBackupRecency,
  formatTransactionDate,
} from "@/utils/formatters";

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

interface SettingsRowProps {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
  disabled?: boolean;
  showTopDivider?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

function SettingsRow({
  icon,
  title,
  subtitle,
  onPress,
  right,
  disabled = false,
  showTopDivider = false,
  isFirst = false,
  isLast = false,
}: SettingsRowProps) {
  const { colors, radii } = useTheme();

  const content = (
    <View
      style={[
        styles.rowInner,
        isFirst && styles.firstRow,
        isLast && styles.lastRow,
        showTopDivider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.separator,
        },
        disabled && styles.rowDisabled,
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colors.surface, borderRadius: radii.pill },
        ]}
      >
        {icon}
      </View>

      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, { color: colors.text }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.rowSub, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.rowRight}>
        {right}
        {onPress && !right ? (
          <ChevronIcon
            size={13}
            color={colors.textTertiary}
            direction="right"
          />
        ) : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          {
            opacity: pressed && !disabled ? 0.72 : 1,
          },
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

interface EditNameSheetProps {
  visible: boolean;
  initialName: string;
  onClose: () => void;
  onSave: (name: string) => boolean;
}

function EditNameSheet({
  visible,
  initialName,
  onClose,
  onSave,
}: EditNameSheetProps) {
  const { colors, isDark, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const backdropRef = useRef<ComponentRef<typeof View> | null>(null);
  const {
    overlap,
    keyboardVisible,
    onLayout: handleBackdropLayout,
  } = useAndroidKeyboardOverlap(backdropRef, visible);

  const [draft, setDraft] = useState(initialName);

  useEffect(() => {
    if (visible) {
      setDraft(initialName);
    }
  }, [visible, initialName]);

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  const handleSave = () => {
    Keyboard.dismiss();
    if (onSave(draft)) {
      onClose();
    }
  };

  const sheetBottomPadding =
    Platform.OS !== "ios" && keyboardVisible
      ? overlap + 16
      : Math.max(insets.bottom, 22);

  return (
    <BottomSheetModal
      visible={visible}
      onClose={handleClose}
      backdropAccessibilityLabel="Close display name editor"
      backdropRef={backdropRef}
      onBackdropLayout={handleBackdropLayout}
      avoidKeyboardOnIos
      sheetStyle={[
        styles.sheet,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
          paddingBottom: sheetBottomPadding,
        },
      ]}
    >
      <View style={styles.sheetHeader}>
        <Text style={[styles.sheetTitle, { color: colors.text }]}>
          Display Name
        </Text>
        <Pressable
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={({ pressed }) => [
            styles.closeBtn,
            {
              backgroundColor: colors.surface,
              borderRadius: radii.pill,
              opacity: pressed ? 0.65 : 1,
            },
          ]}
        >
          <CloseIcon size={13} color={colors.textSecondary} />
        </Pressable>
      </View>

      <Text style={[styles.sheetHelper, { color: colors.textSecondary }]}>
        Shown in your greeting on the Home screen.
      </Text>

      <TextInput
        value={draft}
        onChangeText={setDraft}
        maxLength={MAX_USER_NAME_LENGTH}
        placeholder="Your name"
        placeholderTextColor={colors.textTertiary}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={handleSave}
        style={[
          styles.nameInput,
          {
            backgroundColor: colors.surface,
            color: colors.text,
            borderColor: colors.separator,
            borderRadius: radii.md,
          },
        ]}
      />

      <View style={styles.sheetActions}>
        <Pressable
          onPress={handleSave}
          accessibilityRole="button"
          accessibilityLabel="Save"
          style={({ pressed }) => [
            styles.sheetPrimaryBtn,
            {
              backgroundColor: colors.inkIsland,
              borderColor: colors.inkIslandBorder,
              borderWidth: isDark ? 1 : 0,
              borderRadius: radii.pill,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[styles.sheetPrimaryText, { color: colors.inkIslandText }]}
          >
            Save
          </Text>
        </Pressable>
        <Pressable
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={({ pressed }) => [
            styles.sheetGhostBtn,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Text
            style={[styles.sheetGhostText, { color: colors.textSecondary }]}
          >
            Cancel
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}

interface RestoreBackupSheetProps {
  pendingRestore: PickedBackupFile | null;
  isBusy: boolean;
  onClose: () => void;
  onMerge: () => void;
  onReplace: () => void;
}

function formatBackupTimestamp(rawIso: string): string {
  const parsed = Date.parse(rawIso);
  if (Number.isNaN(parsed)) {
    return rawIso;
  }
  return formatTransactionDate(parsed);
}

function RestoreBackupSheet({
  pendingRestore,
  isBusy,
  onClose,
  onMerge,
  onReplace,
}: RestoreBackupSheetProps) {
  const { colors, isDark, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const lastRestoreRef = useRef<PickedBackupFile | null>(pendingRestore);
  if (pendingRestore) {
    lastRestoreRef.current = pendingRestore;
  }
  const active = pendingRestore ?? lastRestoreRef.current;

  const txCount = active?.backup.data.transactions.length ?? 0;
  const catCount = active?.backup.data.categories.length ?? 0;

  return (
    <BottomSheetModal
      visible={pendingRestore !== null}
      onClose={isBusy ? () => undefined : onClose}
      onDismissed={() => {
        if (!pendingRestore) {
          lastRestoreRef.current = null;
        }
      }}
      backdropAccessibilityLabel="Close restore backup sheet"
      sheetStyle={[
        styles.sheet,
        {
          backgroundColor: colors.card,
          borderTopLeftRadius: radii.sheet,
          borderTopRightRadius: radii.sheet,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: colors.separator,
          paddingBottom: Math.max(insets.bottom, 22),
        },
      ]}
    >
      <View style={styles.sheetHeader}>
        <Text style={[styles.sheetTitle, { color: colors.text }]}>
          Restore Backup
        </Text>
        <Pressable
          onPress={onClose}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={({ pressed }) => [
            styles.closeBtn,
            {
              backgroundColor: colors.surface,
              borderRadius: radii.pill,
              opacity: isBusy ? 0.45 : pressed ? 0.65 : 1,
            },
          ]}
        >
          <CloseIcon size={13} color={colors.textSecondary} />
        </Pressable>
      </View>

      {active ? (
        <View
          style={[
            styles.restoreSummaryCard,
            { backgroundColor: colors.surface },
          ]}
        >
          <Text
            style={[styles.restoreFileName, { color: colors.text }]}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {active.fileName}
          </Text>
          <Text style={[styles.restoreMeta, { color: colors.textSecondary }]}>
            {formatBackupTimestamp(active.backup.exportedAt)}
          </Text>
          <Text style={[styles.restoreMeta, { color: colors.textSecondary }]}>
            {txCount} {txCount === 1 ? "transaction" : "transactions"} ·{" "}
            {catCount} {catCount === 1 ? "category" : "categories"}
          </Text>
        </View>
      ) : null}

      <View style={styles.sheetActions}>
        <Pressable
          onPress={onMerge}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel="Merge with Existing Data"
          accessibilityState={{ disabled: isBusy }}
          style={({ pressed }) => [
            styles.sheetPrimaryBtn,
            {
              backgroundColor: colors.inkIsland,
              borderColor: colors.inkIslandBorder,
              borderWidth: isDark ? 1 : 0,
              borderRadius: radii.pill,
              opacity: isBusy ? 0.45 : pressed ? 0.82 : 1,
            },
          ]}
        >
          <Text
            style={[styles.sheetPrimaryText, { color: colors.inkIslandText }]}
          >
            Merge with Existing Data
          </Text>
        </Pressable>
        <Pressable
          onPress={onReplace}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel="Replace All Data"
          accessibilityState={{ disabled: isBusy }}
          style={({ pressed }) => [
            styles.sheetDangerBtn,
            {
              backgroundColor: colors.dangerSoft,
              borderRadius: radii.pill,
              opacity: isBusy ? 0.45 : pressed ? 0.78 : 1,
            },
          ]}
        >
          <Text style={[styles.sheetDangerText, { color: colors.danger }]}>
            Replace All Data
          </Text>
        </Pressable>
        <Pressable
          onPress={onClose}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          accessibilityState={{ disabled: isBusy }}
          style={({ pressed }) => [
            styles.sheetGhostBtn,
            { opacity: isBusy ? 0.45 : pressed ? 0.65 : 1 },
          ]}
        >
          <Text
            style={[styles.sheetGhostText, { color: colors.textSecondary }]}
          >
            Cancel
          </Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}

export default function SettingsScreen() {
  const { colors, isDark, radii } = useTheme();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  const handleBack = useCallback(() => {
    Keyboard.dismiss();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, []);

  const userName = useTransactionStore((s) => s.userName);
  const updateUserName = useTransactionStore((s) => s.updateUserName);
  const hideBalanceOnStartup = useTransactionStore(
    (s) => s.hideBalanceOnStartup
  );
  const setHideBalanceOnStartup = useTransactionStore(
    (s) => s.setHideBalanceOnStartup
  );
  const themePreference = useTransactionStore((s) => s.themePreference);
  const setThemePreference = useTransactionStore((s) => s.setThemePreference);
  const lastBackupAt = useTransactionStore((s) => s.lastBackupAt);
  const exportBackup = useTransactionStore((s) => s.exportBackup);
  const restoreBackup = useTransactionStore((s) => s.restoreBackup);
  const showToast = useTransactionStore((s) => s.showToast);

  type BusyOperation = "export" | "pick" | "restore" | "confirm-replace" | null;
  const [busyOp, setBusyOp] = useState<BusyOperation>(null);
  const [pendingRestore, setPendingRestore] = useState<PickedBackupFile | null>(
    null
  );
  const [nameSheetVisible, setNameSheetVisible] = useState(false);

  const isBusyRef = useRef(false);
  const isBusy = busyOp !== null;

  const trimmedName = userName.trim();
  const avatarInitial =
    trimmedName.length > 0 ? trimmedName[0].toUpperCase() : "";
  const cardShadow = isDark ? undefined : styles.lightCardShadow;

  const handleExport = async () => {
    if (isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("export");
    try {
      await exportBackup();
    } finally {
      isBusyRef.current = false;
      setBusyOp(null);
    }
  };

  const handlePickRestoreFile = async () => {
    if (isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("pick");
    try {
      const picked = await pickBackupJsonFile();
      if (picked) {
        setPendingRestore(picked);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast("error", message);
    } finally {
      isBusyRef.current = false;
      setBusyOp(null);
    }
  };

  const handleRestoreMerge = () => {
    if (!pendingRestore || isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("restore");
    try {
      const res = restoreBackup(pendingRestore.backup, "merge");
      if (res) {
        setPendingRestore(null);
      }
    } finally {
      isBusyRef.current = false;
      setBusyOp(null);
    }
  };

  const handleRestoreReplace = () => {
    if (!pendingRestore || isBusyRef.current) {
      return;
    }
    isBusyRef.current = true;
    setBusyOp("confirm-replace");
    const backupToRestore = pendingRestore.backup;
    let resolved = false;
    const release = () => {
      if (resolved) {
        return;
      }
      resolved = true;
      isBusyRef.current = false;
      setBusyOp(null);
    };

    Alert.alert(
      "Replace all local data?",
      "This will permanently delete your current local transactions, categories, and learned rules before restoring the backup file.",
      [
        { text: "Cancel", style: "cancel", onPress: release },
        {
          text: "Replace All",
          style: "destructive",
          onPress: () => {
            if (resolved) {
              return;
            }
            resolved = true;
            setBusyOp("restore");
            try {
              const res = restoreBackup(backupToRestore, "replace");
              if (res) {
                setPendingRestore(null);
              }
            } finally {
              isBusyRef.current = false;
              setBusyOp(null);
            }
          },
        },
      ],
      { cancelable: true, onDismiss: release }
    );
  };

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={[styles.root, { backgroundColor: colors.canvas }]}
    >
      {/* Centered Header Bar */}
      <View style={[styles.topBar, { backgroundColor: colors.canvas }]}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.topBarBtn,
            {
              borderRadius: radii.pill,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <ArrowLeftIcon size={20} color={colors.text} strokeWidth={2} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Text
            style={[styles.topBarTitle, { color: colors.text }]}
            numberOfLines={1}
          >
            Settings
          </Text>
        </View>

        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {/* Profile Card */}
        <Pressable
          onPress={() => setNameSheetVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={
            trimmedName ? `${trimmedName}, edit display name` : "Add your name"
          }
          style={({ pressed }) => [
            styles.profileCard,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.avatar,
              { backgroundColor: colors.avatarBg, borderRadius: radii.pill },
            ]}
          >
            {avatarInitial ? (
              <Text style={[styles.avatarInitial, { color: colors.avatarFg }]}>
                {avatarInitial}
              </Text>
            ) : (
              <UserIcon size={20} color={colors.avatarFg} />
            )}
          </View>

          <View style={styles.rowText}>
            <Text
              style={[styles.profileName, { color: colors.text }]}
              numberOfLines={1}
            >
              {trimmedName || "Add your name"}
            </Text>
            <Text
              style={[styles.rowSub, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {trimmedName
                ? "Edit display name"
                : "Shown in your home greeting"}
            </Text>
          </View>

          <ChevronIcon
            size={13}
            color={colors.textTertiary}
            direction="right"
          />
        </Pressable>

        {/* Appearance Card */}
        <View
          style={[
            styles.card,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Appearance
          </Text>
          <View
            style={[
              styles.themeTrack,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.pill,
              },
            ]}
          >
            {THEME_OPTIONS.map((opt) => {
              const active = themePreference === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setThemePreference(opt.value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={opt.label}
                  style={({ pressed }) => [
                    styles.themePill,
                    {
                      borderRadius: radii.pill,
                      backgroundColor: active
                        ? colors.inkIsland
                        : "transparent",
                      borderWidth: active && isDark ? 1 : 0,
                      borderColor: colors.inkIslandBorder,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.themePillText,
                      {
                        color: active
                          ? colors.inkIslandText
                          : colors.textSecondary,
                        fontFamily: active
                          ? FONT_FAMILY.semiBold
                          : FONT_FAMILY.medium,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Privacy & Data Card */}
        <View
          style={[
            styles.sectionCard,
            cardShadow,
            {
              backgroundColor: colors.card,
              borderColor: colors.cardBorderSoft,
            },
          ]}
        >
          <Text
            style={[
              styles.cardTitle,
              styles.sectionCardTitle,
              { color: colors.text },
            ]}
          >
            Privacy &amp; data
          </Text>

          <SettingsRow
            icon={<EyeOffIcon size={17} color={colors.text} />}
            title="Hide balance on startup"
            subtitle="Mask amounts when opening"
            isFirst
            right={
              <Switch
                value={hideBalanceOnStartup}
                onValueChange={setHideBalanceOnStartup}
                accessibilityLabel="Hide balance on startup"
                trackColor={{
                  false: colors.separator,
                  true: colors.accentGreen,
                }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <SettingsRow
            icon={<UploadIcon size={17} color={colors.text} />}
            title={busyOp === "export" ? "Exporting backup..." : "Export backup"}
            subtitle={formatBackupRecency(lastBackupAt)}
            disabled={isBusy}
            onPress={handleExport}
            right={
              busyOp === "export" ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : undefined
            }
            showTopDivider
          />
          <SettingsRow
            icon={<DownloadIcon size={17} color={colors.text} />}
            title={busyOp === "pick" ? "Opening file..." : "Restore backup"}
            subtitle="Import from a saved backup file"
            disabled={isBusy}
            onPress={handlePickRestoreFile}
            right={
              busyOp === "pick" ? (
                <ActivityIndicator size="small" color={colors.textSecondary} />
              ) : undefined
            }
            showTopDivider
            isLast
          />
        </View>

        <Text style={[styles.footerText, { color: colors.textTertiary }]}>
          MoneyMe v{appVersion} · Offline
        </Text>
      </ScrollView>

      <EditNameSheet
        visible={nameSheetVisible}
        initialName={userName}
        onClose={() => setNameSheetVisible(false)}
        onSave={updateUserName}
      />

      <RestoreBackupSheet
        pendingRestore={pendingRestore}
        isBusy={isBusy}
        onClose={() => setPendingRestore(null)}
        onMerge={handleRestoreMerge}
        onReplace={handleRestoreReplace}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    minHeight: 54,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  topBarBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  topBarSpacer: {
    width: 44,
    height: 44,
    flexShrink: 0,
  },
  topBarCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  topBarTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.3,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 28,
  },
  lightCardShadow: {
    boxShadow: "0px 1px 2px rgba(10, 10, 11, 0.03)",
  },
  profileCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingVertical: 14,
    paddingHorizontal: 18,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarInitial: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 17,
    lineHeight: 21,
  },
  profileName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15.5,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    padding: 18,
    marginBottom: 12,
    gap: 12,
  },
  sectionCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderCurve: "continuous",
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 10,
    marginBottom: 12,
  },
  cardTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 15.5,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  sectionCardTitle: {
    marginBottom: 8,
  },
  themeTrack: {
    flexDirection: "row",
    alignItems: "center",
    padding: 4,
    gap: 4,
  },
  themePill: {
    flex: 1,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  themePillText: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    minHeight: 48,
  },
  firstRow: {
    paddingTop: 4,
  },
  lastRow: {
    paddingBottom: 6,
  },
  rowDisabled: {
    opacity: 0.6,
  },
  iconCircle: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14.5,
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  footerText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 8,
  },
  sheet: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sheetTitle: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
  },
  closeBtn: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetHelper: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: -6,
  },
  nameInput: {
    height: 48,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 15,
  },
  restoreSummaryCard: {
    borderRadius: 16,
    borderCurve: "continuous",
    padding: 14,
    gap: 3,
  },
  restoreFileName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14.5,
    lineHeight: 20,
  },
  restoreMeta: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  sheetActions: {
    gap: 8,
    marginTop: 2,
  },
  sheetPrimaryBtn: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetPrimaryText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  sheetDangerBtn: {
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetDangerText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 15,
    lineHeight: 20,
  },
  sheetGhostBtn: {
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetGhostText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 14,
    lineHeight: 18,
  },
});
