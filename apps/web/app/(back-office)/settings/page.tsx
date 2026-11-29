import { can, type AuthContext } from "@workshop-pos/auth";
import type {
  Branding,
  OutletSettings,
  OutletSummary,
} from "@workshop-pos/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";

import {
  OutletUnavailableState,
  resolveActiveOutlet,
} from "@/components/back-office/active-outlet";
import { PageHeader } from "@/components/back-office/page-header";
import { ErrorState } from "@/components/back-office/state-block";
import { BrandingForm } from "@/components/settings/branding-form";
import { SettingsForm } from "@/components/settings/settings-form";
import { buttonVariants } from "@/components/ui/button";
import {
  getAuthRuntime,
  getSessionPayload,
  requirePageAuthContext,
} from "@/lib/auth/server";
import { getBranding, getOutletSettings } from "@/lib/settings-service";

export const metadata: Metadata = {
  title: "Pengaturan — Workshop POS",
};

export const dynamic = "force-dynamic";

type LoadedSettings =
  | {
      ok: true;
      outlet: OutletSummary | null;
      settings: OutletSettings | null;
      branding: Branding | null;
    }
  | { ok: false };

/**
 * Settings belong to the server-resolved active outlet only. A null or
 * unassigned active outlet renders the explicit unavailable state instead of
 * showing the first assigned outlet's tax, receipt, or branding values.
 */
async function loadSettings(context: AuthContext): Promise<LoadedSettings> {
  const outlet = resolveActiveOutlet(context.outlets, context.activeOutletId);
  if (!outlet) {
    return { ok: true, outlet: null, settings: null, branding: null };
  }

  const db = getAuthRuntime().db;
  try {
    const [settings, branding] = await Promise.all([
      getOutletSettings(db, context, outlet.id),
      getBranding(db, context),
    ]);
    return { ok: true, outlet, settings, branding };
  } catch {
    return { ok: false };
  }
}

export default async function SettingsPage() {
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);
  if (!can(session.user.role, "manage_settings")) forbidden();

  const result = await loadSettings(authContext);

  if (!result.ok) {
    return (
      <main className="bo-page">
        <PageHeader title="Pengaturan" />
        <ErrorState
          title="Pengaturan gagal dimuat."
          actions={
            <Link className={buttonVariants({ variant: "secondary" })} href="/settings">
              Coba lagi
            </Link>
          }
        >
          Periksa koneksi, lalu coba lagi. Nilai yang gagal dimuat tidak ditampilkan agar tidak menyesatkan.
        </ErrorState>
      </main>
    );
  }

  if (!result.outlet || !result.settings || !result.branding) {
    return (
      <main className="bo-page">
        <PageHeader title="Pengaturan" />
        <OutletUnavailableState>
          <p>
            Pengaturan dibaca untuk outlet aktif saja. Pilih outlet dari kontrol outlet di menu
            samping; nilai pajak, struk, dan merek tidak ditampilkan sampai outlet dipilih.
          </p>
        </OutletUnavailableState>
      </main>
    );
  }

  return (
    <main className="bo-page">
      <PageHeader
        title="Pengaturan"
        description={`Pengaturan ${result.outlet.name}. Setiap perubahan dicatat di log audit dan tidak mengubah transaksi yang sudah ada.`}
      />

      <div className="bo-stack">
        <SettingsForm key={result.outlet.id} settings={result.settings} />
        <BrandingForm branding={result.branding} />
      </div>
    </main>
  );
}
