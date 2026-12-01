import type { Metadata } from "next";

import { PageHeader } from "@/components/back-office/page-header";
import { PermissionDenied } from "@/components/auth/PermissionDenied";

export const metadata: Metadata = {
  title: "Akses ditolak — Workshop POS",
};

/**
 * Rendered by `forbidden()` when a direct /outlets URL is opened by a role
 * without `manage_outlets`. The permission check runs in the page before Next
 * streams, so the response status is a real 403.
 */
export default function OutletsForbidden() {
  return (
    <main className="bo-page">
      <PageHeader
        title="Akses ditolak"
        description="Halaman outlet hanya dapat dibuka oleh Pemilik."
      />
      <div className="bo-stack">
        <PermissionDenied
          title="Hanya Pemilik yang dapat mengelola outlet."
          message="Peran Anda tidak dapat melihat, menambah, atau mengubah outlet."
          hint="Minta Pemilik menambah outlet baru atau mengubah status outlet yang sudah ada."
        />
      </div>
    </main>
  );
}
