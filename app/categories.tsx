import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { CategoryRecord } from "@/data/db/types";
import { useTransactionStore } from "@/store/useTransactionStore";

const COLOR_SWATCHES = [
  "#EA580C",
  "#16A34A",
  "#2563EB",
  "#9333EA",
  "#CA8A04",
  "#DC2626",
  "#DB2777",
  "#0891B2",
  "#4F46E5",
  "#64748B",
] as const;

export default function CategoriesScreen() {
  const categories = useTransactionStore((s) => s.categories);
  const addCategory = useTransactionStore((s) => s.addCategory);
  const editCategory = useTransactionStore((s) => s.editCategory);
  const removeCategory = useTransactionStore((s) => s.removeCategory);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [nameInput, setNameInput] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>(COLOR_SWATCHES[0]);

  const resetForm = () => {
    setEditingId(null);
    setNameInput("");
    setSelectedColor(COLOR_SWATCHES[0]);
  };

  const handleSubmit = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      return;
    }

    const ok =
      editingId !== null
        ? editCategory(editingId, { name: trimmed, color: selectedColor })
        : addCategory({ name: trimmed, color: selectedColor });

    if (ok) {
      resetForm();
    }
  };

  const handleStartEdit = (category: CategoryRecord) => {
    setEditingId(category.id);
    setNameInput(category.name);
    setSelectedColor(category.color ?? COLOR_SWATCHES[9]);
  };

  const handleConfirmDelete = (category: CategoryRecord) => {
    Alert.alert(
      `Delete "${category.name}"?`,
      "Existing transactions and learned recipients using this category will become Uncategorized.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            if (removeCategory(category.id) && editingId === category.id) {
              resetForm();
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {/* Create / Edit Category Form */}
        <View style={styles.formCard}>
          <Text style={styles.cardTitle}>
            {editingId !== null ? "Edit Category" : "New Category"}
          </Text>

          <TextInput
            style={styles.input}
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="e.g. Subscriptions, Fuel, Rent"
            placeholderTextColor="#94A3B8"
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
          />

          <View style={styles.swatchRow}>
            {COLOR_SWATCHES.map((hex) => {
              const selected = hex === selectedColor;
              return (
                <Pressable
                  key={hex}
                  onPress={() => setSelectedColor(hex)}
                  style={[
                    styles.swatch,
                    { backgroundColor: hex },
                    selected && styles.swatchSelected,
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.formButtons}>
            <Pressable style={styles.primaryButton} onPress={handleSubmit}>
              <Text style={styles.primaryButtonText}>
                {editingId !== null ? "Save Changes" : "Add Category"}
              </Text>
            </Pressable>
            {editingId !== null ? (
              <Pressable style={styles.secondaryButton} onPress={resetForm}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* Category List */}
        <Text style={styles.sectionTitle}>
          All Categories ({categories.length})
        </Text>

        <View style={styles.listCard}>
          {categories.map((cat, idx) => (
            <View
              key={cat.id}
              style={[styles.row, idx > 0 && styles.rowBorder]}
            >
              <View style={styles.rowLeft}>
                <View
                  style={[
                    styles.colorDot,
                    { backgroundColor: cat.color ?? "#64748B" },
                  ]}
                />
                <Text style={styles.rowName}>{cat.name}</Text>
                {cat.isDefault ? (
                  <Text style={styles.defaultTag}>Default</Text>
                ) : null}
              </View>

              <View style={styles.rowActions}>
                <Pressable
                  style={styles.smallButton}
                  onPress={() => handleStartEdit(cat)}
                >
                  <Text style={styles.smallButtonText}>Edit</Text>
                </Pressable>
                <Pressable
                  style={styles.smallDeleteButton}
                  onPress={() => handleConfirmDelete(cat)}
                >
                  <Text style={styles.smallDeleteText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))}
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
    paddingBottom: 32,
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: "#0F172A",
  },
  swatchRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 999,
  },
  swatchSelected: {
    borderWidth: 3,
    borderColor: "#0F172A",
  },
  formButtons: {
    flexDirection: "row",
    gap: 10,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: "#0F172A",
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButton: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "600",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  listCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  rowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
  },
  rowName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  defaultTag: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748B",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rowActions: {
    flexDirection: "row",
    gap: 6,
  },
  smallButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: "#F1F5F9",
  },
  smallButtonText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0F172A",
  },
  smallDeleteButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: "#FEF2F2",
  },
  smallDeleteText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#DC2626",
  },
});
