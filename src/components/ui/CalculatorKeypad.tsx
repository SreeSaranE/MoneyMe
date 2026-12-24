import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { FONT_FAMILY, useTheme } from "@/theme";
import {
  CALCULATOR_KEY_ROWS,
  CALCULATOR_OPERATOR_LABELS,
  isCalculatorOperator,
  type CalculatorKey,
} from "@/utils/numpadUtils";
import { BackspaceIcon } from "./Icons";

export interface CalculatorKeypadProps {
  onKeyPress: (key: CalculatorKey) => void;
  onBackspaceLongPress: () => void;
  compact?: boolean;
}

function getKeyAccessibilityLabel(key: CalculatorKey): string {
  switch (key) {
    case "/":
      return "Divide";
    case "*":
      return "Multiply";
    case "-":
      return "Subtract";
    case "+":
      return "Add";
    case ".":
      return "Decimal point";
    case "⌫":
      return "Backspace";
    default:
      return key;
  }
}

export const CalculatorKeypad = memo(function CalculatorKeypad({
  onKeyPress,
  onBackspaceLongPress,
  compact = false,
}: CalculatorKeypadProps) {
  const { colors, isDark } = useTheme();
  const keyHeight = compact ? 46 : 54;
  const tonalBg = isDark ? colors.surface : colors.separator;

  return (
    <View style={styles.container}>
      {CALCULATOR_KEY_ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.row}>
          {row.map((key) => {
            const isOperator = isCalculatorOperator(key);
            const isBackspace = key === "⌫";
            const label = isOperator ? CALCULATOR_OPERATOR_LABELS[key] : key;

            return (
              <Pressable
                key={key}
                onPress={() => onKeyPress(key)}
                onLongPress={isBackspace ? onBackspaceLongPress : undefined}
                accessibilityRole="button"
                accessibilityLabel={getKeyAccessibilityLabel(key)}
                accessibilityHint={
                  isBackspace ? "Long press to clear" : undefined
                }
                style={({ pressed }) => [
                  styles.key,
                  {
                    height: keyHeight,
                    backgroundColor: isOperator
                      ? pressed
                        ? colors.borderStrong
                        : tonalBg
                      : pressed
                        ? tonalBg
                        : "transparent",
                  },
                ]}
              >
                {({ pressed }) =>
                  isBackspace ? (
                    <BackspaceIcon
                      size={compact ? 20 : 22}
                      color={pressed ? colors.text : colors.textSecondary}
                      strokeWidth={1.8}
                    />
                  ) : (
                    <Text
                      style={[
                        isOperator ? styles.operatorText : styles.digitText,
                        compact &&
                          (isOperator
                            ? styles.operatorTextCompact
                            : styles.digitTextCompact),
                        { color: colors.text },
                      ]}
                    >
                      {label}
                    </Text>
                  )
                }
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  key: {
    flex: 1,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  digitText: {
    fontFamily: FONT_FAMILY.medium,
    fontSize: 24,
    fontVariant: ["tabular-nums"],
  },
  digitTextCompact: {
    fontSize: 21,
  },
  operatorText: {
    fontFamily: FONT_FAMILY.regular,
    fontSize: 25,
    fontVariant: ["tabular-nums"],
  },
  operatorTextCompact: {
    fontSize: 22,
  },
});
