import { render, screen, type RenderResult } from "@testing-library/react-native";
import { Illustration } from "@/components/app/illustration";
import { illustrationXml, type IllustrationName } from "@/components/app/illustration-assets";
import { EmptyState } from "@/components/app/screen";

function svgProps(view: RenderResult): Record<string, unknown> {
  const node = view.root?.queryAll((instance) => instance.type === "RNSVGSvgView")[0];
  expect(node).toBeDefined();
  return node?.props ?? {};
}

const names: IllustrationName[] = [
  "login-workshop",
  "dashboard-welcome",
  "empty-no-data",
  "no-results",
  "empty-cart",
  "no-outlet",
  "access-denied",
  "page-not-found",
];

describe("unDraw illustration assets", () => {
  it("bundles exactly the eight verified SVGs as inline XML", () => {
    expect(Object.keys(illustrationXml).sort()).toEqual([...names].sort());

    for (const name of names) {
      const xml = illustrationXml[name];
      expect(xml).toMatch(/<svg\b/);
      expect(xml).not.toMatch(/<script\b|<foreignObject\b/i);
      expect(xml).not.toMatch(/\b(?:xlink:)?href\s*=\s*["'](?:https?:)?\/\//i);
      expect(xml).not.toMatch(/<image\b[^>]*\b(?:xlink:)?href\s*=/i);
    }
  });

  it("renders a decorative illustration hidden from assistive technology", async () => {
    const view = await render(<Illustration name="empty-cart" />);
    const props = svgProps(view);

    expect(props.xml).toBe(illustrationXml["empty-cart"]);
    expect(props.accessible).toBe(false);
    expect(props.importantForAccessibility).toBe("no-hide-descendants");
    expect(props.accessibilityLabel).toBeUndefined();
  });

  it("exposes a label only for a meaningful illustration", async () => {
    const view = await render(
      <Illustration name="access-denied" decorative={false} label="Akses ditolak" />,
    );
    const props = svgProps(view);

    expect(props.accessible).toBe(true);
    expect(props.accessibilityRole).toBe("image");
    expect(props.accessibilityLabel).toBe("Akses ditolak");
  });
});

describe("EmptyState illustrations", () => {
  it("defaults to empty-no-data and keeps the message", async () => {
    const view = await render(<EmptyState message="Belum ada data." />);

    expect(screen.getByText("Belum ada data.")).toBeOnTheScreen();
    expect(svgProps(view).xml).toBe(illustrationXml["empty-no-data"]);
  });

  it("renders the selected empty-cart illustration", async () => {
    const view = await render(
      <EmptyState message="Belum ada transaksi." illustration="empty-cart" />,
    );

    expect(screen.getByText("Belum ada transaksi.")).toBeOnTheScreen();
    expect(svgProps(view).xml).toBe(illustrationXml["empty-cart"]);
  });
});
