import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { getFloatingNavBottomPadding } from "@/components/BottomNav";
import { useTabsHeaderHeight } from "@/components/TabsTopBar";
import {
  AccountsIcon,
  BottomSheetModal,
  CategoryIcon,
  ChevronIcon,
  CloseIcon,
  DownloadIcon,
  EyeOffIcon,
  PillButton,
  SectionLabel,
  SegmentedControl,
  StatusPill,
  SurfaceCard,
  UploadIcon,
  UserIcon,
  type SegmentOption,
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

const THEME_OPTIONS: readonly SegmentOption<ThemePreference>[] = [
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
  const { colors, radii, typography } = useTheme();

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
          styles.iconTile,
          { backgroundColor: colors.surface, borderRadius: 10 },
        ]}
      >
        {icon}
      </View>

      <View style={styles.rowText}>
        <Text
          style={[typography.rowTitle, styles.rowTitle, { color: colors.text }]}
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
            borderRadius: radii.sm,
            opacity: pressed && !disabled ? 0.65 : 1,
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
  const { colors, radii, typography } = useTheme();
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
        <Text style={[typography.headline, { color: colors.text }]}>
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
        <PillButton
          label="Save"
          variant="primary"
          size="md"
          fullWidth
          onPress={handleSave}
        />
        <PillButton
          label="Cancel"
          variant="ghost"
          size="sm"
          fullWidth
          onPress={handleClose}
        />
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
  const { colors, radii, typography } = useTheme();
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
        <Text style={[typography.headline, { color: colors.text }]}>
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
              opacity: isBusy ? 0.45 : pressed ? 0.65 : 1,
            },
          ]}
        >
          <CloseIcon size={13} color={colors.textSecondary} />
        </Pressable>
      </View>

      {active ? (
        <SurfaceCard soft style={styles.restoreSummaryCard}>
          <Text
            style={[styles.restoreFileName, { color: colors.text }]}
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {active.fileName}
          </Text>
          <Text
            style={[styles.restoreMeta, { color: colors.textSecondary }]}
          >
            {formatBackupTimestamp(active.backup.exportedAt)}
          </Text>
          <Text
            style={[styles.restoreMeta, { color: colors.textSecondary }]}
          >
            {txCount} {txCount === 1 ? "transaction" : "transactions"} ·{" "}
            {catCount} {catCount === 1 ? "category" : "categories"}
          </Text>
        </SurfaceCard>
      ) : null}

      <View style={styles.sheetActions}>
        <PillButton
          label="Merge with Existing Data"
          variant="primary"
          size="md"
          fullWidth
          disabled={isBusy}
          onPress={onMerge}
        />
        <PillButton
          label="Replace All Data"
          variant="danger"
          size="md"
          fullWidth
          disabled={isBusy}
          onPress={onReplace}
        />
        <PillButton
          label="Cancel"
          variant="ghost"
          size="sm"
          fullWidth
          disabled={isBusy}
          onPress={onClose}
        />
      </View>
    </BottomSheetModal>
  );
}

export default function SettingsScreen() {
  const { colors, radii, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useTabsHeaderHeight();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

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
  const pendingRecipientCount = useTransactionStore(
    (s) => s.pendingRecipientCount
  );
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
  const avatarInitial = trimmedName.length > 0 ? trimmedName[0].toUpperCase() : "";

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
    <View
      style={[
        styles.safeArea,
        { backgroundColor: colors.bg, paddingTop: headerHeight },
      ]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: spacing.screenX,
            paddingBottom: Math.max(
              spacing.screenBottom,
              getFloatingNavBottomPadding(insets.bottom)
            ),
          },
        ]}
      >
        <SurfaceCard style={styles.profileCard}>
          <Pressable
            onPress={() => setNameSheetVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={
              trimmedName ? `${trimmedName}, edit display name` : "Add your name"
            }
            style={({ pressed }) => [
              styles.profileRow,
              {
                borderRadius: radii.sm,
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              {avatarInitial ? (
                <Text
                  style={[styles.avatarInitial, { color: colors.accent }]}
                >
                  {avatarInitial}
                </Text>
              ) : (
                <UserIcon size={20} color={colors.accent} />
              )}
            </View>

            <View style={styles.rowText}>
              <Text
                style={[typography.rowTitle, { color: colors.text }]}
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
        </SurfaceCard>

        <SectionLabel>Manage</SectionLabel>
        <SurfaceCard>
          <SettingsRow
            icon={<AccountsIcon size={18} color={colors.text} />}
            title="Accounts"
            onPress={() => router.push("/manage-accounts")}
            isFirst
          />
          <SettingsRow
            icon={
              <CategoryIcon
                name="tag"
                size={17}
                color={colors.text}
                strokeWidth={1.9}
              />
            }
            title="Categories & Rules"
            onPress={() => router.push("/categories")}
            right={
              pendingRecipientCount > 0 ? (
                <View style={styles.pendingRight}>
                  <StatusPill
                    label={`${pendingRecipientCount} pending`}
                    tone="warning"
                  />
                  <ChevronIcon
                    size={13}
                    color={colors.textTertiary}
                    direction="right"
                  />
                </View>
              ) : undefined
            }
            showTopDivider
            isLast
          />
        </SurfaceCard>

        <SectionLabel>Appearance</SectionLabel>
        <SegmentedControl
          options={THEME_OPTIONS}
          value={themePreference}
          onChange={setThemePreference}
        />

        <SectionLabel>Privacy &amp; Data</SectionLabel>
        <SurfaceCard>
          <SettingsRow
            icon={<EyeOffIcon size={18} color={colors.text} />}
            title="Hide Balance on Startup"
            subtitle="Mask amounts when opening"
            isFirst
            right={
              <Switch
                value={hideBalanceOnStartup}
                onValueChange={setHideBalanceOnStartup}
                accessibilityLabel="Hide balance on startup"
                trackColor={{
                  false: colors.separator,
                  true: colors.accent,
                }}
                thumbColor="#FFFFFF"
              />
            }
          />
          <SettingsRow
            icon={<UploadIcon size={18} color={colors.text} />}
            title={busyOp === "export" ? "Exporting Backup..." : "Export Backup"}
            subtitle={formatBackupRecency(lastBackupAt)}
            disabled={isBusy}
            onPress={handleExport}
            right={
              busyOp === "export" ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : undefined
            }
            showTopDivider
          />
          <SettingsRow
            icon={<DownloadIcon size={18} color={colors.text} />}
            title={busyOp === "pick" ? "Opening File..." : "Restore Backup"}
            subtitle="Import from a saved backup file"
            disabled={isBusy}
            onPress={handlePickRestoreFile}
            right={
              busyOp === "pick" ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : undefined
            }
            showTopDivider
            isLast
          />
        </SurfaceCard>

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
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  content: {
    paddingTop: 8,
  },
  profileCard: {
    paddingVertical: 14,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarInitial: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 18,
    lineHeight: 22,
  },
  rowInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    minHeight: 48,
  },
  firstRow: {
    paddingTop: 2,
  },
  lastRow: {
    paddingBottom: 2,
  },
  rowDisabled: {
    opacity: 0.6,
  },
  iconTile: {
    width: 34,
    height: 34,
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
  },
  rowSub: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 1,
  },
  rowRight: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  pendingRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  footerText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 16,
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
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    marginBottom: 0,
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
});
