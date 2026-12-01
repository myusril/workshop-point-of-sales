import { AuthError, can, listOutlets, type AuthContext } from "@workshop-pos/auth";
import type { Outlet } from "@workshop-pos/contracts";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/back-office/page-header";
import { PageSkeleton } from "@/components/back-office/PageSkeleton";
import { EmptyState, ErrorState } from "@/components/back-office/state-block";
import { buttonVariants } from "@/components/ui/button";
import { getAuthRuntime, getSessionPayload, requirePageAuthContext } from "@/lib/auth/server";

import { OutletCreateForm } from "./outlet-create-form";
import { OutletsTable } from "./outlets-table";

export const metadata: Metadata = {
  title: "Outlet — Workshop POS",
};

export const dynamic = "force-dynamic";

export default async function OutletsPage() {
  // The guard explains an idle-timeout sign-out (reason=expired) on /login.
  const authContext = await requirePageAuthContext();
  const session = await getSessionPayload(authContext);

  // A direct URL outside the role's permissions renders forbidden.tsx in this
  // segment with an HTTP 403 status, never a 200 page that only looks denied.
  // Nothing below may stream before this check runs.
  if (!can(session.user.role, "manage_outlets")) forbidden();

  return (
    <main className="bo-page">
      <PageHeader
        title="Outlet"
        description="Kelola outlet bengkel. Penugasan staf dan transaksi mengikuti outlet yang aktif."
      />

      <div className="bo-stack">
        {/* Suspense sits after the permission check: a denied role still gets
            a real 403 instead of a streamed 200. */}
        <Suspense fallback={<PageSkeleton label="Memuat outlet…" testId="outlets-loading" />}>
          <OutletsData authContext={authContext} />
        </Suspense>
      </div>
    </main>
  );
}

async function OutletsData({ authContext }: { authContext: AuthContext }) {
  let outlets: Outlet[] | null = null;
  let loadError: string | null = null;

  try {
    outlets = (await listOutlets(getAuthRuntime().db, authContext)).items;
  } catch (error) {
    loadError =
      error instanceof AuthError
        ? error.message
        : "Data outlet gagal dimuat. Periksa koneksi, lalu coba lagi.";
  }

  if (loadError || !outlets) {
    return (
      <section className="bo-panel" aria-labelledby="outlets-error-title">
        <div className="bo-panel__header">
          <h2 className="bo-panel__title" id="outlets-error-title">
            Daftar outlet
          </h2>
        </div>
        <div className="bo-panel__body">
          <ErrorState
            title="Data outlet gagal dimuat."
            actions={
              <Link className={buttonVariants({ variant: "secondary" })} href="/outlets">
                Coba lagi
              </Link>
            }
          >
            {loadError ?? "Data outlet gagal dimuat."} Daftar outlet tidak ditampilkan agar tidak
            menyesatkan, dan tidak ada data yang berubah.
          </ErrorState>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="bo-panel" aria-labelledby="outlets-list-title">
        <div className="bo-panel__header">
          <h2 className="bo-panel__title" id="outlets-list-title">
            Daftar outlet
          </h2>
          <span className="bo-panel__meta">{outlets.length} outlet</span>
        </div>

        {outlets.length === 0 ? (
          <div className="bo-panel__body">
            <EmptyState
              title="Belum ada outlet."
              actions={
                <Link className={buttonVariants({ variant: "primary" })} href="#tambah-outlet">
                  Buat outlet
                </Link>
              }
            >
              Buat outlet pertama untuk menugaskan staf dan mencatat penjualan per lokasi.
            </EmptyState>
          </div>
        ) : (
          <OutletsTable outlets={outlets} />
        )}
      </section>

      <OutletCreateForm outletCount={outlets.length} />
    </>
  );
}
