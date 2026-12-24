import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Reanimated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { useReduceMotion } from "@/hooks/useReduceMotion";
import { FONT_FAMILY } from "@/theme";
import { MASKED_AMOUNT_TEXT } from "@/utils/formatters";
import {
  computeDigitRollTransition,
  computeResponsiveFontScale,
  tokenizeFormattedNumber,
  type NumberFlowTrend,
} from "@/utils/numberFlowTokens";

const REEL_DIGITS = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
] as const;

const ROLL_DURATION_MS = 560;
const ROLL_EASING = Easing.bezier(0.16, 1, 0.3, 1);
const FADE_DURATION_MS = 240;
const MASK_DURATION_MS = 220;

export interface NumberFlowTextProps {
  value: number;
  formatted: string;
  masked?: boolean;
  maskedText?: string;
  color: string;
  fontSize?: number;
  lineHeight?: number;
  letterSpacing?: number;
  fontFamily?: string;
  minimumFontScale?: number;
  accessibilityLabel?: string;
}

interface DigitReelProps {
  digit: number;
  trend: NumberFlowTrend;
  animateOnMount: boolean;
  revealFromMasked: boolean;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  color: string;
}

const DigitReel = memo(function DigitReel({
  digit,
  trend,
  animateOnMount,
  revealFromMasked,
  fontSize,
  lineHeight,
  fontFamily,
  color,
}: DigitReelProps) {
  const prevDigitRef = useRef(digit);
  const initialMountRef = useRef(true);

  const shouldRollOnMount = animateOnMount || revealFromMasked;
  const startDigitOnMount = revealFromMasked
    ? (digit + 8) % 10
    : trend < 0
      ? (digit + 2) % 10
      : (digit + 8) % 10;

  const slot = useSharedValue(
    shouldRollOnMount
      ? computeDigitRollTransition(
          startDigitOnMount,
          digit,
          revealFromMasked ? 1 : trend
        ).fromSlot
      : digit
  );
  const opacity = useSharedValue(shouldRollOnMount ? 0 : 1);

  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      prevDigitRef.current = digit;
      if (shouldRollOnMount) {
        const roll = computeDigitRollTransition(
          startDigitOnMount,
          digit,
          revealFromMasked ? 1 : trend
        );
        slot.value = roll.fromSlot;
        opacity.value = withTiming(1, {
          duration: FADE_DURATION_MS,
          easing: ROLL_EASING,
        });
        slot.value = withTiming(
          roll.toSlot,
          { duration: ROLL_DURATION_MS, easing: ROLL_EASING },
          (finished) => {
            if (finished) {
              slot.value = roll.settleSlot;
            }
          }
        );
      }
      return;
    }

    const prevDigit = prevDigitRef.current;
    if (prevDigit === digit) {
      return;
    }
    prevDigitRef.current = digit;

    const roll = computeDigitRollTransition(prevDigit, digit, trend);
    cancelAnimation(slot);
    slot.value = roll.fromSlot;
    slot.value = withTiming(
      roll.toSlot,
      { duration: ROLL_DURATION_MS, easing: ROLL_EASING },
      (finished) => {
        if (finished) {
          slot.value = roll.settleSlot;
        }
      }
    );
  }, [
    digit,
    trend,
    shouldRollOnMount,
    startDigitOnMount,
    revealFromMasked,
    slot,
    opacity,
  ]);

  useEffect(() => {
    return () => {
      cancelAnimation(slot);
      cancelAnimation(opacity);
    };
  }, [slot, opacity]);

  const reelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -slot.value * lineHeight }],
  }));

  const fadeStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Reanimated.View style={[{ height: lineHeight, overflow: "hidden" }, fadeStyle]}>
      <Reanimated.View style={reelStyle}>
        {REEL_DIGITS.map((ch, idx) => (
          <Text
            key={idx}
            allowFontScaling={false}
            style={[
              styles.glyph,
              {
                fontSize,
                lineHeight,
                height: lineHeight,
                fontFamily,
                color,
              },
            ]}
          >
            {ch}
          </Text>
        ))}
      </Reanimated.View>
    </Reanimated.View>
  );
});

interface SymbolTokenProps {
  char: string;
  animateOnMount: boolean;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  color: string;
}

const SymbolToken = memo(function SymbolToken({
  char,
  animateOnMount,
  fontSize,
  lineHeight,
  fontFamily,
  color,
}: SymbolTokenProps) {
  const opacity = useSharedValue(animateOnMount ? 0 : 1);

  useEffect(() => {
    if (animateOnMount) {
      opacity.value = withTiming(1, {
        duration: MASK_DURATION_MS,
        easing: ROLL_EASING,
      });
    }
    return () => {
      cancelAnimation(opacity);
    };
  }, [animateOnMount, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Reanimated.View style={[{ height: lineHeight, justifyContent: "center" }, animatedStyle]}>
      <Text
        allowFontScaling={false}
        style={[
          styles.glyph,
          {
            fontSize,
            lineHeight,
            height: lineHeight,
            fontFamily,
            color,
          },
        ]}
      >
        {char}
      </Text>
    </Reanimated.View>
  );
});

function MaskedTextDisplay({
  text,
  fontSize,
  lineHeight,
  letterSpacing,
  fontFamily,
  color,
}: {
  text: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  fontFamily: string;
  color: string;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(6);

  useEffect(() => {
    opacity.value = withTiming(1, {
      duration: MASK_DURATION_MS,
      easing: ROLL_EASING,
    });
    translateY.value = withTiming(0, {
      duration: MASK_DURATION_MS,
      easing: ROLL_EASING,
    });
    return () => {
      cancelAnimation(opacity);
      cancelAnimation(translateY);
    };
  }, [opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Reanimated.View style={[{ height: lineHeight, justifyContent: "center" }, animatedStyle]}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={[
          styles.glyph,
          {
            fontSize,
            lineHeight,
            letterSpacing,
            fontFamily,
            color,
          },
        ]}
      >
        {text}
      </Text>
    </Reanimated.View>
  );
}

/**
 * NumberFlow-style rolling-digit currency display powered by Reanimated GPU
 * transforms with zero extra native dependencies.
 */
export const NumberFlowText = memo(function NumberFlowText({
  value,
  formatted,
  masked = false,
  maskedText = MASKED_AMOUNT_TEXT,
  color,
  fontSize = 38,
  lineHeight = 44,
  letterSpacing = -1.5,
  fontFamily = FONT_FAMILY.bold,
  minimumFontScale = 0.6,
  accessibilityLabel,
}: NumberFlowTextProps) {
  const reduceMotion = useReduceMotion();
  const [containerWidth, setContainerWidth] = useState(0);

  const prevValueRef = useRef(value);
  const hasRenderedRef = useRef(false);
  const wasMaskedRef = useRef(masked);

  const trend: NumberFlowTrend =
    value > prevValueRef.current
      ? 1
      : value < prevValueRef.current
        ? -1
        : 0;
  const animateNewTokens = hasRenderedRef.current && !masked;
  const revealFromMasked = hasRenderedRef.current && wasMaskedRef.current && !masked;

  useEffect(() => {
    hasRenderedRef.current = true;
    prevValueRef.current = value;
    wasMaskedRef.current = masked;
  }, [value, masked]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (nextWidth > 0) {
      setContainerWidth((prev) =>
        Math.abs(prev - nextWidth) < 1 ? prev : nextWidth
      );
    }
  }, []);

  const tokens = useMemo(
    () => (masked ? [] : tokenizeFormattedNumber(formatted)),
    [masked, formatted]
  );

  const scale = useMemo(
    () =>
      computeResponsiveFontScale(
        formatted.length,
        containerWidth,
        fontSize,
        minimumFontScale
      ),
    [formatted.length, containerWidth, fontSize, minimumFontScale]
  );

  const scaledFontSize = Math.round(fontSize * scale * 10) / 10;
  const scaledLineHeight = Math.round(lineHeight * scale);
  const isStandaloneA11y = Boolean(accessibilityLabel);

  if (reduceMotion) {
    return (
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={minimumFontScale}
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.glyph,
          {
            fontSize,
            lineHeight,
            letterSpacing,
            fontFamily,
            color,
          },
        ]}
      >
        {masked ? maskedText : formatted}
      </Text>
    );
  }

  return (
    <View
      onLayout={handleLayout}
      accessible={isStandaloneA11y}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!isStandaloneA11y}
      importantForAccessibility={
        isStandaloneA11y ? "auto" : "no-hide-descendants"
      }
      style={[styles.row, { minHeight: lineHeight }]}
    >
      {masked ? (
        <MaskedTextDisplay
          text={maskedText}
          fontSize={fontSize}
          lineHeight={lineHeight}
          letterSpacing={letterSpacing}
          fontFamily={fontFamily}
          color={color}
        />
      ) : (
        tokens.map((token) =>
          token.kind === "digit" ? (
            <DigitReel
              key={token.key}
              digit={token.digit}
              trend={trend}
              animateOnMount={animateNewTokens}
              revealFromMasked={revealFromMasked}
              fontSize={scaledFontSize}
              lineHeight={scaledLineHeight}
              fontFamily={fontFamily}
              color={color}
            />
          ) : (
            <SymbolToken
              key={token.key}
              char={token.char}
              animateOnMount={animateNewTokens}
              fontSize={scaledFontSize}
              lineHeight={scaledLineHeight}
              fontFamily={fontFamily}
              color={color}
            />
          )
        )
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
  },
  glyph: {
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
});
