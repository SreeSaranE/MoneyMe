import { memo } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import {
  getCategoryBadgePalette,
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
    case "pizza":
      return (
        <>
          <Path d="M15 11h.01" {...strokeProps} />
          <Path d="M11 15h.01" {...strokeProps} />
          <Path d="M16 16h.01" {...strokeProps} />
          <Path d="m2 16 20 6-6-20A20 20 0 0 0 2 16" {...strokeProps} />
          <Path
            d="M5.71 17.11a17.04 17.04 0 0 1 11.4-11.4"
            {...strokeProps}
          />
        </>
      );
    case "cake":
      return (
        <>
          <Path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" {...strokeProps} />
          <Path
            d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"
            {...strokeProps}
          />
          <Path d="M2 21h20" {...strokeProps} />
          <Path d="M7 8v3" {...strokeProps} />
          <Path d="M12 8v3" {...strokeProps} />
          <Path d="M17 8v3" {...strokeProps} />
          <Path d="M7 4h.01" {...strokeProps} />
          <Path d="M12 4h.01" {...strokeProps} />
          <Path d="M17 4h.01" {...strokeProps} />
        </>
      );
    case "wine":
      return (
        <>
          <Path d="M8 22h8" {...strokeProps} />
          <Path d="M7 10h10" {...strokeProps} />
          <Path d="M12 15v7" {...strokeProps} />
          <Path
            d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"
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
    case "gamepad-2":
      return (
        <>
          <Path d="M6 11h4" {...strokeProps} />
          <Path d="M8 9v4" {...strokeProps} />
          <Path d="M15 12h.01" {...strokeProps} />
          <Path d="M18 10h.01" {...strokeProps} />
          <Path
            d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"
            {...strokeProps}
          />
        </>
      );
    case "dice-5":
      return (
        <>
          <Rect width="18" height="18" x="3" y="3" rx="2" {...strokeProps} />
          <Path d="M16 8h.01" {...strokeProps} />
          <Path d="M8 8h.01" {...strokeProps} />
          <Path d="M8 16h.01" {...strokeProps} />
          <Path d="M16 16h.01" {...strokeProps} />
          <Path d="M12 12h.01" {...strokeProps} />
        </>
      );
    case "trophy":
      return (
        <>
          <Path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" {...strokeProps} />
          <Path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" {...strokeProps} />
          <Path d="M4 22h16" {...strokeProps} />
          <Path
            d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"
            {...strokeProps}
          />
          <Path
            d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"
            {...strokeProps}
          />
          <Path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" {...strokeProps} />
        </>
      );
    case "puzzle":
      return (
        <Path
          d="M9.5 6a2.5 2.5 0 0 1 5 0H18a1 1 0 0 1 1 1v3.5a2.5 2.5 0 0 1 0 5V19a1 1 0 0 1-1 1h-3.5a2.5 2.5 0 0 0-5 0H6a1 1 0 0 1-1-1v-3.5a2.5 2.5 0 0 0 0-5V7a1 1 0 0 1 1-1h3.5Z"
          {...strokeProps}
        />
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
    case "tv":
      return (
        <>
          <Rect width="20" height="15" x="2" y="7" rx="2" {...strokeProps} />
          <Path d="m17 2-5 5-5-5" {...strokeProps} />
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
    case "ticket":
      return (
        <>
          <Path
            d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"
            {...strokeProps}
          />
          <Path d="M13 5v2" {...strokeProps} />
          <Path d="M13 17v2" {...strokeProps} />
          <Path d="M13 11v2" {...strokeProps} />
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
    case "shirt":
      return (
        <Path
          d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"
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
    case "scissors":
      return (
        <>
          <Circle cx="6" cy="6" r="3" {...strokeProps} />
          <Path d="M8.12 8.12 12 12" {...strokeProps} />
          <Path d="M20 4 8.12 15.88" {...strokeProps} />
          <Circle cx="6" cy="18" r="3" {...strokeProps} />
          <Path d="M14.8 14.8 20 20" {...strokeProps} />
        </>
      );
    case "sparkles":
      return (
        <>
          <Path
            d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"
            {...strokeProps}
          />
          <Path d="M5 3v4" {...strokeProps} />
          <Path d="M19 17v4" {...strokeProps} />
          <Path d="M3 5h4" {...strokeProps} />
          <Path d="M17 19h4" {...strokeProps} />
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
    case "bus":
      return (
        <>
          <Path d="M8 6v6" {...strokeProps} />
          <Path d="M15 6v6" {...strokeProps} />
          <Path d="M2 12h19.6" {...strokeProps} />
          <Path
            d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"
            {...strokeProps}
          />
          <Circle cx="7" cy="18" r="2" {...strokeProps} />
          <Path d="M9 18h5" {...strokeProps} />
          <Circle cx="16" cy="18" r="2" {...strokeProps} />
        </>
      );
    case "train":
      return (
        <>
          <Rect width="16" height="16" x="4" y="3" rx="2" {...strokeProps} />
          <Path d="M4 11h16" {...strokeProps} />
          <Path d="M12 3v8" {...strokeProps} />
          <Path d="m8 19-2 3" {...strokeProps} />
          <Path d="m18 22-2-3" {...strokeProps} />
          <Path d="M8 15h.01" {...strokeProps} />
          <Path d="M16 15h.01" {...strokeProps} />
        </>
      );
    case "bike":
      return (
        <>
          <Circle cx="18.5" cy="17.5" r="3.5" {...strokeProps} />
          <Circle cx="5.5" cy="17.5" r="3.5" {...strokeProps} />
          <Circle cx="15" cy="5" r="1" {...strokeProps} />
          <Path d="M12 17.5V14l-3-3 4-3 2 3h2" {...strokeProps} />
        </>
      );
    case "plane":
      return (
        <Path
          d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2Z"
          {...strokeProps}
        />
      );
    case "hotel":
      return (
        <>
          <Path d="M10 22v-6.57" {...strokeProps} />
          <Path d="M12 11h.01" {...strokeProps} />
          <Path d="M12 7h.01" {...strokeProps} />
          <Path d="M14 15.43V22" {...strokeProps} />
          <Path d="M15 16a5 5 0 0 0-6 0" {...strokeProps} />
          <Path d="M16 11h.01" {...strokeProps} />
          <Path d="M16 7h.01" {...strokeProps} />
          <Path d="M8 11h.01" {...strokeProps} />
          <Path d="M8 7h.01" {...strokeProps} />
          <Rect x="4" y="2" width="16" height="20" rx="2" {...strokeProps} />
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
    case "zap":
      return <Path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" {...strokeProps} />;
    case "droplet":
      return (
        <Path
          d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"
          {...strokeProps}
        />
      );
    case "flame":
      return (
        <Path
          d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"
          {...strokeProps}
        />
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
    case "smartphone":
      return (
        <>
          <Rect width="14" height="20" x="5" y="2" rx="2" {...strokeProps} />
          <Path d="M12 18h.01" {...strokeProps} />
        </>
      );
    case "wrench":
      return (
        <Path
          d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"
          {...strokeProps}
        />
      );
    case "sofa":
      return (
        <>
          <Path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3" {...strokeProps} />
          <Path
            d="M2 11v5a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H6v-2a2 2 0 0 0-4 0Z"
            {...strokeProps}
          />
          <Path d="M4 18v2" {...strokeProps} />
          <Path d="M20 18v2" {...strokeProps} />
          <Path d="M12 4v9" {...strokeProps} />
        </>
      );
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
    case "pill":
      return (
        <>
          <Path
            d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"
            {...strokeProps}
          />
          <Path d="m8.5 8.5 7 7" {...strokeProps} />
        </>
      );
    case "stethoscope":
      return (
        <>
          <Path
            d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"
            {...strokeProps}
          />
          <Path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" {...strokeProps} />
          <Circle cx="20" cy="10" r="2" {...strokeProps} />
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
    case "laptop":
      return (
        <Path
          d="M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16"
          {...strokeProps}
        />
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
    case "landmark":
      return (
        <>
          <Path d="M3 22h18" {...strokeProps} />
          <Path d="M6 18v-7" {...strokeProps} />
          <Path d="M10 18v-7" {...strokeProps} />
          <Path d="M14 18v-7" {...strokeProps} />
          <Path d="M18 18v-7" {...strokeProps} />
          <Path d="M12 2 3 7h18l-9-5Z" {...strokeProps} />
        </>
      );
    case "trending-up":
      return (
        <>
          <Path d="M22 7 13.5 15.5 8.5 10.5 2 17" {...strokeProps} />
          <Path d="M16 7h6v6" {...strokeProps} />
        </>
      );
    case "credit-card":
      return (
        <>
          <Rect width="20" height="14" x="2" y="5" rx="2" {...strokeProps} />
          <Path d="M2 10h20" {...strokeProps} />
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
    case "shield":
      return (
        <Path
          d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
          {...strokeProps}
        />
      );
    case "wallet":
      return (
        <>
          <Path
            d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"
            {...strokeProps}
          />
          <Path
            d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"
            {...strokeProps}
          />
        </>
      );
    case "cup-soda":
      return (
        <>
          <Path
            d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8"
            {...strokeProps}
          />
          <Path d="M5 8h14" {...strokeProps} />
          <Path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0" {...strokeProps} />
          <Path d="m12 8 1-6h2" {...strokeProps} />
        </>
      );
    case "ice-cream":
      return (
        <>
          <Path d="m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11" {...strokeProps} />
          <Path d="M17 7A5 5 0 0 0 7 7" {...strokeProps} />
          <Path d="M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4" {...strokeProps} />
        </>
      );
    case "apple":
      return (
        <>
          <Path
            d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"
            {...strokeProps}
          />
          <Path d="M10 2c1 .5 2 2 2 5" {...strokeProps} />
        </>
      );
    case "soup":
      return (
        <>
          <Path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z" {...strokeProps} />
          <Path d="M7 21h10" {...strokeProps} />
          <Path d="M19.5 12 22 6" {...strokeProps} />
          <Path
            d="M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62"
            {...strokeProps}
          />
          <Path
            d="M11.25 3c.27.1.8.53.74 1.36-.05.83-.93 1.2-.98 2.02-.06.78.33 1.24.72 1.62"
            {...strokeProps}
          />
          <Path
            d="M6.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.74 1.62"
            {...strokeProps}
          />
        </>
      );
    case "beer":
      return (
        <>
          <Path d="M17 11h1a3 3 0 0 1 0 6h-1" {...strokeProps} />
          <Path d="M9 12v6" {...strokeProps} />
          <Path d="M13 12v6" {...strokeProps} />
          <Path
            d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z"
            {...strokeProps}
          />
          <Path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8" {...strokeProps} />
        </>
      );
    case "milk":
      return (
        <>
          <Path d="M8 2h8" {...strokeProps} />
          <Path
            d="M9 2v2.789a4 4 0 0 1-.672 2.219l-.656.984A4 4 0 0 0 7 10.212V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.789a4 4 0 0 0-.672-2.219l-.656-.984A4 4 0 0 1 15 4.788V2"
            {...strokeProps}
          />
          <Path
            d="M7 15a6.472 6.472 0 0 1 5 0 6.47 6.47 0 0 0 5 0"
            {...strokeProps}
          />
        </>
      );
    case "headphones":
      return (
        <>
          <Path
            d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"
            {...strokeProps}
          />
        </>
      );
    case "camera":
      return (
        <>
          <Path
            d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"
            {...strokeProps}
          />
          <Circle cx="12" cy="13" r="3" {...strokeProps} />
        </>
      );
    case "palette":
      return (
        <>
          <Circle cx="13.5" cy="6.5" r=".8" fill={color} stroke="none" />
          <Circle cx="17.5" cy="10.5" r=".8" fill={color} stroke="none" />
          <Circle cx="8.5" cy="7.5" r=".8" fill={color} stroke="none" />
          <Circle cx="6.5" cy="12.5" r=".8" fill={color} stroke="none" />
          <Path
            d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"
            {...strokeProps}
          />
        </>
      );
    case "guitar":
      return (
        <>
          <Path d="m11.9 12.1 4.514-4.514" {...strokeProps} />
          <Path
            d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"
            {...strokeProps}
          />
          <Path d="m6 16 2 2" {...strokeProps} />
          <Path
            d="M8.2 9.9C8.7 8.8 9.8 8 11 8c2.8 0 5 2.2 5 5 0 1.2-.8 2.3-1.9 2.8l-.9.4A2 2 0 0 0 12 18a4 4 0 0 1-4 4c-3.3 0-6-2.7-6-6a4 4 0 0 1 4-4 2 2 0 0 0 1.8-1.2z"
            {...strokeProps}
          />
          <Circle cx="11.5" cy="12.5" r=".8" fill={color} stroke="none" />
        </>
      );
    case "clapperboard":
      return (
        <>
          <Path
            d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"
            {...strokeProps}
          />
          <Path d="m6.2 5.3 3.1 3.9" {...strokeProps} />
          <Path d="m12.4 3.4 3.1 4" {...strokeProps} />
          <Path
            d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"
            {...strokeProps}
          />
        </>
      );
    case "shopping-cart":
      return (
        <>
          <Circle cx="8" cy="21" r="1" {...strokeProps} />
          <Circle cx="19" cy="21" r="1" {...strokeProps} />
          <Path
            d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"
            {...strokeProps}
          />
        </>
      );
    case "watch":
      return (
        <>
          <Circle cx="12" cy="12" r="6" {...strokeProps} />
          <Path d="M12 10v2l1 1" {...strokeProps} />
          <Path
            d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"
            {...strokeProps}
          />
          <Path
            d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"
            {...strokeProps}
          />
        </>
      );
    case "gem":
      return (
        <>
          <Path d="M6 3h12l4 6-10 13L2 9Z" {...strokeProps} />
          <Path d="M11 3 8 9l4 13 4-13-3-6" {...strokeProps} />
          <Path d="M2 9h20" {...strokeProps} />
        </>
      );
    case "footprints":
      return (
        <>
          <Path
            d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"
            {...strokeProps}
          />
          <Path
            d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"
            {...strokeProps}
          />
          <Path d="M16 17h4" {...strokeProps} />
          <Path d="M4 13h4" {...strokeProps} />
        </>
      );
    case "package":
      return (
        <>
          <Path d="m7.5 4.27 9 5.15" {...strokeProps} />
          <Path
            d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"
            {...strokeProps}
          />
          <Path d="m3.3 7 8.7 5 8.7-5" {...strokeProps} />
          <Path d="M12 22V12" {...strokeProps} />
        </>
      );
    case "glasses":
      return (
        <>
          <Circle cx="6" cy="15" r="4" {...strokeProps} />
          <Circle cx="18" cy="15" r="4" {...strokeProps} />
          <Path d="M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2" {...strokeProps} />
          <Path d="M2.5 13 5 7c.7-1.3 1.4-2 3-2" {...strokeProps} />
          <Path d="M21.5 13 19 7c-.7-1.3-1.5-2-3-2" {...strokeProps} />
        </>
      );
    case "washing-machine":
      return (
        <>
          <Path d="M3 6h3" {...strokeProps} />
          <Path d="M17 6h.01" {...strokeProps} />
          <Rect width="18" height="20" x="3" y="2" rx="2" {...strokeProps} />
          <Circle cx="12" cy="13" r="5" {...strokeProps} />
          <Path d="M12 18a2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 1 0-5" {...strokeProps} />
        </>
      );
    case "luggage":
      return (
        <>
          <Path d="M6 20h0a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h0" {...strokeProps} />
          <Path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14" {...strokeProps} />
          <Path d="M10 20h4" {...strokeProps} />
          <Circle cx="16" cy="20" r="2" {...strokeProps} />
          <Circle cx="8" cy="20" r="2" {...strokeProps} />
        </>
      );
    case "compass":
      return (
        <>
          <Circle cx="12" cy="12" r="10" {...strokeProps} />
          <Path
            d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"
            {...strokeProps}
          />
        </>
      );
    case "ship":
      return (
        <>
          <Path
            d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"
            {...strokeProps}
          />
          <Path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76" {...strokeProps} />
          <Path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6" {...strokeProps} />
          <Path d="M12 10v4" {...strokeProps} />
          <Path d="M12 2v3" {...strokeProps} />
        </>
      );
    case "parking-circle":
      return (
        <>
          <Circle cx="12" cy="12" r="10" {...strokeProps} />
          <Path d="M9 17V7h4a3 3 0 0 1 0 6H9" {...strokeProps} />
        </>
      );
    case "map-pin":
      return (
        <>
          <Path
            d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"
            {...strokeProps}
          />
          <Circle cx="12" cy="10" r="3" {...strokeProps} />
        </>
      );
    case "key":
      return (
        <>
          <Path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4" {...strokeProps} />
          <Path d="m21 2-9.6 9.6" {...strokeProps} />
          <Circle cx="7.5" cy="15.5" r="5.5" {...strokeProps} />
        </>
      );
    case "lamp":
      return (
        <>
          <Path d="M8 2h8l4 10H4L8 2Z" {...strokeProps} />
          <Path d="M12 12v6" {...strokeProps} />
          <Path d="M8 22v-2c0-1.1.9-2 2-2h4a2 2 0 0 1 2 2v2H8Z" {...strokeProps} />
        </>
      );
    case "plug":
      return (
        <>
          <Path d="M12 22v-5" {...strokeProps} />
          <Path d="M9 8V2" {...strokeProps} />
          <Path d="M15 8V2" {...strokeProps} />
          <Path
            d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"
            {...strokeProps}
          />
        </>
      );
    case "trash-2":
      return (
        <>
          <Path d="M3 6h18" {...strokeProps} />
          <Path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" {...strokeProps} />
          <Path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" {...strokeProps} />
          <Line x1="10" x2="10" y1="11" y2="17" {...strokeProps} />
          <Line x1="14" x2="14" y1="11" y2="17" {...strokeProps} />
        </>
      );
    case "flower-2":
      return (
        <>
          <Path
            d="M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1"
            {...strokeProps}
          />
          <Circle cx="12" cy="8" r="2" {...strokeProps} />
          <Path d="M12 10v12" {...strokeProps} />
          <Path d="M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z" {...strokeProps} />
          <Path d="M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z" {...strokeProps} />
        </>
      );
    case "hospital":
      return (
        <>
          <Path d="M12 6v4" {...strokeProps} />
          <Path d="M14 14h-4" {...strokeProps} />
          <Path d="M14 18h-4" {...strokeProps} />
          <Path d="M14 8h-4" {...strokeProps} />
          <Path
            d="M18 12h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2"
            {...strokeProps}
          />
          <Path d="M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18" {...strokeProps} />
        </>
      );
    case "activity":
      return (
        <Path
          d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"
          {...strokeProps}
        />
      );
    case "smile":
      return (
        <>
          <Circle cx="12" cy="12" r="10" {...strokeProps} />
          <Path d="M8 14s1.5 2 4 2 4-2 4-2" {...strokeProps} />
          <Line x1="9" x2="9.01" y1="9" y2="9" {...strokeProps} />
          <Line x1="15" x2="15.01" y1="9" y2="9" {...strokeProps} />
        </>
      );
    case "baby":
      return (
        <>
          <Path d="M9 12h.01" {...strokeProps} />
          <Path d="M15 12h.01" {...strokeProps} />
          <Path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5" {...strokeProps} />
          <Path
            d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"
            {...strokeProps}
          />
        </>
      );
    case "banknote":
      return (
        <>
          <Rect width="20" height="12" x="2" y="6" rx="2" {...strokeProps} />
          <Circle cx="12" cy="12" r="2" {...strokeProps} />
          <Path d="M6 12h.01M18 12h.01" {...strokeProps} />
        </>
      );
    case "coins":
      return (
        <>
          <Circle cx="8" cy="8" r="6" {...strokeProps} />
          <Path d="M18.09 10.37A6 6 0 1 1 10.34 18" {...strokeProps} />
          <Path d="M7 6h1v4" {...strokeProps} />
          <Path d="m16.71 13.88.7.71-2.82 2.82" {...strokeProps} />
        </>
      );
    case "receipt":
      return (
        <>
          <Path
            d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"
            {...strokeProps}
          />
          <Path d="M14 8H8" {...strokeProps} />
          <Path d="M16 12H8" {...strokeProps} />
          <Path d="M13 16H8" {...strokeProps} />
        </>
      );
    case "repeat":
      return (
        <>
          <Path d="m17 2 4 4-4 4" {...strokeProps} />
          <Path d="M3 11v-1a4 4 0 0 1 4-4h14" {...strokeProps} />
          <Path d="m7 22-4-4 4-4" {...strokeProps} />
          <Path d="M21 13v1a4 4 0 0 1-4 4H3" {...strokeProps} />
        </>
      );
    case "hand-heart":
      return (
        <>
          <Path d="M11 14h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16" {...strokeProps} />
          <Path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9" {...strokeProps} />
          <Path d="m2 15 6 6" {...strokeProps} />
          <Path
            d="M19.5 8.5c.7-.7 1.5-1.6 1.5-2.7A2.73 2.73 0 0 0 16 4a2.78 2.78 0 0 0-5 1.8c0 1.2.8 2 1.5 2.8L16 12Z"
            {...strokeProps}
          />
        </>
      );
    case "users":
      return (
        <>
          <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" {...strokeProps} />
          <Circle cx="9" cy="7" r="4" {...strokeProps} />
          <Path d="M22 21v-2a4 4 0 0 0-3-3.87" {...strokeProps} />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" {...strokeProps} />
        </>
      );
    case "cloud":
      return (
        <Path
          d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"
          {...strokeProps}
        />
      );
  }
}

export const CategoryIcon = memo(function CategoryIcon({
  name,
  size = 18,
  color,
  strokeWidth = 2.2,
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
  size = 36,
  uncategorized = false,
}: CategoryBadgeProps) {
  const { colors, isDark } = useTheme();
  const palette = uncategorized
    ? {
        fg: isDark ? "#FBBF24" : "#B45309",
        bg: colors.warningSoft,
        borderColor: colors.warningBorder,
      }
    : getCategoryBadgePalette(color, isDark, colors.text, colors.surface);
  const iconSize = Math.max(15, Math.round(size * 0.58));

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderWidth: 1,
          borderColor: palette.borderColor,
        },
      ]}
    >
      <CategoryIcon
        name={icon}
        size={iconSize}
        color={palette.fg}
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
