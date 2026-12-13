import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import {
  resolveCategoryIconKey,
  type CategoryIconKey,
} from "@/features/categorization/categoryIcons";
import { useTheme } from "@/theme";

export interface CategoryIconProps {
  name: string | null | undefined;
  size?: number;
  color: string;
  strokeWidth?: number;
  uncategorized?: boolean;
}

export interface CategoryBadgeProps {
  icon: string | null | undefined;
  color?: string | null;
  size?: number;
  uncategorized?: boolean;
}

function hexToRgba(hex: string, alpha: number): string | null {
  const cleaned = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return null;
  }
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : cleaned;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function renderCategoryIconPaths(
  iconKey: CategoryIconKey,
  color: string,
  strokeWidth: number
) {
  const strokeProps = {
    stroke: color,
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none" as const,
  };

  switch (iconKey) {
    case "utensils":
      return (
        <>
          <Path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" {...strokeProps} />
          <Path d="M7 2v20" {...strokeProps} />
          <Path
            d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"
            {...strokeProps}
          />
        </>
      );
    case "shopping-basket":
      return (
        <>
          <Path d="m15 11-1 9" {...strokeProps} />
          <Path d="m19 11-4-7" {...strokeProps} />
          <Path d="M2 11h20" {...strokeProps} />
          <Path
            d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"
            {...strokeProps}
          />
          <Path d="M4.5 15.5h15" {...strokeProps} />
          <Path d="m5 11 4-7" {...strokeProps} />
          <Path d="m9 11 1 9" {...strokeProps} />
        </>
      );
    case "car":
      return (
        <>
          <Path
            d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"
            {...strokeProps}
          />
          <Circle cx="7" cy="17" r="2" {...strokeProps} />
          <Path d="M9 17h6" {...strokeProps} />
          <Circle cx="17" cy="17" r="2" {...strokeProps} />
        </>
      );
    case "shopping-bag":
      return (
        <>
          <Path
            d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"
            {...strokeProps}
          />
          <Path d="M3 6h18" {...strokeProps} />
          <Path d="M16 10a4 4 0 0 1-8 0" {...strokeProps} />
        </>
      );
    case "zap":
      return <Path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" {...strokeProps} />;
    case "heart-pulse":
      return (
        <>
          <Path
            d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
            {...strokeProps}
          />
          <Path
            d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"
            {...strokeProps}
          />
        </>
      );
    case "film":
      return (
        <>
          <Rect width="18" height="18" x="3" y="3" rx="2" {...strokeProps} />
          <Path d="M7 3v18" {...strokeProps} />
          <Path d="M3 7.5h4" {...strokeProps} />
          <Path d="M3 12h18" {...strokeProps} />
          <Path d="M3 16.5h4" {...strokeProps} />
          <Path d="M17 3v18" {...strokeProps} />
          <Path d="M17 7.5h4" {...strokeProps} />
          <Path d="M17 16.5h4" {...strokeProps} />
        </>
      );
    case "arrow-left-right":
      return (
        <>
          <Path d="M8 3 4 7l4 4" {...strokeProps} />
          <Path d="M4 7h16" {...strokeProps} />
          <Path d="m16 21 4-4-4-4" {...strokeProps} />
          <Path d="M20 17H4" {...strokeProps} />
        </>
      );
    case "tag":
      return (
        <>
          <Path
            d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42Z"
            {...strokeProps}
          />
          <Circle cx="7.5" cy="7.5" r="1.2" fill={color} stroke="none" />
        </>
      );
    case "coffee":
      return (
        <>
          <Path d="M10 2v2" {...strokeProps} />
          <Path d="M14 2v2" {...strokeProps} />
          <Path
            d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"
            {...strokeProps}
          />
          <Path d="M6 2v2" {...strokeProps} />
        </>
      );
    case "home":
      return (
        <>
          <Path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" {...strokeProps} />
          <Path
            d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"
            {...strokeProps}
          />
        </>
      );
    case "fuel":
      return (
        <>
          <Path d="M3 22h12" {...strokeProps} />
          <Path d="M4 9h10" {...strokeProps} />
          <Path
            d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"
            {...strokeProps}
          />
          <Path
            d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2 2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"
            {...strokeProps}
          />
        </>
      );
    case "smartphone":
      return (
        <>
          <Rect width="14" height="20" x="5" y="2" rx="2" {...strokeProps} />
          <Path d="M12 18h.01" {...strokeProps} />
        </>
      );
    case "wifi":
      return (
        <>
          <Path d="M12 20h.01" {...strokeProps} />
          <Path d="M2 8.82a15 15 0 0 1 20 0" {...strokeProps} />
          <Path d="M5 12.859a10 10 0 0 1 14 0" {...strokeProps} />
          <Path d="M8.5 16.429a5 5 0 0 1 7 0" {...strokeProps} />
        </>
      );
    case "graduation-cap":
      return (
        <>
          <Path
            d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0Z"
            {...strokeProps}
          />
          <Path d="M22 10v6" {...strokeProps} />
          <Path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" {...strokeProps} />
        </>
      );
    case "plane":
      return (
        <Path
          d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2Z"
          {...strokeProps}
        />
      );
    case "gift":
      return (
        <>
          <Rect x="3" y="8" width="18" height="4" rx="1" {...strokeProps} />
          <Path d="M12 8v13" {...strokeProps} />
          <Path
            d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"
            {...strokeProps}
          />
          <Path
            d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"
            {...strokeProps}
          />
        </>
      );
    case "dumbbell":
      return (
        <>
          <Path d="M6.5 12h11" {...strokeProps} />
          <Rect x="3" y="8" width="3.5" height="8" rx="1" {...strokeProps} />
          <Rect x="17.5" y="8" width="3.5" height="8" rx="1" {...strokeProps} />
          <Path d="M1.5 10v4" {...strokeProps} />
          <Path d="M22.5 10v4" {...strokeProps} />
        </>
      );
    case "piggy-bank":
      return (
        <>
          <Path
            d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5Z"
            {...strokeProps}
          />
          <Path d="M2 9v1c0 1.1.9 2 2 2h1" {...strokeProps} />
          <Path d="M16 11h.01" {...strokeProps} />
        </>
      );
    case "briefcase":
      return (
        <>
          <Path
            d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"
            {...strokeProps}
          />
          <Rect width="20" height="14" x="2" y="6" rx="2" {...strokeProps} />
        </>
      );
    case "paw-print":
      return (
        <>
          <Circle cx="11" cy="4.5" r="2" {...strokeProps} />
          <Circle cx="18" cy="8.5" r="2" {...strokeProps} />
          <Circle cx="20" cy="15.5" r="2" {...strokeProps} />
          <Path
            d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"
            {...strokeProps}
          />
        </>
      );
    case "music":
      return (
        <>
          <Path d="M9 18V5l12-2v13" {...strokeProps} />
          <Circle cx="6" cy="18" r="3" {...strokeProps} />
          <Circle cx="18" cy="16" r="3" {...strokeProps} />
        </>
      );
    case "book-open":
      return (
        <>
          <Path d="M12 7v14" {...strokeProps} />
          <Path
            d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3Z"
            {...strokeProps}
          />
        </>
      );
    case "wrench":
      return (
        <Path
          d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"
          {...strokeProps}
        />
      );
  }
}

export const CategoryIcon = memo(function CategoryIcon({
  name,
  size = 16,
  color,
  strokeWidth = 1.9,
  uncategorized = false,
}: CategoryIconProps) {
  if (uncategorized) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Path
          d="M12 17h.01"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    );
  }

  const key = resolveCategoryIconKey(name);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {renderCategoryIconPaths(key, color, strokeWidth)}
    </Svg>
  );
});

export const CategoryBadge = memo(function CategoryBadge({
  icon,
  color,
  size = 32,
  uncategorized = false,
}: CategoryBadgeProps) {
  const { colors, isDark } = useTheme();
  const fg = uncategorized ? colors.warning : (color ?? colors.textSecondary);
  const bg = uncategorized
    ? colors.warningSoft
    : (color ? hexToRgba(color, isDark ? 0.18 : 0.12) : null) ??
      colors.surface;
  const iconSize = Math.max(12, Math.round(size * 0.52));

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        },
      ]}
    >
      <CategoryIcon
        name={icon}
        size={iconSize}
        color={fg}
        uncategorized={uncategorized}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  badge: {
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
});
