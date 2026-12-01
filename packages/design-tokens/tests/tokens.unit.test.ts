import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { tokenValue, tokenVar } from "../src/index.ts";

const css = readFileSync(new URL("../src/generated/tokens.css", import.meta.url), "utf8");
const source = JSON.parse(
  readFileSync(new URL("../../../docs/ui/tokens.json", import.meta.url), "utf8"),
) as {
  color: { light: Record<string, unknown>; dark: Record<string, unknown> };
  size: Record<string, number | string>;
};

describe("design tokens", () => {
  it("maps documented sizes used by the shell", () => {
    expect(source.size.sidebar).toBe(248);
    expect(css).toContain("--wpos-size-sidebar: 248px;");
    expect(css).toContain("--wpos-size-sidebar-collapsed: 72px;");
    expect(css).toContain("--wpos-size-topbar: 56px;");
    expect(css).toContain("--wpos-size-row-web: 44px;");
    expect(css).toContain("--wpos-space-24: 24px;");
    expect(css).toContain("--wpos-radius-md: 6px;");
    expect(css).toContain("--wpos-target-web: 44px;");
    expect(css).toContain("--wpos-size-tab-bar-five: 72px;");
    expect(css).toContain("--wpos-size-cart-pane: 340px;");
    expect(css).toContain("--wpos-size-cart-sheet-max: 82%;");
    expect(css).toContain("--wpos-size-rail: 84px;");
  });

  it("emits every light and dark semantic colour", () => {
    expect(css).toContain("--wpos-color-bg-canvas: #F4F5F2;");
    expect(css).toContain("--wpos-color-status-danger-fg: #A3231B;");
    expect(css).toContain("--wpos-color-accent-on-accent: #FFFFFF;");
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain("[data-theme=\"dark\"]");
    expect(css).toContain("--wpos-color-bg-canvas: #0F1416;");
    expect(css).toContain("--wpos-color-status-danger-fg: #FF9A90;");
    expect(css).toContain("--wpos-color-chart-grid: #E1E5E1;");
    expect(css).toContain("--wpos-color-surface-frame: #0B3B37;");
    expect(css).toContain("--wpos-color-text-on-frame: #F4F8F5;");
    expect(css).toContain("--wpos-color-accent-teal: #0F766E;");
    expect(css).toContain("--wpos-color-surface-frame: #082B28;");
    expect(css).toContain("--wpos-color-accent-teal: #2DD4BF;");
  });

  it("never relies on a partial dark theme", () => {
    const darkBlock = css.slice(css.indexOf('[data-theme="dark"]'));
    for (const path of [
      "color.bg.surface",
      "color.text.primary",
      "color.border.default",
      "color.accent.default",
      "color.focus.ring",
      "color.status.warning.bg",
    ]) {
      expect(darkBlock).toContain(`${tokenVar(path)}:`);
    }
  });

  it("resolves typed token paths and CSS variable names", () => {
    expect(tokenValue("color.light.accent.default")).toBe("#0E6E66");
    expect(tokenValue("color.dark.accent.default")).toBe("#66D6C4");
    expect(tokenValue("size.sidebar")).toBe(248);
    expect(tokenVar("color.accent.onAccent")).toBe("--wpos-color-accent-on-accent");
    expect(tokenVar("motion.duration.fast")).toBe("--wpos-motion-duration-fast");
  });
});

describe("Meja v6 semantic aliases", () => {
  function channel(hex: string, index: number): number {
    const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }

  function luminance(hex: string): number {
    return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
  }

  function contrast(foreground: string, background: string): number {
    const high = Math.max(luminance(foreground), luminance(background));
    const low = Math.min(luminance(foreground), luminance(background));
    return (high + 0.05) / (low + 0.05);
  }

  it("keeps frame text and the v6 accent above WCAG AA", () => {
    const pairs: [string, string, string][] = [
      ["light on-frame", String(tokenValue("color.light.text.onFrame")), String(tokenValue("color.light.surface.frame"))],
      ["light muted-on-frame", String(tokenValue("color.light.text.mutedOnFrame")), String(tokenValue("color.light.surface.frame"))],
      ["dark on-frame", String(tokenValue("color.dark.text.onFrame")), String(tokenValue("color.dark.surface.frame"))],
      ["dark muted-on-frame", String(tokenValue("color.dark.text.mutedOnFrame")), String(tokenValue("color.dark.surface.frame"))],
      ["light teal on sheet", String(tokenValue("color.light.accent.teal")), String(tokenValue("color.light.surface.sheet"))],
      ["light teal on canvas", String(tokenValue("color.light.accent.teal")), String(tokenValue("color.light.surface.canvas"))],
      ["dark teal on sheet", String(tokenValue("color.dark.accent.teal")), String(tokenValue("color.dark.surface.sheet"))],
      ["dark teal on canvas", String(tokenValue("color.dark.accent.teal")), String(tokenValue("color.dark.surface.canvas"))],
      ["light ink on canvas", String(tokenValue("color.light.text.primary")), String(tokenValue("color.light.surface.canvas"))],
      ["dark ink on canvas", String(tokenValue("color.dark.text.primary")), String(tokenValue("color.dark.surface.canvas"))],
    ];
    for (const [label, foreground, background] of pairs) {
      expect(contrast(foreground, background), label).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("adds the v6 type and size roles without a second palette", () => {
    const scale = tokenValue("typography.scale") as Record<string, { size: number; weight: number; lineHeight: number }>;
    expect(scale["title.page"]).toMatchObject({ size: 28, lineHeight: 36 });
    expect(scale["money.hero"]).toMatchObject({ size: 34, weight: 600 });
    expect(scale["product.name"]).toMatchObject({ size: 14, weight: 600 });
    expect(scale["counter.total"]).toMatchObject({ size: 22 });
    expect(tokenValue("size.productTile")).toBe(118);
    expect(tokenValue("size.cartBar")).toBe(68);
    expect(tokenValue("size.saleAction")).toBe(56);
  });
});
