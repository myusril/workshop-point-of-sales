import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  Package,
  ScrollText,
  Settings,
  Store,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { BackOfficeNavIcon } from "@/lib/navigation";

/**
 * One icon vocabulary for every surface that lists a destination: the shell
 * sidebar, the off-canvas drawer, and the Beranda workbench tiles. Lucide only,
 * 1.75 stroke, sized by the consuming component.
 */
export const NAV_ICONS: Record<BackOfficeNavIcon, LucideIcon> = {
  home: LayoutDashboard,
  catalog: Package,
  inventory: Boxes,
  users: Users,
  outlets: Store,
  reports: BarChart3,
  audit: ScrollText,
  settings: Settings,
};

interface NavIconProps {
  name: BackOfficeNavIcon;
  className?: string;
}

export function NavIcon({ name, className }: NavIconProps) {
  const Icon = NAV_ICONS[name];
  return <Icon aria-hidden="true" className={className} />;
}
