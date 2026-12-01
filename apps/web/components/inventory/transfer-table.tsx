"use client";

import type { StockTransfer } from "@workshop-pos/contracts";
import Link from "next/link";
import type { ReactNode } from "react";

import { DataTable, type DataTableColumn } from "@/components/back-office/data-table";
import { formatStockQuantity, formatWibDateTime } from "@/lib/format";

const TRANSFER_COLUMNS: DataTableColumn<StockTransfer>[] = [
  {
    id: "createdAt",
    header: "Waktu",
    className: "bo-nowrap",
    cell: (transfer) => (
      <span className="bo-nowrap">{formatWibDateTime(transfer.createdAt)}</span>
    ),
  },
  {
    id: "code",
    header: "Referensi",
    mobilePrimary: true,
    cell: (transfer) => (
      <Link
        className="bo-cell-mono bo-link-inline"
        href={`/inventory/transfers/${transfer.id}`}
      >
        {transfer.code}
      </Link>
    ),
  },
  {
    id: "source",
    header: "Dari outlet",
    cell: (transfer) => (
      <div className="bo-cell-name">
        <span className="bo-cell-name__primary">{transfer.source.outletName}</span>
        <span className="bo-cell-sub bo-cell-wrap">
          {transfer.source.productName} · {transfer.source.sku}
        </span>
      </div>
    ),
  },
  {
    id: "destination",
    header: "Ke outlet",
    cell: (transfer) => (
      <div className="bo-cell-name">
        <span className="bo-cell-name__primary">
          {transfer.destination.outletName}
        </span>
        <span className="bo-cell-sub bo-cell-wrap">
          {transfer.destination.productName} · {transfer.destination.sku}
        </span>
      </div>
    ),
  },
  {
    id: "quantity",
    header: "Jumlah",
    numeric: true,
    cell: (transfer) => (
      <span className="bo-nowrap">
        {formatStockQuantity(transfer.quantity)} {transfer.source.unit}
      </span>
    ),
  },
  {
    id: "actor",
    header: "Pelaku",
    className: "bo-cell-actor",
    cell: (transfer) => (
      <span className="bo-cell-wrap">{transfer.actorName}</span>
    ),
  },
  {
    id: "reason",
    header: "Alasan",
    className: "bo-cell-reason",
    cell: (transfer) => (
      <span className="bo-cell-wrap">{transfer.reason}</span>
    ),
  },
];

interface TransferTableProps {
  transfers: StockTransfer[];
  empty?: ReactNode;
}

/** Ruled transfer list. Both outlets are always named; no combined total. */
export function TransferTable({ transfers, empty }: TransferTableProps) {
  return (
    <DataTable
      caption="Daftar transfer stok antar-outlet"
      columns={TRANSFER_COLUMNS}
      data={transfers}
      getRowKey={(transfer) => transfer.id}
      empty={empty}
    />
  );
}
