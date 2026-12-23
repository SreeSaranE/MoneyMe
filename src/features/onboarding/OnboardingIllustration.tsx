import { memo, useMemo } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "@/theme";

interface OnboardingIllustrationProps {
  step: number; // 0 to 3
}

/**
 * Continuous edge-aligned Bezier line art matching FeedMe's onboarding wizard.
 */
export const OnboardingIllustration = memo(function OnboardingIllustration({
  step,
}: OnboardingIllustrationProps) {
  const { width: W, height: H } = useWindowDimensions();
  const { colors } = useTheme();

  const paths = useMemo(() => {
    // Matching edge junction heights between consecutive screens
    const YA = H * 0.146;
    const YB = H * 0.755;
    const YD = H * 0.295;
    const YE = H * 0.375;
    const YF = H * 0.21;
    const YG = H * 0.52;

    switch (step) {
      case 0:
        return [
          `M 0 ${H * 0.473} C ${W * 0.25} ${H * 0.44}, ${W * 0.45} ${H * 0.24}, ${W * 0.75} ${H * 0.14} C ${W * 0.88} ${H * 0.11}, ${W * 0.95} ${YA}, ${W} ${YA}`,
          `M 0 ${H * 0.65} C ${W * 0.22} ${H * 0.68}, ${W * 0.45} ${H * 0.63}, ${W * 0.65} ${H * 0.63} C ${W * 0.82} ${H * 0.63}, ${W * 0.92} ${H * 0.71}, ${W} ${YB}`,
        ];

      case 1:
        return [
          `M 0 ${YA} C ${W * 0.18} ${YA + H * 0.01}, ${W * 0.32} ${H * 0.05}, ${W * 0.44} 0`,
          `M ${W * 0.54} 0 C ${W * 0.6} ${H * 0.14}, ${W * 0.78} ${YD + H * 0.02}, ${W} ${YD}`,
          `M 0 ${YB} C ${W * 0.32} ${YB + H * 0.04}, ${W * 0.46} ${H * 0.56}, ${W * 0.7} ${H * 0.44} C ${W * 0.84} ${H * 0.38}, ${W * 0.92} ${YE}, ${W} ${YE}`,
        ];

      case 2:
        return [
          `M 0 ${YD} C ${W * 0.25} ${YD - H * 0.02}, ${W * 0.55} ${H * 0.18}, ${W * 0.8} ${YF + H * 0.01} C ${W * 0.9} ${YF}, ${W * 0.96} ${YF}, ${W} ${YF}`,
          `M 0 ${YE} C ${W * 0.28} ${YE + H * 0.03}, ${W * 0.58} ${H * 0.54}, ${W} ${YG}`,
        ];

      case 3:
      default:
        return [
          `M 0 ${YF} C ${W * 0.24} ${YF - H * 0.02}, ${W * 0.54} ${H * 0.14}, ${W * 0.82} 0`,
          `M 0 ${YG} C ${W * 0.28} ${YG + H * 0.02}, ${W * 0.62} ${H * 0.6}, ${W * 0.78} ${H * 0.74} C ${W * 0.88} ${H * 0.84}, ${W * 0.82} ${H * 0.96}, ${W * 0.64} ${H * 1.0}`,
        ];
    }
  }, [step, W, H]);

  const strokeColor = colors.borderStrong;

  return (
    <Svg
      width={W}
      height={H}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {paths.map((d, index) => (
        <Path
          key={index}
          d={d}
          fill="none"
          stroke={strokeColor}
          strokeWidth={2.4}
          strokeOpacity={0.9}
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
});
