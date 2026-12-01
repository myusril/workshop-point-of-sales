import { can } from "@workshop-pos/auth";
import type { Metadata } from "next";
import Link from "next/link";

import { resolveActiveOutlet } from "@/components/back-office/active-outlet";
import { NavIcon } from "@/components/back-office/nav-icon";
import { PageHeader } from "@/components/back-office/page-header";
import { ROLE_LABELS } from "@/components/auth/labels";
import {
  getAuthRuntime,
  getPageAuthContext,
  getSessionPayload,
  requirePageAuthContext,
} from "@/lib/auth/server";
import { backOfficeNavItems } from "@/lib/navigation-items";
import {
  DEFAULT_PRODUCT_NAME,
  getBrandingForBusiness,
} from "@/lib/settings-service";

export const dynamic = "force-dynamic";

const TILE_DESCRIPTIONS: Record<string, string> = {
  "/orders": "Catat penjualan, pembayaran, dan riwayat nota servis.",
  "/catalog": "Kelola spare part, jasa, harga, dan stok produk.",
  "/customers": "Cari pelanggan dengan nomor HP yang disamarkan.",
  "/vehicles": "Riwayat servis per nomor polisi dan pelanggan.",
  "/inventory": "Stok masuk, penyesuaian, dan buku besar stok.",
  "/reports": "Penjualan, pembayaran, dan valuasi stok per periode.",
  "/audit": "Tindakan sensitif beserta nilai sebelum dan sesudah.",
  "/users": "Akun staf, peran, dan penugasan outlet.",
  "/outlets": "Lokasi bengkel dan status operasionalnya.",
  "/settings": "Pajak, struk, dan merek produk untuk outlet aktif.",
};

export async function generateMetadata(): Promise<Metadata> {
  const authContext = await getPageAuthContext();
  if (!authContext) return { title: `Beranda — ${DEFAULT_PRODUCT_NAME}` };

  const branding = await getBrandingForBusiness(
    getAuthRuntime().db,
    authContext.user.businessId,
  );
  return { title: `Beranda — ${branding.productName}` };
}

export default async function HomePage() {
  // The guard explains an idle-timeout sign-out (reason=expired) on /login.
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);
  const branding = await getBrandingForBusiness(
    getAuthRuntime().db,
    authContext.user.businessId,
  );
  const roleLabel = ROLE_LABELS[session.user.role];
  const activeOutlet = resolveActiveOutlet(session.outlets, session.session.activeOutletId);
  const seesAllOutlets = session.user.role === "OWNER" || session.user.role === "ADMIN";
  const outletScope = seesAllOutlets
    ? "Semua outlet bisnis"
    : session.outlets.map((outlet) => outlet.name).join(", ") || "Belum ada outlet yang ditugaskan";
  const destinations = backOfficeNavItems(session.user.role).filter((item) => item.href !== "/");
  const canManageUsers = can(session.user.role, "manage_users");
  const canManageOutlets = can(session.user.role, "manage_outlets");

  return (
    <main className="bo-page">
      <PageHeader
        title={branding.productName}
        description={`Masuk sebagai ${session.user.name}, ${roleLabel}${
          activeOutlet ? `, ${activeOutlet.name}` : ""
        }.`}
      />

      <div className="bo-stack">
        <section className="bo-panel" aria-labelledby="home-access-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="home-access-title">
              Akses Anda
            </h2>
          </div>
          <div className="bo-panel__body">
            <dl className="bo-summary bo-summary--facts">
              <div className="bo-summary__item">
                <dt>Peran</dt>
                <dd>{roleLabel}</dd>
              </div>
              <div className="bo-summary__item">
                <dt>Cakupan outlet</dt>
                <dd>{outletScope}</dd>
              </div>
              <div className="bo-summary__item">
                <dt>Outlet aktif</dt>
                <dd>{activeOutlet?.name ?? "Belum dipilih"}</dd>
              </div>
            </dl>

            {activeOutlet ? null : (
              <p className="bo-alert bo-alert--warning bo-alert--spaced" role="status">
                Outlet aktif belum dipilih. Pilih outlet dari kontrol outlet di menu samping sebelum mencatat
                transaksi atau membuka pengaturan outlet.
              </p>
            )}
          </div>
        </section>

        <section className="bo-panel" aria-labelledby="home-work-title">
          <div className="bo-panel__header">
            <h2 className="bo-panel__title" id="home-work-title">
              Menu kerja
            </h2>
            <span className="bo-panel__meta">{destinations.length} tujuan</span>
          </div>
          <div className="bo-panel__body">
            {destinations.length === 0 ? (
              <p className="bo-muted">
                Peran {roleLabel} belum memiliki menu back-office. Hubungi Pemilik bila akses perlu ditambah.
              </p>
            ) : (
              <ul className="bo-tile-grid">
                {destinations.map((item) => (
                  <li key={item.href}>
                    <Link className="bo-tile" href={item.href}>
                      <span className="bo-tile__icon">
                        <NavIcon name={item.icon} />
                      </span>
                      <span className="bo-tile__label">{item.label}</span>
                      <span className="bo-tile__description">
                        {TILE_DESCRIPTIONS[item.href] ?? "Buka halaman ini."}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {canManageUsers || canManageOutlets ? (
              <p className="bo-form-hint bo-form-hint--inline">
                Perubahan akses staf dan outlet dicatat di log audit. Hanya Pemilik yang dapat melakukan
                perubahan tersebut.
              </p>
            ) : (
              <p className="bo-form-hint bo-form-hint--inline">
                Peran {roleLabel} dapat membuka menu di atas sesuai izinnya. Perubahan akses hanya dapat
                dilakukan oleh Pemilik.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
