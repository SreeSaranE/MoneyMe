import { View } from "react-native";

export interface IconProps {
  size?: number;
  color: string;
  strokeWidth?: number;
}

export function DashboardIcon({
  size = 21,
  color,
  strokeWidth = 1.8,
}: IconProps) {
  const cell = Math.round(size * 0.34);
  const gap = Math.max(2, Math.round(size * 0.14));
  const boxSize = cell * 2 + gap;
  const radius = Math.max(2, Math.round(cell * 0.25));

  return (
    <View
      style={{
        width: boxSize,
        height: boxSize,
        justifyContent: "space-between",
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View
          style={{
            width: cell,
            height: cell,
            borderRadius: radius,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
        <View
          style={{
            width: cell,
            height: cell,
            borderRadius: radius,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View
          style={{
            width: cell,
            height: cell,
            borderRadius: radius,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
        <View
          style={{
            width: cell,
            height: cell,
            borderRadius: radius,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function TransactionsIcon({
  size = 21,
  color,
  strokeWidth = 1.8,
}: IconProps) {
  const dot = Math.max(2.5, strokeWidth * 1.4);
  const lineWidth = Math.round(size * 0.62);
  const height = Math.round(size * 0.66);

  return (
    <View
      style={{
        width: size,
        height,
        justifyContent: "space-between",
        alignItems: "center",
      }}
    >
      {[0, 1, 2].map((row) => (
        <View
          key={row}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: Math.max(3, Math.round(size * 0.14)),
          }}
        >
          <View
            style={{
              width: dot,
              height: dot,
              borderRadius: 999,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              width: lineWidth,
              height: strokeWidth,
              borderRadius: 999,
              backgroundColor: color,
            }}
          />
        </View>
      ))}
    </View>
  );
}

export function PlusIcon({
  size = 20,
  color,
  strokeWidth = 2.2,
}: IconProps) {
  const barLen = Math.round(size * 0.68);
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          width: barLen,
          height: strokeWidth,
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: "absolute",
          width: strokeWidth,
          height: barLen,
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function SummaryIcon({
  size = 21,
  color,
  strokeWidth = 2.2,
}: IconProps) {
  const width = Math.round(size * 0.76);
  const height = Math.round(size * 0.76);

  return (
    <View
      style={{
        width,
        height,
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
      }}
    >
      <View
        style={{
          width: strokeWidth,
          height: Math.round(height * 0.42),
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          width: strokeWidth,
          height,
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          width: strokeWidth,
          height: Math.round(height * 0.68),
          borderRadius: 999,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function SettingsIcon({
  size = 21,
  color,
  strokeWidth = 1.8,
}: IconProps) {
  const outer = Math.round(size * 0.68);
  const inner = Math.round(size * 0.28);
  const tooth = Math.max(2, strokeWidth);
  const toothLen = Math.max(2.5, Math.round(size * 0.16));

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {[0, 45, 90, 135].map((deg) => (
        <View
          key={deg}
          style={{
            position: "absolute",
            width: tooth,
            height: Math.round(size * 0.94),
            justifyContent: "space-between",
            alignItems: "center",
            transform: [{ rotate: `${deg}deg` }],
          }}
        >
          <View
            style={{
              width: tooth,
              height: toothLen,
              borderRadius: 1,
              backgroundColor: color,
            }}
          />
          <View
            style={{
              width: tooth,
              height: toothLen,
              borderRadius: 1,
              backgroundColor: color,
            }}
          />
        </View>
      ))}
      <View
        style={{
          width: outer,
          height: outer,
          borderRadius: 999,
          borderWidth: strokeWidth,
          borderColor: color,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: inner,
            height: inner,
            borderRadius: 999,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function TagIcon({
  size = 20,
  color,
  strokeWidth = 1.8,
}: IconProps) {
  const box = Math.round(size * 0.68);
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: box,
          height: box,
          borderWidth: strokeWidth,
          borderColor: color,
          borderTopLeftRadius: 4,
          borderTopRightRadius: 6,
          borderBottomLeftRadius: 6,
          borderBottomRightRadius: 4,
          transform: [{ rotate: "45deg" }],
          padding: 3,
        }}
      >
        <View
          style={{
            width: Math.max(2.5, strokeWidth * 1.4),
            height: Math.max(2.5, strokeWidth * 1.4),
            borderRadius: 999,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function SearchIcon({
  size = 16,
  color,
  strokeWidth = 2,
}: IconProps) {
  const ring = Math.round(size * 0.68);
  const handle = Math.round(size * 0.36);

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={{
          width: ring,
          height: ring,
          borderRadius: 999,
          borderWidth: strokeWidth,
          borderColor: color,
        }}
      />
      <View
        style={{
          position: "absolute",
          right: 1,
          bottom: 2,
          width: handle,
          height: strokeWidth,
          borderRadius: 999,
          backgroundColor: color,
          transform: [{ rotate: "45deg" }],
        }}
      />
    </View>
  );
}

export function ChevronIcon({
  size = 14,
  color,
  strokeWidth = 1.8,
  direction = "right",
}: IconProps & { direction?: "left" | "right" | "down" }) {
  const arm = Math.round(size * 0.5);
  const rotate =
    direction === "left"
      ? "135deg"
      : direction === "down"
        ? "45deg"
        : "-45deg";

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: arm,
          height: arm,
          borderRightWidth: strokeWidth,
          borderBottomWidth: strokeWidth,
          borderColor: color,
          transform: [{ rotate }],
        }}
      />
    </View>
  );
}

export function CloseIcon({
  size = 14,
  color,
  strokeWidth = 1.8,
}: IconProps) {
  const barLen = Math.round(size * 0.78);
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          width: barLen,
          height: strokeWidth,
          borderRadius: 999,
          backgroundColor: color,
          transform: [{ rotate: "45deg" }],
        }}
      />
      <View
        style={{
          position: "absolute",
          width: barLen,
          height: strokeWidth,
          borderRadius: 999,
          backgroundColor: color,
          transform: [{ rotate: "-45deg" }],
        }}
      />
    </View>
  );
}
