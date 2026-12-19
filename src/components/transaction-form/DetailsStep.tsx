import { memo, useCallback, type ComponentRef, type RefObject } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  AccountLogo,
  CategoryBadge,
  CategoryIcon,
  ChevronIcon,
  CloseIcon,
  PillButton,
  PlusIcon,
} from "@/components/ui";
import type { CategoryRecord } from "@/data/db/types";
import type { CashflowDirection } from "@/features/parser/types";
import type { PendingShareFallback } from "@/store/useTransactionStore";
import { getContrastingIconColor } from "@/features/categorization/categoryIcons";
import { FONT_FAMILY, useTheme } from "@/theme";
import { formatTransactionDate } from "@/utils/formatters";
import {
  FallbackPreviewCard,
  formatBigAmount,
  sharedStyles,
  type OpenDrawer,
  type ProductDraft,
} from "./shared";

const ProductRowItem = memo(function ProductRowItem({
  item,
  onUpdate,
  onRemove,
  onFocusField,
  registerNameRef,
  registerAmountRef,
  onFocusAmount,
}: {
  item: ProductDraft;
  onUpdate: (id: number, field: "name" | "amount", value: string) => void;
  onRemove: (id: number) => void;
  onFocusField?: () => void;
  registerNameRef: (
    id: number,
    node: ComponentRef<typeof TextInput> | null
  ) => void;
  registerAmountRef: (
    id: number,
    node: ComponentRef<typeof TextInput> | null
  ) => void;
  onFocusAmount: (id: number) => void;
}) {
  const { colors, radii } = useTheme();
  const handleNameRef = useCallback(
    (node: ComponentRef<typeof TextInput> | null) =>
      registerNameRef(item.id, node),
    [item.id, registerNameRef]
  );
  const handleAmountRef = useCallback(
    (node: ComponentRef<typeof TextInput> | null) =>
      registerAmountRef(item.id, node),
    [item.id, registerAmountRef]
  );

  return (
    <View style={styles.productRow}>
      <TextInput
        ref={handleNameRef}
        value={item.name}
        onChangeText={(text) => onUpdate(item.id, "name", text)}
        placeholder="Product"
        placeholderTextColor={colors.textTertiary}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => onFocusAmount(item.id)}
        onFocus={onFocusField}
        style={[
          styles.productInput,
          styles.productNameInput,
          {
            backgroundColor: colors.surface,
            borderColor: colors.separator,
            borderRadius: radii.sm,
            color: colors.text,
          },
        ]}
      />
      <TextInput
        ref={handleAmountRef}
        value={item.amount}
        onChangeText={(text) => onUpdate(item.id, "amount", text)}
        placeholder="Amount"
        placeholderTextColor={colors.textTertiary}
        keyboardType="decimal-pad"
        returnKeyType="done"
        onFocus={onFocusField}
        style={[
          styles.productInput,
          styles.productAmountInput,
          {
            backgroundColor: colors.surface,
            borderColor: colors.separator,
            borderRadius: radii.sm,
            color: colors.text,
          },
        ]}
      />
      <Pressable
        onPress={() => onRemove(item.id)}
        accessibilityLabel="Remove product"
        style={({ pressed }) => [
          styles.removeProductBtn,
          {
            backgroundColor: pressed ? colors.borderStrong : colors.surface,
            borderColor: colors.separator,
            borderRadius: radii.pill,
          },
        ]}
      >
        <CloseIcon size={11} color={colors.textTertiary} />
      </Pressable>
    </View>
  );
});

interface DetailsStepProps {
  scrollViewRef: RefObject<ComponentRef<typeof ScrollView> | null>;
  noteInputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  fallback: PendingShareFallback | null;
  fallbackQueueCount?: number;
  isEditMode: boolean;
  direction: CashflowDirection;
  amountMinor: number;
  currency: string;
  account: string;
  availableAccounts: readonly string[];
  counterparty: string;
  monogram: string;
  openDrawer: OpenDrawer;
  categories: readonly CategoryRecord[];
  selectedCategory: CategoryRecord | null;
  validCategoryId: number | null;
  categoryAutoApplied: boolean;
  rememberForRecipient: boolean;
  occurredAt: number;
  description: string;
  products: readonly ProductDraft[];
  validationError: string | null;
  onOpenNumpad: () => void;
  onToggleDrawer: (drawer: "account" | "category") => void;
  onSelectAccount: (account: string) => void;
  onOpenRecipientModal: () => void;
  onSelectCategory: (categoryId: number | null) => void;
  onChangeRememberForRecipient: (value: boolean) => void;
  onOpenDateTimeModal: () => void;
  onChangeDescription: (text: string) => void;
  onScrollToBottom: () => void;
  onAddProduct: () => void;
  onUpdateProduct: (id: number, field: "name" | "amount", value: string) => void;
  onRemoveProduct: (id: number) => void;
  registerProductNameRef: (
    id: number,
    node: ComponentRef<typeof TextInput> | null
  ) => void;
  registerProductAmountRef: (
    id: number,
    node: ComponentRef<typeof TextInput> | null
  ) => void;
  onFocusProductAmount: (id: number) => void;
  onSave: () => void;
  onDelete: () => void;
}

export const DetailsStep = memo(function DetailsStep({
  scrollViewRef,
  noteInputRef,
  fallback,
  fallbackQueueCount,
  isEditMode,
  direction,
  amountMinor,
  currency,
  account,
  availableAccounts,
  counterparty,
  monogram,
  openDrawer,
  categories,
  selectedCategory,
  validCategoryId,
  categoryAutoApplied,
  rememberForRecipient,
  occurredAt,
  description,
  products,
  validationError,
  onOpenNumpad,
  onToggleDrawer,
  onSelectAccount,
  onOpenRecipientModal,
  onSelectCategory,
  onChangeRememberForRecipient,
  onOpenDateTimeModal,
  onChangeDescription,
  onScrollToBottom,
  onAddProduct,
  onUpdateProduct,
  onRemoveProduct,
  registerProductNameRef,
  registerProductAmountRef,
  onFocusProductAmount,
  onSave,
  onDelete,
}: DetailsStepProps) {
  const { colors, isDark, radii, spacing } = useTheme();
  const isCredit = direction === "credit";

  const renderAccountRow = (label: string) => (
    <View>
      <View style={styles.transferRow}>
        <Text style={[styles.transferLabel, { color: colors.textSecondary }]}>
          {label}
        </Text>
        <Pressable
          onPress={() => onToggleDrawer("account")}
          style={({ pressed }) => [
            styles.partyTrigger,
            {
              borderRadius: radii.sm,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <AccountLogo name={account} size={26} shape="circle" />
          <Text style={[styles.partyName, { color: colors.text }]}>
            {account}
          </Text>
          <ChevronIcon
            size={12}
            color={colors.textTertiary}
            direction="down"
          />
        </Pressable>
      </View>

      {openDrawer === "account" ? (
        <View
          style={[
            styles.inlineDrawer,
            {
              backgroundColor: colors.surface,
              borderRadius: radii.md,
            },
          ]}
        >
          <View style={styles.chipWrap}>
            {availableAccounts.map((src) => {
              const active = src === account;
              return (
                <PillButton
                  key={src}
                  label={src}
                  variant={active ? "primary" : "card"}
                  size="sm"
                  leading={
                    <AccountLogo
                      name={src}
                      size={18}
                      shape="circle"
                      selected={active}
                    />
                  }
                  style={
                    active
                      ? undefined
                      : {
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.separator,
                        }
                  }
                  onPress={() => onSelectAccount(src)}
                />
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );

  const renderCounterpartyRow = (label: string, placeholder: string) => (
    <View style={styles.transferRow}>
      <Text style={[styles.transferLabel, { color: colors.textSecondary }]}>
        {label}
      </Text>
      {isEditMode ? (
        <View style={styles.partyReadonlyWrap}>
          <View
            style={[
              styles.partyAvatar,
              {
                borderRadius: radii.pill,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.separator,
              },
            ]}
          >
            <Text style={[styles.partyAvatarText, { color: colors.text }]}>
              {monogram}
            </Text>
          </View>
          <Text
            style={[styles.readonlyParty, { color: colors.text }]}
            numberOfLines={1}
          >
            {counterparty}
          </Text>
        </View>
      ) : (
        <Pressable
          onPress={onOpenRecipientModal}
          accessibilityLabel={`Select ${label}`}
          style={({ pressed }) => [
            styles.partyTrigger,
            {
              borderRadius: radii.sm,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <View
            style={[
              styles.partyAvatar,
              {
                borderRadius: radii.pill,
                backgroundColor: colors.surface,
                borderWidth: 1,
                borderColor: colors.separator,
              },
            ]}
          >
            <Text style={[styles.partyAvatarText, { color: colors.text }]}>
              {monogram}
            </Text>
          </View>
          <Text
            style={[
              styles.partyName,
              !counterparty.trim() && styles.partyPlaceholder,
              {
                color: counterparty.trim() ? colors.text : colors.textTertiary,
              },
            ]}
            numberOfLines={1}
          >
            {counterparty.trim() || placeholder}
          </Text>
          <ChevronIcon
            size={12}
            color={colors.textTertiary}
            direction="right"
          />
        </Pressable>
      )}
    </View>
  );

  return (
    <ScrollView
      ref={scrollViewRef}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingHorizontal: spacing.screenX,
          paddingBottom: 24,
        },
      ]}
    >
      <FallbackPreviewCard
        fallback={fallback}
        compact={false}
        remainingCount={fallbackQueueCount}
      />

      {/* Tappable Amount */}
      <View style={styles.amountSection}>
        <Pressable
          onPress={onOpenNumpad}
          accessibilityLabel="Enter amount manually"
          style={({ pressed }) => [
            styles.amountTrigger,
            {
              borderRadius: radii.md,
              backgroundColor: pressed ? colors.surface : "transparent",
            },
          ]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
            style={[
              styles.amountText,
              { color: isCredit ? colors.success : colors.text },
            ]}
          >
            {formatBigAmount(amountMinor, direction, currency)}
          </Text>
        </Pressable>
        <Text style={[styles.amountHint, { color: colors.textTertiary }]}>
          Tap amount to edit
        </Text>
      </View>

      {/* Taller Dashed From / To Card */}
      <View
        style={[
          styles.transferCard,
          {
            borderColor: colors.borderStrong,
            borderRadius: radii.md,
            backgroundColor: colors.card,
          },
        ]}
      >
        {isCredit ? (
          <>
            {renderCounterpartyRow("From", "Select sender")}
            <View
              style={[
                styles.transferDivider,
                { backgroundColor: colors.separator },
              ]}
            />
            {renderAccountRow("To")}
          </>
        ) : (
          <>
            {renderAccountRow("From")}
            <View
              style={[
                styles.transferDivider,
                { backgroundColor: colors.separator },
              ]}
            />
            {renderCounterpartyRow("To", "Select recipient")}
          </>
        )}
      </View>

      {/* Detail Rows: Category, Date & Time, Note, Products */}
      <View
        style={[
          styles.detailList,
          {
            backgroundColor: colors.card,
            borderColor: colors.separator,
            borderRadius: radii.md,
          },
        ]}
      >
        <View style={styles.detailRow}>
          <Text style={[styles.detailKey, { color: colors.textSecondary }]}>
            Category
          </Text>
          <Pressable
            onPress={() => onToggleDrawer("category")}
            style={({ pressed }) => [
              styles.detailValBtn,
              {
                borderRadius: radii.sm,
                backgroundColor: pressed ? colors.surface : "transparent",
              },
            ]}
          >
            <CategoryBadge
              icon={selectedCategory?.icon}
              color={selectedCategory?.color}
              size={26}
              uncategorized={validCategoryId === null}
            />
            <Text
              style={[styles.detailValText, { color: colors.text }]}
              numberOfLines={1}
            >
              {selectedCategory?.name ?? "Uncategorized"}
            </Text>
            {categoryAutoApplied && selectedCategory ? (
              <View
                style={[
                  styles.autoBadge,
                  {
                    backgroundColor: colors.successSoft,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text style={[styles.autoBadgeText, { color: colors.success }]}>
                  Auto
                </Text>
              </View>
            ) : null}
            <ChevronIcon
              size={12}
              color={colors.textTertiary}
              direction="right"
            />
          </Pressable>
        </View>

        {openDrawer === "category" ? (
          <View
            style={[
              styles.inlineDrawer,
              {
                backgroundColor: colors.surface,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.chipWrap}>
              <PillButton
                label="Uncategorized"
                variant={validCategoryId === null ? "primary" : "card"}
                size="sm"
                style={
                  validCategoryId === null
                    ? undefined
                    : {
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.separator,
                      }
                }
                leading={
                  <CategoryIcon
                    name={null}
                    size={16}
                    color={
                      validCategoryId === null ? colors.bg : colors.warning
                    }
                    uncategorized
                  />
                }
                onPress={() => onSelectCategory(null)}
              />
              {categories.map((cat) => {
                const active = validCategoryId === cat.id;
                return (
                  <PillButton
                    key={cat.id}
                    label={cat.name}
                    variant={active ? "primary" : "card"}
                    size="sm"
                    style={
                      active
                        ? undefined
                        : {
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.separator,
                          }
                    }
                    leading={
                      <CategoryIcon
                        name={cat.icon}
                        size={16}
                        color={
                          active
                            ? colors.bg
                            : getContrastingIconColor(
                                cat.color,
                                isDark,
                                colors.text
                              )
                        }
                      />
                    }
                    onPress={() => onSelectCategory(cat.id)}
                  />
                );
              })}
            </View>
          </View>
        ) : null}

        {selectedCategory !== null && counterparty.trim().length > 0 ? (
          <View
            style={[
              styles.rememberMini,
              { borderTopColor: colors.separator },
            ]}
          >
            <Text
              style={[
                styles.rememberMiniText,
                { color: colors.textSecondary },
              ]}
              numberOfLines={1}
            >
              Remember for {counterparty.trim()}
            </Text>
            <Switch
              value={rememberForRecipient}
              onValueChange={onChangeRememberForRecipient}
              trackColor={{
                false: colors.separator,
                true: colors.accent,
              }}
              thumbColor="#FFFFFF"
            />
          </View>
        ) : null}

        <View
          style={[
            styles.detailRow,
            {
              borderTopWidth: 1,
              borderTopColor: colors.separator,
            },
          ]}
        >
          <Text style={[styles.detailKey, { color: colors.textSecondary }]}>
            Date &amp; Time
          </Text>
          <Pressable
            onPress={onOpenDateTimeModal}
            style={({ pressed }) => [
              styles.detailValBtn,
              {
                borderRadius: radii.sm,
                backgroundColor: pressed ? colors.surface : "transparent",
              },
            ]}
          >
            <Text
              style={[
                styles.detailValText,
                styles.tabular,
                { color: colors.text },
              ]}
            >
              {formatTransactionDate(occurredAt)}
            </Text>
            <ChevronIcon
              size={12}
              color={colors.textTertiary}
              direction="right"
            />
          </Pressable>
        </View>

        <Pressable
          onPress={() => noteInputRef.current?.focus()}
          style={[
            styles.detailRow,
            {
              borderTopWidth: 1,
              borderTopColor: colors.separator,
            },
          ]}
        >
          <Text style={[styles.detailKey, { color: colors.textSecondary }]}>
            Note
          </Text>
          <TextInput
            ref={noteInputRef}
            value={description}
            onChangeText={onChangeDescription}
            placeholder="Add a note..."
            placeholderTextColor={colors.textTertiary}
            returnKeyType="done"
            onFocus={products.length === 0 ? onScrollToBottom : undefined}
            style={[
              styles.noteInput,
              !description.trim() && styles.notePlaceholder,
              { color: colors.text },
            ]}
          />
        </Pressable>

        <View
          style={[
            styles.detailRow,
            {
              borderTopWidth: 1,
              borderTopColor: colors.separator,
            },
          ]}
        >
          <Text style={[styles.detailKey, { color: colors.textSecondary }]}>
            Products
          </Text>
          <Pressable
            onPress={onAddProduct}
            accessibilityLabel="Add product"
            style={({ pressed }) => [
              styles.addProductBtn,
              {
                backgroundColor: pressed
                  ? colors.borderStrong
                  : colors.surface,
                borderColor: colors.separator,
                borderRadius: radii.pill,
              },
            ]}
          >
            <PlusIcon size={14} color={colors.text} strokeWidth={2} />
          </Pressable>
        </View>

        {products.length > 0 ? (
          <View style={styles.productsList}>
            {products.map((item, idx) => (
              <ProductRowItem
                key={item.id}
                item={item}
                onUpdate={onUpdateProduct}
                onRemove={onRemoveProduct}
                onFocusField={
                  idx === products.length - 1 ? onScrollToBottom : undefined
                }
                registerNameRef={registerProductNameRef}
                registerAmountRef={registerProductAmountRef}
                onFocusAmount={onFocusProductAmount}
              />
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.bottomActions}>
        {validationError ? (
          <Text style={[sharedStyles.errorText, { color: colors.danger }]}>
            {validationError}
          </Text>
        ) : null}

        <PillButton
          label={isEditMode ? "Save Changes" : "Confirm"}
          variant="primary"
          size="lg"
          fullWidth
          onPress={onSave}
        />

        {isEditMode ? (
          <PillButton
            label="Delete Transaction"
            variant="dangerText"
            size="md"
            fullWidth
            onPress={onDelete}
            style={styles.deleteBtn}
          />
        ) : null}
      </View>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingTop: 6,
  },
  amountSection: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 18,
  },
  amountTrigger: {
    paddingVertical: 4,
    paddingHorizontal: 16,
    marginTop: 4,
    maxWidth: "100%",
  },
  amountText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 42,
    letterSpacing: -1.4,
    lineHeight: 48,
    fontVariant: ["tabular-nums"],
  },
  amountHint: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 11,
    marginTop: 2,
  },
  transferCard: {
    borderWidth: 1,
    borderStyle: "dashed",
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  transferRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 54,
  },
  transferDivider: {
    height: 1,
  },
  transferLabel: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    flexShrink: 0,
  },
  partyTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginRight: -8,
    maxWidth: "74%",
  },
  partyReadonlyWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    minWidth: 0,
  },
  partyAvatar: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  partyAvatarText: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 11,
  },
  partyName: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    flexShrink: 1,
  },
  partyPlaceholder: {
    fontFamily: FONT_FAMILY.medium,
  },
  readonlyParty: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    textAlign: "right",
    flexShrink: 1,
  },
  detailList: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 14,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
    paddingVertical: 4,
  },
  detailKey: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    flexShrink: 0,
  },
  detailValBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginRight: -8,
    maxWidth: "68%",
  },
  detailValText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    flexShrink: 1,
  },
  noteInput: {
    flex: 1,
    height: 40,
    textAlign: "right",
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 14,
    paddingVertical: 0,
    textAlignVertical: "center",
  },
  notePlaceholder: {
    fontFamily: FONT_FAMILY.medium,
  },
  addProductBtn: {
    width: 30,
    height: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  productsList: {
    gap: 8,
    paddingBottom: 6,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  productInput: {
    height: 40,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 0,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 13.5,
    textAlignVertical: "center",
  },
  productNameInput: {
    flex: 1,
  },
  productAmountInput: {
    width: 100,
    fontVariant: ["tabular-nums"],
  },
  removeProductBtn: {
    width: 28,
    height: 28,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  autoBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  autoBadgeText: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 10,
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  inlineDrawer: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  rememberMini: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 44,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  rememberMiniText: {
    flex: 1,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 12,
  },
  bottomActions: {
    marginTop: "auto",
    paddingTop: 8,
  },
  deleteBtn: {
    marginTop: 6,
  },
});
