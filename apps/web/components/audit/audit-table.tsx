"use client";

import type { AuditEntry } from "@workshop-pos/contracts";
import Link from "next/link";

import { auditActionLabel } from "@/components/audit/audit-labels";
import { DataTable, type DataTableColumn } from "@/components/back-office/data-table";
import { EmptyState } from "@/components/back-office/state-block";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatWibDateTime } from "@/lib/format";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function displayValue(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function DiffTable({ entry }: { entry: AuditEntry }) {
  const before = asRecord(entry.before);
  const after = asRecord(entry.after);

  if (!before && !after) {
    return (
      <p className="bo-muted">
        {entry.before === null && entry.after === null
          ? "Aksi ini tidak menyimpan nilai sebelum/sesudah."
          : `Sebelum: ${displayValue(entry.before)} · Sesudah: ${displayValue(entry.after)}`}
      </p>
    );
  }

  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].sort();

  return (
    <Table containerLabel={`Perubahan untuk ${entry.action}`}>
      <TableCaption>Nilai sebelum dan sesudah untuk aksi ini.</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead scope="col">Field</TableHead>
          <TableHead scope="col">Sebelum</TableHead>
          <TableHead scope="col">Sesudah</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {keys.map((key) => (
          <TableRow key={key}>
            <TableCell>{key}</TableCell>
            <TableCell>{displayValue(before?.[key])}</TableCell>
            <TableCell>{displayValue(after?.[key])}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const AUDIT_COLUMNS: DataTableColumn<AuditEntry>[] = [
  {
    id: "action",
    header: "Aksi",
    mobilePrimary: true,
    cell: (entry) => (
      <div className="bo-cell-name">
        <span className="bo-cell-name__primary">{auditActionLabel(entry.action)}</span>
        <span className="bo-cell-sub bo-cell-mono">{entry.action}</span>
      </div>
    ),
  },
  {
    id: "createdAt",
    header: "Waktu",
    cell: (entry) => (
      <time className="bo-nowrap" dateTime={entry.createdAt}>
        {formatWibDateTime(entry.createdAt)}
      </time>
    ),
  },
  {
    id: "actor",
    header: "Pelaku",
    className: "bo-cell-actor",
    cell: (entry) => <span className="bo-cell-wrap">{entry.actorName ?? entry.actorId ?? "Sistem"}</span>,
  },
  {
    id: "target",
    header: "Target",
    cell: (entry) => (
      <span className="bo-cell-wrap">
        {entry.entityType} · <span className="bo-cell-mono">{entry.entityId}</span>
      </span>
    ),
  },
  {
    id: "outlet",
    header: "Outlet",
    cell: (entry) => <span className="bo-cell-wrap">{entry.outletName ?? "—"}</span>,
  },
  {
    id: "reason",
    header: "Alasan",
    className: "bo-cell-reason",
    cell: (entry) => <span className="bo-cell-wrap">{entry.reason ?? "—"}</span>,
  },
  {
    id: "changes",
    header: "Perubahan",
    cell: (entry) => (
      <details>
        <summary className="bo-disclosure cursor-pointer text-accent-ink">Lihat perubahan</summary>
        <DiffTable entry={entry} />
      </details>
    ),
  },
];

export function AuditTable({ items }: { items: readonly AuditEntry[] }) {
  return (
    <DataTable
      caption="Log audit tindakan sensitif, terbaru lebih dulu"
      columns={AUDIT_COLUMNS}
      data={[...items]}
      getRowKey={(entry) => entry.id}
      empty={
        <div className="bo-panel__body">
          <EmptyState
            title="Tidak ada entri audit untuk filter ini."
            actions={
              <Link className="bo-back-link" href="/audit">
                Hapus semua filter
              </Link>
            }
          >
            Log audit berhasil dibaca tetapi tidak ada tindakan yang cocok. Perluas rentang tanggal atau
            hapus filter.
          </EmptyState>
        </div>
      }
    />
  );
}
