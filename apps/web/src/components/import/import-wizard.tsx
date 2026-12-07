"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  RotateCcw,
  Upload,
} from "lucide-react";
import {
  IMPORT_MAX_FILE_BYTES,
  importCommitResponseSchema,
  importPreviewResponseSchema,
  type ImportCommitResponse,
  type ImportPreviewResponse,
} from "@workshop/contracts";
import { apiErrorMessage } from "@/lib/api-errors";
import { formatFileSize, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type PreviewData = ImportPreviewResponse["data"];
type CommitData = ImportCommitResponse["data"];
type ApiFailure = { code: string; message: string; details?: unknown };
type Busy = "preview" | "commit" | "report" | null;

function isXlsx(file: File): boolean {
  return /\.xlsx$/i.test(file.name) && file.size <= IMPORT_MAX_FILE_BYTES;
}

async function readFailure(response: Response): Promise<ApiFailure> {
  try {
    const body = (await response.json()) as {
      error?: { code?: string; message?: string; details?: unknown };
    };
    const code = body.error?.code ?? "INTERNAL_ERROR";
    return {
      code,
      message: apiErrorMessage(code, body.error?.message),
      details: body.error?.details,
    };
  } catch {
    return { code: "INTERNAL_ERROR", message: messages.errors.internal };
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function IssueTable({
  issues,
  severityLabel,
}: {
  issues: PreviewData["errors"];
  severityLabel: string;
}) {
  if (issues.length === 0) return null;
  return (
    <Table>
      <TableCaption>{messages.import.issueTable.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{messages.import.issueTable.sheet}</TableHead>
          <TableHead className="text-right">{messages.import.issueTable.row}</TableHead>
          <TableHead>{messages.import.issueTable.column}</TableHead>
          <TableHead>{messages.import.issueTable.severity}</TableHead>
          <TableHead>{messages.import.issueTable.code}</TableHead>
          <TableHead>{messages.import.issueTable.message}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {issues.map((issue, index) => (
          <TableRow key={`${issue.sheet}-${issue.row}-${issue.column}-${issue.code}-${index}`}>
            <TableCell>{issue.sheet}</TableCell>
            <TableCell className="text-right tabular-nums">{issue.row}</TableCell>
            <TableCell className="text-muted-foreground">
              {issue.column || messages.common.notAvailable}
            </TableCell>
            <TableCell>
              <Badge variant={issue.severity === "error" ? "outline" : "secondary"}>
                {severityLabel}
              </Badge>
            </TableCell>
            <TableCell className="font-mono text-xs">{issue.code}</TableCell>
            <TableCell>{issue.message}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ImportWizard({
  outletId,
  outletName,
  isOwner,
}: {
  outletId: string;
  outletName: string;
  isOwner: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [result, setResult] = useState<CommitData | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  function resetFlow() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setFailure(null);
    setBusy(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFailure(null);
    setPreview(null);
    setResult(null);
    if (!selected) {
      setFile(null);
      return;
    }
    if (!isXlsx(selected)) {
      setFile(null);
      event.target.value = "";
      setFailure({ code: "IMPORT_FILE_INVALID", message: messages.import.fileInvalid });
      return;
    }
    setFile(selected);
  }

  async function runPreview() {
    if (!file) {
      setFailure({ code: "IMPORT_FILE_INVALID", message: messages.import.previewRequired });
      return;
    }
    setBusy("preview");
    setFailure(null);
    setPreview(null);
    setResult(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/v1/outlets/${outletId}/imports/preview`, {
        method: "POST",
        body,
      });
      if (!response.ok) {
        setFailure(await readFailure(response));
        return;
      }
      const parsed = importPreviewResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        setFailure({ code: "INTERNAL_ERROR", message: messages.import.previewFailed });
        return;
      }
      setPreview(parsed.data.data);
    } catch {
      setFailure({ code: "INTERNAL_ERROR", message: messages.import.previewFailed });
    } finally {
      setBusy(null);
    }
  }

  async function runCommit() {
    if (!file || !preview || !preview.canCommit) return;
    setBusy("commit");
    setFailure(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/v1/outlets/${outletId}/imports/commit`, {
        method: "POST",
        body,
      });
      if (!response.ok) {
        setFailure(await readFailure(response));
        return;
      }
      const parsed = importCommitResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        setFailure({ code: "INTERNAL_ERROR", message: messages.import.commitFailed });
        return;
      }
      setResult(parsed.data.data);
      setPreview(null);
    } catch {
      setFailure({ code: "INTERNAL_ERROR", message: messages.import.commitFailed });
    } finally {
      setBusy(null);
    }
  }

  async function downloadReport() {
    if (!file) return;
    setBusy("report");
    setFailure(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/v1/outlets/${outletId}/imports/error-report`, {
        method: "POST",
        body,
      });
      if (!response.ok) {
        setFailure(await readFailure(response));
        return;
      }
      downloadBlob(await response.blob(), "laporan-impor-workshop-pos.xlsx");
    } catch {
      setFailure({ code: "INTERNAL_ERROR", message: messages.import.errorReportFailed });
    } finally {
      setBusy(null);
    }
  }

  const issues = preview ? [...preview.errors, ...preview.warnings] : [];
  const hasErrors = Boolean(preview && (preview.errors.length > 0 || !preview.canCommit));
  const canCommit = Boolean(preview?.canCommit && !hasErrors && busy === null && file);

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap gap-2 text-xs font-medium text-muted-foreground">
        {Object.values(messages.import.steps).map((step, index) => (
          <li
            key={step}
            className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1"
          >
            <span className="grid size-5 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{messages.import.templateTitle}</CardTitle>
            <CardDescription>{messages.import.templateDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild variant="outline">
              <a href="/api/v1/imports/template" download>
                <Download className="size-4" aria-hidden />
                {messages.import.downloadTemplate}
              </a>
            </Button>
            <p className="text-xs text-muted-foreground">{messages.import.templateSheets}</p>
            <p className="text-xs text-muted-foreground">{messages.import.templateLimits}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{messages.import.fileTitle}</CardTitle>
            <CardDescription>{messages.import.fileDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label
              htmlFor="import-file"
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 px-4 py-8 text-center transition-colors hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring"
            >
              <Upload className="size-5 text-muted-foreground" aria-hidden />
              <span className="text-sm font-medium">{messages.import.chooseFile}</span>
              <span className="text-xs text-muted-foreground">{messages.import.fileHint}</span>
              <Input
                ref={inputRef}
                id="import-file"
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={onFileChange}
              />
            </label>
            {file ? (
              <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
                <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate" title={file.name}>
                  {file.name}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {formatFileSize(file.size)}
                </span>
              </div>
            ) : null}
            {!isOwner ? (
              <StatusAlert tone="warning" title={messages.import.adminSparepartTitle}>
                {messages.import.adminSparepartDescription}
              </StatusAlert>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {failure ? <StatusAlert tone="error">{failure.message}</StatusAlert> : null}

      {!result ? (
        <Card>
          <CardHeader>
            <CardTitle>{messages.import.previewTitle}</CardTitle>
            <CardDescription>
              {messages.import.previewDescription} · {outletName}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={runPreview} disabled={!file || busy !== null}>
                {busy === "preview" ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" aria-hidden />
                    {messages.import.previewing}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-4" aria-hidden />
                    {messages.import.previewButton}
                  </>
                )}
              </Button>
              {file ? (
                <Button type="button" variant="ghost" onClick={resetFlow} disabled={busy !== null}>
                  <RotateCcw className="size-4" aria-hidden />
                  {messages.import.removeFile}
                </Button>
              ) : null}
            </div>

            {preview ? (
              <div className="space-y-5">
                <div className="grid gap-2 sm:grid-cols-3">
                  {Object.entries(preview.totals).map(([key, value]) => (
                    <div key={key} className="rounded-lg border bg-muted/30 px-3 py-2">
                      <p className="text-xs text-muted-foreground">
                        {messages.import.totals[key as keyof typeof messages.import.totals]}
                      </p>
                      <p className="mt-0.5 text-lg font-semibold tabular-nums">
                        {formatNumber(value)}
                      </p>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold">{messages.import.totalsTitle}</h3>
                  <Table>
                    <TableCaption>{messages.import.sheetsCaption}</TableCaption>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{messages.import.sheets.sheet}</TableHead>
                        <TableHead className="text-right">
                          {messages.import.sheets.totalRows}
                        </TableHead>
                        <TableHead className="text-right">
                          {messages.import.sheets.validRows}
                        </TableHead>
                        <TableHead className="text-right">
                          {messages.import.sheets.errorRows}
                        </TableHead>
                        <TableHead className="text-right">
                          {messages.import.sheets.warningRows}
                        </TableHead>
                        <TableHead className="text-right">
                          {messages.import.sheets.skippedRows}
                        </TableHead>
                        <TableHead className="text-right">
                          {messages.import.sheets.createRows}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.sheets.map((sheet) => (
                        <TableRow key={sheet.sheet}>
                          <TableCell className="font-medium">{sheet.sheet}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sheet.totalRows}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sheet.validRows}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-destructive-text">
                            {sheet.errorRows}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sheet.warningRows}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sheet.skippedRows}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {sheet.createRows}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {issues.length === 0 ? (
                  <StatusAlert tone="success">{messages.import.noIssues}</StatusAlert>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-semibold">{messages.import.issuesTitle}</h3>
                        <p className="text-xs text-muted-foreground">
                          {messages.import.issuesDescription}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={downloadReport}
                        disabled={busy !== null}
                      >
                        {busy === "report" ? (
                          <>
                            <LoaderCircle className="size-4 animate-spin" aria-hidden />
                            {messages.import.errorReportPending}
                          </>
                        ) : (
                          <>
                            <Download className="size-4" aria-hidden />
                            {messages.import.errorReport}
                          </>
                        )}
                      </Button>
                    </div>
                    {preview.truncated ? (
                      <StatusAlert tone="warning">{messages.import.truncated}</StatusAlert>
                    ) : null}
                    <IssueTable
                      issues={preview.errors.slice(0, 100)}
                      severityLabel={messages.import.severity.error}
                    />
                    <IssueTable
                      issues={preview.warnings.slice(0, 100)}
                      severityLabel={messages.import.severity.warning}
                    />
                  </div>
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {!result ? (
        <Card>
          <CardHeader>
            <CardTitle>{messages.import.commitTitle}</CardTitle>
            <CardDescription>{messages.import.commitDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {hasErrors ? (
              <StatusAlert tone="warning">
                <span className="flex items-center gap-2">
                  <CircleAlert className="size-4 shrink-0" aria-hidden />
                  {messages.import.commitBlocked}
                </span>
              </StatusAlert>
            ) : null}
            <Button type="button" onClick={runCommit} disabled={!canCommit}>
              {busy === "commit" ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                  {messages.import.committing}
                </>
              ) : (
                <>
                  <Upload className="size-4" aria-hidden />
                  {messages.import.commitButton}
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {result ? (
        <Card>
          <CardHeader>
            <CardTitle>{messages.import.resultTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <StatusAlert tone="success">{messages.import.resultDescription}</StatusAlert>
            <Table>
              <TableCaption>{messages.import.jobsCaption}</TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead>{messages.import.jobs.type}</TableHead>
                  <TableHead>{messages.import.jobs.status}</TableHead>
                  <TableHead className="text-right">{messages.import.jobs.totalRows}</TableHead>
                  <TableHead className="text-right">{messages.import.jobs.succeededRows}</TableHead>
                  <TableHead className="text-right">{messages.import.jobs.failedRows}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.jobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell className="font-medium">
                      {messages.import.jobTypes[job.type]}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {messages.import.jobStatus[
                        job.status as keyof typeof messages.import.jobStatus
                      ] ?? job.status}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{job.totalRows}</TableCell>
                    <TableCell className="text-right tabular-nums">{job.succeededRows}</TableCell>
                    <TableCell className="text-right tabular-nums">{job.failedRows}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="grid gap-2 sm:grid-cols-3">
              {Object.entries(result.totals).map(([key, value]) => (
                <div key={key} className="rounded-lg border bg-muted/30 px-3 py-2">
                  <p className="text-xs text-muted-foreground">
                    {messages.import.resultTotals[key as keyof typeof messages.import.resultTotals]}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">{formatNumber(value)}</p>
                </div>
              ))}
            </div>

            <Button type="button" variant="outline" onClick={resetFlow}>
              <RotateCcw className="size-4" aria-hidden />
              {messages.import.startOver}
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
