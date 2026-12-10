import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PillButton } from "@/components/ui";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface NoteInputModalProps {
  visible: boolean;
  initialValue: string;
  onSave: (note: string) => void;
  onClose: () => void;
}

export function NoteInputModal({
  visible,
  initialValue,
  onSave,
  onClose,
}: NoteInputModalProps) {
  const { colors, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initialValue);

  useEffect(() => {
    if (visible) {
      setDraft(initialValue);
    }
  }, [visible, initialValue]);

  const handleSave = () => {
    onSave(draft.trim());
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.backdrop }]}
        onPress={onClose}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.kav}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.bar,
              {
                backgroundColor: colors.card,
                borderTopColor: colors.separator,
                paddingBottom: Math.max(insets.bottom, 14),
              },
            ]}
          >
            <View style={styles.topRow}>
              <Text style={[styles.eyebrow, { color: colors.textTertiary }]}>
                Note
              </Text>
              <PillButton
                label="Clear"
                variant="secondary"
                size="sm"
                onPress={() => setDraft("")}
              />
            </View>

            <View style={styles.inputRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                autoFocus
                placeholder="Add a note (e.g. Milk & bread)..."
                placeholderTextColor={colors.textTertiary}
                returnKeyType="done"
                onSubmitEditing={handleSave}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.borderStrong,
                    borderRadius: radii.md,
                    color: colors.text,
                  },
                ]}
              />
              <PillButton
                label="Save"
                variant="primary"
                size="md"
                onPress={handleSave}
                style={styles.saveBtn}
              />
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  kav: {
    width: "100%",
  },
  bar: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.65,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  input: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_FAMILY.regular,
    fontSize: 14,
  },
  saveBtn: {
    height: 42,
    borderRadius: 9999,
    paddingHorizontal: 18,
  },
});
