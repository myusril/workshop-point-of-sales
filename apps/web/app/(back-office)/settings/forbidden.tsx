import type { Metadata } from "next";

import { PageHeader } from "@/components/back-office/page-header";
import { PermissionDenied } from "@/components/auth/PermissionDenied";

export const metadata: Metadata = {
  title: "Akses ditolak — Workshop POS",
};

/**
 * Rendered by `forbidden()` when a direct /settings URL is opened by a role
 * without `manage_settings`. The check runs before Next streams, so the
 * response status is a real 403 with the Meja refusal copy.
 */
export default function SettingsForbidden() {
  return (
    <main className="bo-page">
      <PageHeader
        title="Akses ditolak"
        description="Halaman pengaturan hanya dapat dibuka oleh Pemilik."
      />
      <div className="bo-stack">
        <PermissionDenied
          title="Hanya Pemilik yang dapat mengubah pengaturan."
          message="Peran Anda tidak dapat mengubah pajak, struk, batas diskon, sesi, atau merek produk."
          hint="Minta Pemilik mengubah pengaturan outlet. Setiap perubahan dicatat di log audit."
        />
      </div>
    </main>
  );
}
