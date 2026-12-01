import type { Metadata } from "next";

import { PageHeader } from "@/components/back-office/page-header";
import { PermissionDenied } from "@/components/auth/PermissionDenied";

export const metadata: Metadata = {
  title: "Akses ditolak — Workshop POS",
};

/**
 * Rendered by `forbidden()` when a direct /audit URL is opened by a role
 * without `view_audit_log`. The check runs before Next streams, so the
 * response status is a real 403 with the Meja refusal copy.
 */
export default function AuditForbidden() {
  return (
    <main className="bo-page">
      <PageHeader
        title="Akses ditolak"
        description="Halaman log audit hanya dapat dibuka oleh Pemilik."
      />
      <div className="bo-stack">
        <PermissionDenied
          title="Hanya Pemilik yang dapat membaca log audit."
          message="Peran Anda tidak dapat melihat tindakan sensitif, pelakunya, atau nilai sebelum dan sesudah."
          hint="Minta Pemilik meninjau log audit atau menambah akses Anda. Setiap percobaan akses tetap dicatat."
        />
      </div>
    </main>
  );
}
