import { usePathname, useRouter } from "expo-router";
import {
  Boxes,
  Car,
  ClipboardList,
  Home,
  Menu,
  RefreshCw,
  ShoppingCart,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, Text, View, useWindowDimensions } from "react-native";

import { useTheme } from "@/src/theme/ThemeProvider";

interface TabRoute {
  key: string;
  name: string;
}

export interface AppTabBarProps {
  state: { index: number; routes: TabRoute[] };
  descriptors: Record<string, { options?: { title?: string } }>;
  navigateToTab: (routeKey: string) => void;
  insets: { bottom: number; top: number };
}

const ICONS: Record<string, LucideIcon> = {
  index: Home,
  beranda: Home,
  pesanan: ClipboardList,
  jual: ShoppingCart,
  stok: Boxes,
  lainnya: Menu,
};

const LABELS: Record<string, string> = {
  index: "Beranda",
  beranda: "Beranda",
  pesanan: "Pesanan",
  jual: "Jual",
  stok: "Stok",
  lainnya: "Lainnya",
};

/**
 * Five-slot phone bar with a raised center Jual action, and the tablet rail
 * mode. Both use the same routes, labels, and Lucide icons; role filtering
 * happens in the navigator, so a Mechanic simply has four routes.
 */
export function AppTabBar({
  mode,
  state,
  descriptors,
  navigateToTab,
  insets,
}: AppTabBarProps & { mode: "bottom" | "rail" }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const activeKey = state.routes[state.index]?.key;
  const railWidth = width < 768 ? theme.size.railCompact : theme.size.rail;

  if (mode === "rail") {
    return (
      <View
        style={{
          width: railWidth,
          height: "100%",
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingVertical: theme.spacing[8],
          gap: theme.spacing[2],
          backgroundColor: theme.color.surface.frame,
          alignItems: "center",
        }}
      >
        <View accessibilityRole="tablist" style={{ gap: theme.spacing[2] }}>
        {state.routes.map((route) => {
          const title = descriptors[route.key]?.options?.title ?? LABELS[route.name] ?? route.name;
          const Icon = ICONS[route.name] ?? Menu;
          const active = route.key === activeKey;
          const isSale = route.name === "jual";
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={title}
              accessibilityState={{ selected: active }}
              onPress={() => navigateToTab(route.key)}
              style={{
                width: railWidth - theme.spacing[8],
                minHeight: 56,
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing[2],
                borderRadius: theme.radius.md,
                borderLeftWidth: active ? theme.border.width.rail : 0,
                borderLeftColor: theme.color.text.onFrame,
              }}
            >
              <View
                style={
                  isSale
                    ? {
                        width: 40,
                        height: 40,
                        borderRadius: theme.radius.md,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: theme.color.text.onFrame,
                      }
                    : undefined
                }
              >
                <Icon
                  size={theme.size.iconLg}
                  color={isSale ? theme.color.surface.frame : theme.color.text.onFrame}
                  strokeWidth={active ? 2.2 : 1.75}
                />
              </View>
              <Text
                numberOfLines={1}
                style={[
                  theme.type("label.sm"),
                  {
                    color: active ? theme.color.text.onFrame : theme.color.text.mutedOnFrame,
                    fontWeight: active ? "600" : "400",
                  },
                ]}
              >
                {title}
              </Text>
            </Pressable>
          );
        })}
        </View>
        <View style={{ width: "100%", alignItems: "center" }}>
        <View
          style={{
            width: railWidth - theme.spacing[16],
            height: 1,
            marginVertical: theme.spacing[8],
            backgroundColor: theme.color.text.mutedOnFrame,
            opacity: 0.4,
          }}
        />
        {[
          { label: "Pelanggan", icon: Users, href: "/pelanggan" },
          { label: "Kendaraan", icon: Car, href: "/kendaraan" },
          { label: "Sinkron", icon: RefreshCw, href: "/sinkron" },
        ].map((entry) => {
          const Icon = entry.icon;
          const active = pathname === entry.href;
          return (
            <Pressable
              key={entry.href}
              accessibilityRole="button"
              accessibilityLabel={entry.label}
              accessibilityState={{ selected: active }}
              onPress={() => router.push(entry.href as never)}
              style={{
                width: railWidth - theme.spacing[8],
                minHeight: 52,
                alignItems: "center",
                justifyContent: "center",
                gap: theme.spacing[2],
                borderRadius: theme.radius.md,
                borderLeftWidth: active ? theme.border.width.rail : 0,
                borderLeftColor: theme.color.text.onFrame,
              }}
            >
              <Icon
                size={theme.size.iconMd}
                color={active ? theme.color.text.onFrame : theme.color.text.mutedOnFrame}
              />
              <Text
                numberOfLines={1}
                style={[
                  theme.type("label.sm"),
                  { color: active ? theme.color.text.onFrame : theme.color.text.mutedOnFrame },
                ]}
              >
                {entry.label}
              </Text>
            </Pressable>
          );
        })}
        </View>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="tablist"
      style={{
        minHeight: theme.size.tabBarFive + insets.bottom,
        paddingBottom: insets.bottom,
        paddingHorizontal: theme.spacing[4],
        flexDirection: "row",
        alignItems: "flex-end",
        overflow: "visible",
        backgroundColor: theme.color.surface.sheet,
        borderTopWidth: 1,
        borderTopColor: theme.color.border.subtle,
      }}
    >
      {state.routes.map((route) => {
        const title = descriptors[route.key]?.options?.title ?? LABELS[route.name] ?? route.name;
        const Icon = ICONS[route.name] ?? Menu;
        const active = route.key === activeKey;
        const isSale = route.name === "jual";
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={title}
            accessibilityState={{ selected: active }}
            onPress={() => navigateToTab(route.key)}
            style={{
              flex: 1,
              minHeight: theme.size.tabBarFive,
              alignItems: "center",
              justifyContent: "flex-end",
              paddingBottom: theme.spacing[8],
              gap: theme.spacing[2],
            }}
          >
            {isSale ? (
              <View
                style={{
                  width: theme.size.saleAction,
                  height: theme.size.saleAction,
                  marginTop: -theme.spacing[20],
                  borderRadius: theme.radius.md,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.color.accent.teal,
                  borderWidth: 2,
                  borderColor: theme.color.accent.subtle,
                }}
              >
                <Icon size={theme.size.iconLg} color={theme.color.accent.onAccent} strokeWidth={2.2} />
              </View>
            ) : (
              <View style={{ height: theme.size.iconLg, justifyContent: "center" }}>
                <View
                  style={{
                    position: "absolute",
                    top: -theme.spacing[8] + 1,
                    left: -theme.spacing[8],
                    right: -theme.spacing[8],
                    height: theme.border.width.rail,
                    borderRadius: theme.radius.xs,
                    backgroundColor: active ? theme.color.accent.teal : "transparent",
                  }}
                />
                <Icon
                  size={theme.size.iconLg}
                  color={active ? theme.color.accent.text : theme.color.text.muted}
                  strokeWidth={active ? 2.2 : 1.75}
                />
              </View>
            )}
            <Text
              numberOfLines={1}
              style={[
                theme.type("label.sm"),
                {
                  color: active ? theme.color.accent.text : theme.color.text.muted,
                  fontWeight: active ? "600" : "400",
                },
              ]}
            >
              {title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
