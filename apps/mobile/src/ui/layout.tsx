import { AlertTriangle, ChevronLeft, Inbox } from "lucide-react-native";
import type { ReactElement, ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets, type Edge } from "react-native-safe-area-context";

import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Meja v6 layout primitives. Every colour, radius, type step, and size comes
 * from `@workshop-pos/design-tokens`; screens compose these instead of
 * restyling surfaces by hand.
 */

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ["top"],
  style,
  refreshControl,
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  refreshControl?: ReactElement;
}) {
  const theme = useTheme();
  const contentStyle: StyleProp<ViewStyle> = [
    {
      padding: padded ? theme.spacing[16] : 0,
      gap: theme.spacing[12],
      flexGrow: 1,
    },
    style,
  ];
  return (
    <SafeAreaView
      edges={edges}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function FrameHeader({
  title,
  subtitle,
  onBack,
  right,
  backLabel = "Kembali",
}: {
  title: string;
  subtitle?: string | null;
  onBack?: () => void;
  right?: ReactNode;
  backLabel?: string;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        minHeight: theme.size.mobileHeader,
        paddingHorizontal: theme.spacing[16],
        paddingVertical: theme.spacing[8],
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing[8],
        backgroundColor: theme.color.surface.frame,
      }}
    >
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          onPress={onBack}
          hitSlop={theme.spacing[8]}
          style={{
            minHeight: theme.size.targetMobile,
            minWidth: theme.size.targetMobile,
            flexDirection: "row",
            alignItems: "center",
            gap: theme.spacing[2],
          }}
        >
          <ChevronLeft size={theme.size.iconLg} color={theme.color.text.onFrame} />
          <Text style={[theme.type("body.strong"), { color: theme.color.text.onFrame }]}>
            {backLabel}
          </Text>
        </Pressable>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[theme.type("section"), { color: theme.color.text.onFrame }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            style={[theme.type("caption.sm"), { color: theme.color.text.mutedOnFrame }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function ActionBar({
  children,
  note,
}: {
  children: ReactNode;
  note?: string | null;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        paddingHorizontal: theme.spacing[16],
        paddingTop: theme.spacing[12],
        paddingBottom: Math.max(theme.spacing[12], insets.bottom),
        borderTopWidth: 1,
        borderTopColor: theme.color.border.subtle,
        backgroundColor: theme.color.surface.sheet,
        gap: theme.spacing[8],
      }}
    >
      {note ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}
        >
          {note}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

export function SectionHeader({
  children,
  right,
}: {
  children: ReactNode;
  right?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: theme.spacing[8],
        minHeight: theme.spacing[24],
      }}
    >
      <Text
        accessibilityRole="header"
        style={[theme.type("section"), { color: theme.color.text.primary, flexShrink: 1 }]}
      >
        {children}
      </Text>
      {right}
    </View>
  );
}

export function Skeleton({
  lines = 3,
  height = 16,
  label = "Memuat…",
}: {
  lines?: number;
  height?: number;
  label?: string;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={{ gap: theme.spacing[8] }}
    >
      {Array.from({ length: lines }, (_value, index) => (
        <View
          key={index}
          style={{
            height,
            borderRadius: theme.radius.sm,
            backgroundColor: theme.color.bg.surfaceSunken,
            borderWidth: 1,
            borderColor: theme.color.border.subtle,
            width: index === lines - 1 ? "64%" : "100%",
          }}
        />
      ))}
    </View>
  );
}

/**
 * Transient operation feedback (printer discovery, printing). List content
 * uses `Skeleton`; this states the current action in visible text instead of a
 * bare spinner so the reason for the wait is always readable.
 */
export function LoadingState({ label = "Memuat…" }: { label?: string }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }}
      style={{
        minHeight: theme.size.rowMobile,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: theme.spacing[16],
        gap: theme.spacing[8],
      }}
    >
      <ActivityIndicator color={theme.color.accent.default} />
      <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>{label}</Text>
    </View>
  );
}

function StateBlock({
  icon: Icon,
  tone,
  title,
  body,
  action,
}: {
  icon: typeof Inbox;
  tone: "neutral" | "danger";
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const theme = useTheme();
  const colors =
    tone === "danger" ? theme.color.status.danger : theme.color.status.neutral;
  return (
    <View
      accessibilityLiveRegion={tone === "danger" ? "assertive" : "polite"}
      style={{
        alignItems: "flex-start",
        gap: theme.spacing[8],
        padding: theme.spacing[16],
        borderRadius: theme.radius.md,
        borderWidth: 1,
        borderColor: theme.color.border.default,
        backgroundColor: theme.color.surface.sheet,
      }}
    >
      <View
        style={{
          width: theme.size.emptyIconSquare,
          height: theme.size.emptyIconSquare,
          borderRadius: theme.radius.sm,
          backgroundColor: colors.bg,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon size={theme.size.iconLg} color={colors.fg} />
      </View>
      <Text style={[theme.type("title.sm"), { color: theme.color.text.primary }]}>
        {title}
      </Text>
      <Text style={[theme.type("body"), { color: theme.color.text.secondary }]}>{body}</Text>
      {action}
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return <StateBlock icon={Inbox} tone="neutral" title={title} body={body} action={action} />;
}

export function ErrorState({
  title = "Data gagal dimuat.",
  body,
  action,
}: {
  title?: string;
  body: string;
  action?: ReactNode;
}) {
  return <StateBlock icon={AlertTriangle} tone="danger" title={title} body={body} action={action} />;
}
