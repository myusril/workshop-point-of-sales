import { cn } from "@/lib/utils";

export type IllustrationName =
  | "login-workshop"
  | "dashboard-welcome"
  | "empty-no-data"
  | "no-results"
  | "empty-cart"
  | "no-outlet"
  | "access-denied"
  | "page-not-found";

const illustrations: Record<IllustrationName, { file: string; width: number; height: number }> = {
  "login-workshop": { file: "login-workshop.svg", width: 523, height: 493 },
  "dashboard-welcome": { file: "dashboard-welcome.svg", width: 943, height: 796 },
  "empty-no-data": { file: "empty-no-data.svg", width: 648, height: 632 },
  "no-results": { file: "no-results-search.svg", width: 649, height: 728 },
  "empty-cart": { file: "empty-cart.svg", width: 896, height: 748 },
  "no-outlet": { file: "no-outlet-store.svg", width: 584, height: 440 },
  "access-denied": { file: "access-denied-security.svg", width: 742, height: 713 },
  "page-not-found": { file: "page-not-found.svg", width: 656, height: 459 },
};

export function Illustration({
  name,
  className,
  decorative = true,
  alt,
}: {
  name: IllustrationName;
  className?: string;
  decorative?: boolean;
  alt?: string;
}) {
  const illustration = illustrations[name];

  return (
    // Static local SVG with explicit intrinsic dimensions; no remote image host.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/illustrations/${illustration.file}`}
      width={illustration.width}
      height={illustration.height}
      loading="lazy"
      decoding="async"
      alt={decorative ? "" : (alt ?? "")}
      className={cn("h-auto max-w-full select-none", className)}
    />
  );
}
