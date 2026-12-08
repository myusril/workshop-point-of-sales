import { SvgXml } from "react-native-svg";
import { Box } from "@/components/ui/box";
import { illustrationXml, type IllustrationName } from "./illustration-assets";

export type { IllustrationName };

/**
 * Vendored unDraw illustration rendered from the generated inline XML.
 * Decorative by default: hidden from assistive technology because adjacent
 * copy carries the meaning. Pass `decorative={false}` plus `label` only when
 * the image itself communicates information.
 */
export function Illustration({
  name,
  width = 160,
  height = 120,
  decorative = true,
  label,
  className,
}: {
  name: IllustrationName;
  width?: number;
  height?: number;
  decorative?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <Box className={className ?? "items-center"}>
      <SvgXml
        xml={illustrationXml[name]}
        width={width}
        height={height}
        accessible={!decorative}
        accessibilityRole={decorative ? undefined : "image"}
        accessibilityLabel={decorative ? undefined : label}
        accessibilityElementsHidden={decorative}
        importantForAccessibility={decorative ? "no-hide-descendants" : "yes"}
      />
    </Box>
  );
}
