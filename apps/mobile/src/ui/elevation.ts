import type { ViewStyle } from "react-native";

import type { AppTheme } from "@/src/theme/theme";

export type ElevationLevel = "0" | "1" | "2" | "3";

/**
 * Maps the token elevation layers to a React Native shadow. Android uses
 * `elevation`; iOS consumes the first drop layer. Dark tokens use a hairline
 * inset instead of a shadow, which React Native cannot render, so those levels
 * fall back to the declared border.
 */
export function elevationStyle(theme: AppTheme, level: ElevationLevel): ViewStyle {
  const entry = theme.elevation[theme.mode][level];
  const drop = entry.layers.find((layer) => !layer.inset);
  if (!drop) return {};
  return {
    shadowColor: drop.color,
    shadowOffset: { width: drop.x, height: drop.y },
    shadowOpacity: 1,
    shadowRadius: drop.blur / 2,
    elevation: Number(level) * 2,
  };
}
