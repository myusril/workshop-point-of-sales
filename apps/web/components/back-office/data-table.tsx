"use client";

import { tableFeatures, useTable, type ColumnDef, type RowData } from "@tanstack/react-table";
import { useMemo, type ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/** One rendered column. Cell renderers stay in the feature module. */
export interface DataTableColumn<TRow> {
  id: string;
  header: ReactNode;
  cell: (row: TRow) => ReactNode;
  /** Omit for non-sortable columns. */
  ariaSort?: "ascending" | "descending" | "none";
  numeric?: boolean;
  /** Pin the cell at the right edge (row actions). */
  sticky?: boolean;
  /**
   * Plain label for the stacked record below 768 px. Required when `header`
   * is a node (for example a sort link) instead of text.
   */
  mobileLabel?: string;
  /** Lead the stacked record with this cell (defaults to the first column). */
  mobilePrimary?: boolean;
  className?: string;
}

interface DataTableProps<TRow> {
  /** Accessible caption; rendered visually hidden. */
  caption: string;
  columns: DataTableColumn<TRow>[];
  data: TRow[];
  getRowKey: (row: TRow) => string;
  /** Rendered below the header when there are no rows. */
  empty?: ReactNode;
  /** Extra class names for the table element (for example the orders variant). */
  tableClassName?: string;
  /** Extra class names for the header row (for example a dark orders header). */
  headerClassName?: string;
  /**
   * Render the below-768 stacked records. Features that already own a
   * purpose-built mobile list pass `false` so no duplicate list is mounted.
   */
  stacked?: boolean;
}

const features = tableFeatures({});

function labelFor<TRow>(column: DataTableColumn<TRow>): string {
  if (column.mobileLabel) return column.mobileLabel;
  if (typeof column.header === "string") return column.header;
  return column.id;
}

/**
 * Ruled data table built on TanStack Table (§6.7): `<caption>`, `scope="col"`
 * headers, `aria-sort` on sortable columns, 44 px rows, and an internal
 * horizontal scroll container so the page itself never overflows.
 *
 * Below 768 px the same rows render as stacked label/value records (§6.7):
 * the identity cell leads, every other column becomes a labelled field, and
 * row actions sit at the end. The table and the record list are separate DOM
 * branches because changing table display roles breaks table semantics in
 * assistive technology.
 */
export function DataTable<TRow extends RowData>({
  caption,
  columns,
  data,
  getRowKey,
  empty,
  tableClassName,
  headerClassName,
  stacked = true,
}: DataTableProps<TRow>) {
  const tableColumns = useMemo(
    () =>
      columns.map(
        (column): ColumnDef<typeof features, TRow> => ({
          id: column.id,
          accessorFn: (row) => row,
          header: () => column.header,
          cell: (context) => column.cell(context.row.original as TRow),
        }),
      ),
    [columns],
  );

  const table = useTable({ features, columns: tableColumns, data });
  const columnById = new Map(columns.map((column) => [column.id, column]));

  const primaryIndex = Math.max(
    0,
    columns.findIndex((column) => column.mobilePrimary === true),
  );
  const identityColumn = columns[primaryIndex];
  const actionColumns = columns.filter((column) => column.sticky);
  const fieldColumns = columns.filter(
    (column) => column !== identityColumn && !column.sticky,
  );

  return (
    <>
      <div className="bo-table-view">
        <Table containerLabel={caption} className={tableClassName}>
          <TableCaption>{caption}</TableCaption>
          <TableHeader className={headerClassName}>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => {
                  const column = columnById.get(header.column.id);
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={column?.ariaSort}
                      className={[
                        column?.numeric ? "bo-cell-num" : "",
                        column?.sticky ? "bo-cell-sticky" : "",
                        column?.className ?? "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={getRowKey(row.original)}>
                {row.getAllCells().map((cell) => {
                  const column = columnById.get(cell.column.id);
                  return (
                    <TableCell
                      key={cell.id}
                      className={[
                        column?.numeric ? "bo-cell-num" : "",
                        column?.sticky ? "bo-cell-sticky" : "",
                        column?.className ?? "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {stacked && data.length > 0 ? (
        <ul className="bo-records" aria-label={caption}>
          {table.getRowModel().rows.map((row) => {
            const cells = row.getAllCells();
            const record = (columnId: string) => {
              const cell = cells.find((candidate) => candidate.column.id === columnId);
              return cell ? <table.FlexRender cell={cell} /> : null;
            };
            return (
              <li className="bo-record" key={getRowKey(row.original)}>
                {identityColumn ? (
                  <div className="bo-record__identity">{record(identityColumn.id)}</div>
                ) : null}
                {fieldColumns.length > 0 ? (
                  <dl className="bo-record__fields">
                    {fieldColumns.map((column) => {
                      const label = labelFor(column);
                      return (
                        <div className="bo-record__field" key={column.id}>
                          <dt className="bo-record__label">{label}</dt>
                          <dd
                            className={[
                              "bo-record__value",
                              column.numeric ? "bo-record__value--numeric" : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {record(column.id)}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                ) : null}
                {actionColumns.length > 0 ? (
                  <div className="bo-record__actions">
                    {actionColumns.map((column) => (
                      <div key={column.id}>{record(column.id)}</div>
                    ))}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {data.length === 0 && empty ? empty : null}
    </>
  );
}
