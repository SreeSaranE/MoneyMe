import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Polygon, Rect } from "react-native-svg";

import {
  getAccountIconKey,
  getAccountMeta,
  type AccountIconKey,
} from "@/features/onboarding/accountsCatalog";
import { FONT_FAMILY, useTheme } from "@/theme";

export interface AccountLogoProps {
  name: string;
  size?: number;
  shape?: "circle" | "rounded";
  selected?: boolean;
}

function renderBrandSvg(iconKey: AccountIconKey) {
  switch (iconKey) {
    case "gpay":
      return (
        <>
          <Path
            d="M21.805 12.23c0-.71-.064-1.392-.182-2.046H12v3.868h5.497a4.7 4.7 0 0 1-2.038 3.084v2.562h3.3c1.931-1.778 3.046-4.396 3.046-7.468Z"
            fill="#4285F4"
          />
          <Path
            d="M12 22c2.756 0 5.068-.914 6.757-2.473l-3.3-2.562c-.914.613-2.084.975-3.457.975-2.659 0-4.91-1.796-5.713-4.209H2.875v2.646A10.002 10.002 0 0 0 12 22Z"
            fill="#34A853"
          />
          <Path
            d="M6.287 13.731a6.012 6.012 0 0 1 0-3.462V7.623H2.875a10.002 10.002 0 0 0 0 8.754l3.412-2.646Z"
            fill="#FBBC05"
          />
          <Path
            d="M12 6.06c1.499 0 2.845.515 3.903 1.527l2.928-2.928C17.063 2.987 14.751 2 12 2A10.002 10.002 0 0 0 2.875 7.623l3.412 2.646C7.09 7.856 9.341 6.06 12 6.06Z"
            fill="#EA4335"
          />
        </>
      );
    case "phonepe":
      return (
        <>
          <Circle cx="12" cy="12" r="10.8" fill="#5F259F" />
          <Path
            d="M10.4 5.2L14.8 8.3"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M6.8 8.5H17.2"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M14.6 8.5V18"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M9.2 8.7V13C9.2 14.6 10.5 15.4 12.1 15.4C13.3 15.4 14.1 14.8 14.6 14.1"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
    case "paytm":
      return (
        <>
          <Path
            d="M2.6 5.8h4.5c2 0 3.3 1.2 3.3 3s-1.3 3-3.3 3H5v4.1H2.6V5.8Zm2.4 1.9v2.2h1.9c.75 0 1.2-.4 1.2-1.1s-.45-1.1-1.2-1.1H5Z"
            fill="#002970"
          />
          <Path
            d="M11.6 7h1.6v1.6h1.1V10h-1.1v2.5c0 .45.25.65.7.65h.4v1.4h-.8c-1.3 0-1.9-.65-1.9-2V10h-.8V8.6h.8V7Z"
            fill="#00BAF2"
          />
          <Path
            d="M15 8.6h1.4v.8c.3-.55.8-.9 1.45-.9.65 0 1.1.3 1.35.85.35-.55.9-.85 1.55-.85 1.05 0 1.65.75 1.65 2v4.05H21V10.9c0-.6-.25-.95-.7-.95s-.75.35-.75.95v3.65h-1.4V10.9c0-.6-.25-.95-.7-.95s-.75.35-.75.95v3.65H15V8.6Z"
            fill="#00BAF2"
          />
          <Rect x="2.6" y="17.2" width="18.8" height="2.1" rx="1.05" fill="#00BAF2" />
        </>
      );
    case "upi-lite":
      return (
        <>
          <Path d="M4.5 5L14.2 12L4.5 19L8.1 12L4.5 5Z" fill="#F37021" />
          <Path d="M10.4 5L20.1 12L10.4 19L14 12L10.4 5Z" fill="#097939" />
        </>
      );
    case "cash":
      return (
        <>
          <Rect x="2.5" y="5.5" width="19" height="13" rx="2.5" fill="#059669" />
          <Path
            d="M9.2 8.7H14.8"
            stroke="#FFFFFF"
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M9.2 11H14.8"
            stroke="#FFFFFF"
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M11.5 8.7C12.9 8.7 13.7 9.5 13.7 10.7C13.7 12 12.7 12.8 11.1 12.8H9.5L13.6 16.2"
            stroke="#FFFFFF"
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
    case "credit-card":
      return (
        <>
          <Rect x="2.5" y="5.5" width="19" height="13" rx="2.5" fill="#2563EB" />
          <Rect x="2.5" y="8.4" width="19" height="2.4" fill="#1D4ED8" />
          <Rect x="5" y="12.4" width="4.2" height="3.2" rx="0.8" fill="#FBBF24" />
          <Rect x="11.5" y="13.5" width="3.2" height="1.4" rx="0.7" fill="#FFFFFF" opacity={0.9} />
          <Rect x="15.8" y="13.5" width="3.2" height="1.4" rx="0.7" fill="#FFFFFF" opacity={0.65} />
        </>
      );
    case "debit-card":
      return (
        <>
          <Rect x="2.5" y="5.5" width="19" height="13" rx="2.5" fill="#0F766E" />
          <Rect x="2.5" y="8.4" width="19" height="2.4" fill="#115E59" />
          <Rect x="5" y="12.8" width="4" height="2.8" rx="0.7" fill="#99F6E4" />
          <Path
            d="M15.2 12.6a2.8 2.8 0 0 1 0 3.2"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M17.3 11.6a4.4 4.4 0 0 1 0 5.2"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case "hdfc":
      return (
        <>
          <Rect x="3.5" y="3.5" width="17" height="17" rx="1.2" fill="#ED232A" />
          <Rect x="6.8" y="6.8" width="10.4" height="10.4" fill="#FFFFFF" />
          <Rect x="10.6" y="3" width="2.8" height="18" fill="#FFFFFF" />
          <Rect x="3" y="10.6" width="18" height="2.8" fill="#FFFFFF" />
          <Rect x="9.1" y="9.1" width="5.8" height="5.8" fill="#004C8F" />
        </>
      );
    case "sbi":
      return (
        <>
          <Circle cx="12" cy="12" r="9.4" fill="#00B5EF" />
          <Circle cx="12" cy="11.5" r="2.6" fill="#FFFFFF" />
          <Rect x="10.9" y="13" width="2.2" height="8.6" fill="#FFFFFF" />
        </>
      );
    case "icici":
      return (
        <>
          <Circle cx="13.8" cy="6.4" r="2.3" fill="#F37021" />
          <Path
            d="M8.6 9.3c1.2-.8 2.6-1.3 4.2-1.3"
            stroke="#F37021"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M12.9 10.1c-1.8.4-3.7 1.3-4.6 2.1l1.1 1.4c.7-.5 1.4-.9 2.1-1.1l-1.5 6.4c-.3 1.3.4 2.2 1.8 2.2 1.5 0 2.9-.7 3.9-1.6l-.8-1.4c-.6.5-1.3.8-1.8.8-.4 0-.6-.2-.5-.7l1.9-7.2c.2-.7-.3-1.2-1.6-.9Z"
            fill="#B02A30"
          />
        </>
      );
    case "axis":
      return (
        <>
          <Polygon points="12,3.6 4,19.4 8,19.4 14,7.6" fill="#97144D" />
          <Polygon points="12.2,11.8 16,19.4 20,19.4 16.2,11.8" fill="#97144D" />
        </>
      );
    case "kotak":
      return (
        <>
          <Circle cx="12" cy="12" r="9.6" fill="#ED1C24" />
          <Path
            d="M6.4 12c0-1.65 1.15-2.75 2.45-2.75 1.35 0 2.2 1.15 3.15 2.75.95 1.6 1.8 2.75 3.15 2.75 1.3 0 2.45-1.1 2.45-2.75s-1.15-2.75-2.45-2.75c-1.35 0-2.2 1.15-3.15 2.75-.95 1.6-1.8 2.75-3.15 2.75-1.3 0-2.45-1.1-2.45-2.75Z"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M10.9 10.6L13.1 13.4"
            stroke="#003366"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </>
      );
    case "federal":
      return (
        <>
          <Rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="#004B8D" />
          <Path d="M13 20.5H17.5A3 3 0 0 0 20.5 17.5V13L13 20.5Z" fill="#FDB913" />
          <Path d="M7.8 7.6h7.6v2.2H10.2v2.1h4.2v2.1h-4.2v3.2H7.8V7.6Z" fill="#FFFFFF" />
        </>
      );
    case "canara":
      return (
        <>
          <Polygon points="12,3.5 3.8,17.2 12,14.2" fill="#009BDB" />
          <Polygon points="12,3.5 20.2,17.2 12,14.2" fill="#0077B6" />
          <Polygon points="6.2,18.8 17.8,18.8 12,9.8" fill="#FFD100" />
          <Polygon points="12,11.6 9.5,16.4 14.5,16.4" fill="#009BDB" />
        </>
      );
  }
}

export const AccountLogo = memo(function AccountLogo({
  name,
  size = 22,
  shape = "circle",
  selected = false,
}: AccountLogoProps) {
  const { colors } = useTheme();
  const iconKey = getAccountIconKey(name);
  const borderRadius =
    shape === "circle" ? size / 2 : Math.max(6, Math.round(size * 0.28));

  if (iconKey !== null) {
    const svgSize = Math.round(size * 0.82);
    return (
      <View
        style={[
          styles.plate,
          {
            width: size,
            height: size,
            borderRadius,
            backgroundColor: "#FFFFFF",
            borderWidth: selected ? 0 : StyleSheet.hairlineWidth,
            borderColor: colors.separator,
          },
        ]}
      >
        <Svg width={svgSize} height={svgSize} viewBox="0 0 24 24">
          {renderBrandSvg(iconKey)}
        </Svg>
      </View>
    );
  }

  const meta = getAccountMeta(name);
  return (
    <View
      style={[
        styles.plate,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: selected ? colors.bg : colors.surface,
          borderWidth: selected ? 0 : StyleSheet.hairlineWidth,
          borderColor: colors.separator,
        },
      ]}
    >
      <Text
        style={[
          styles.fallbackText,
          {
            color: colors.text,
            fontSize: Math.max(9, Math.round(size * 0.44)),
          },
        ]}
      >
        {meta.badge}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  plate: {
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  fallbackText: {
    fontFamily: FONT_FAMILY.bold,
  },
});
