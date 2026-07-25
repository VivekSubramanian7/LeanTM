"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  parseCalendarPreview,
  importCalendarTasks,
  type ImportPreviewRow,
} from "@/lib/actions/import-calendar";
import {
  isValidDueDate,
  matchClientByName,
} from "@/lib/utils/content-calendar";
import type { Client, Profile, TaskState } from "@/lib/types/database";
import type { WorkflowWithSteps } from "@/lib/data/org-lookups";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

function ClientBadge({
  name,
  clients,
}: {
  name: string;
  clients: Client[];
}) {
  const existing = matchClientByName(name, clients);
  if (existing) {
    return (
      <span className="inline-flex rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
        Existing client
      </span>
    );
  }
  return (
    <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
      Will create client{name.trim() ? `: ${name.trim()}` : ""}
    </span>
  );
}

export function ImportCalendarDialog({
  states,
  assignables,
  clients,
  workflows,
}: {
  states: TaskState[];
  assignables: Profile[];
  clients: Client[];
  workflows: WorkflowWithSteps[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"upload" | "preview">("upload");
  const [rows, setRows] = useState<ImportPreviewRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [bulkAssignee, setBulkAssignee] = useState("__leave__");
  const [bulkWorkflow, setBulkWorkflow] = useState("__leave__");
  const [bulkState, setBulkState] = useState("__leave__");

  const includedRows = useMemo(
    () => rows.filter((r) => r.included),
    [rows]
  );
  const includedCount = includedRows.length;

  const selectedErrorCount = useMemo(
    () =>
      includedRows.filter(
        (r) =>
          !isValidDueDate(r.dueDate) ||
          !r.title.trim() ||
          !r.clientName.trim()
      ).length,
    [includedRows]
  );
  const selectedValidCount = includedCount - selectedErrorCount;

  const headerClient = rows[0]?.clientName ?? "";
  const anyWillCreate = useMemo(() => {
    const names = new Set(
      includedRows.map((r) => r.clientName.trim().toLowerCase()).filter(Boolean)
    );
    for (const n of names) {
      if (!matchClientByName(n, clients)) return true;
    }
    return false;
  }, [includedRows, clients]);

  function reset() {
    setStep("upload");
    setRows([]);
    setParseErrors([]);
    setError(null);
    setPending(false);
    setBulkAssignee("__leave__");
    setBulkWorkflow("__leave__");
    setBulkState("__leave__");
  }

  function updateRow(key: string, patch: Partial<ImportPreviewRow>) {
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, ...patch } : r))
    );
  }

  function applyBulk() {
    setRows((prev) =>
      prev.map((r) => {
        if (!r.included) return r;
        return {
          ...r,
          ...(bulkAssignee !== "__leave__"
            ? { assigneeId: bulkAssignee }
            : {}),
          ...(bulkWorkflow !== "__leave__"
            ? {
                workflowId:
                  bulkWorkflow === "__none__" ? "" : bulkWorkflow,
              }
            : {}),
          ...(bulkState !== "__leave__" ? { stateId: bulkState } : {}),
        };
      })
    );
  }

  async function onUpload(file: File | null) {
    if (!file) return;
    setPending(true);
    setError(null);
    const fd = new FormData();
    fd.set("file", file);
    const res = await parseCalendarPreview(fd);
    setPending(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setRows(res.rows ?? []);
    setParseErrors(res.parseErrors ?? []);
    setStep("preview");
  }

  async function onAccept() {
    if (selectedValidCount === 0) {
      setError(
        "Selected rows have errors. Fix the highlighted fields, then try again."
      );
      return;
    }
    setPending(true);
    setError(null);
    const res = await importCalendarTasks({ rows });
    setPending(false);

    const createdKeys = new Set(res.createdKeys ?? []);
    if (createdKeys.size > 0) {
      // Drop imported rows; keep the rest so the user can fix errors in preview.
      setRows((prev) => prev.filter((r) => !createdKeys.has(r.key)));
      router.refresh();
    }

    if (res.rowErrors && res.rowErrors.length > 0) {
      setError(
        res.created
          ? `Imported ${res.created}. Fix the remaining highlighted rows, then import again.`
          : (res.error ?? res.rowErrors[0]?.message ?? "Import failed")
      );
      return;
    }

    if (res.error) {
      setError(res.error);
      return;
    }

    // All selected rows imported — leave preview.
    setOpen(false);
    reset();
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        Import calendar
      </DialogTrigger>
      <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="border-b p-4">
          <DialogTitle>Import content calendar</DialogTitle>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {step === "upload" && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Upload a CLIENT CONTENT CALENDAR PDF. Nothing is saved until you
                accept the preview.
              </p>
              <div className="space-y-2">
                <Label htmlFor="calendarPdf">PDF file</Label>
                <Input
                  id="calendarPdf"
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={pending}
                  onChange={(e) => onUpload(e.target.files?.[0] ?? null)}
                />
              </div>
              {pending && (
                <p className="text-sm text-muted-foreground">Parsing PDF…</p>
              )}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          )}

          {step === "preview" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm">
                <span className="font-medium">Client:</span>
                <span>{headerClient || "—"}</span>
                <ClientBadge name={headerClient} clients={clients} />
                {anyWillCreate && (
                  <span className="text-xs text-amber-800">
                    New client names are created only when you Accept.
                  </span>
                )}
              </div>

              {parseErrors.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-amber-800">
                  {parseErrors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
                <div className="space-y-1">
                  <Label className="text-xs">Assignee for selected</Label>
                  <select
                    className="h-8 rounded-md border px-2 text-sm"
                    value={bulkAssignee}
                    onChange={(e) => setBulkAssignee(e.target.value)}
                  >
                    <option value="__leave__">— leave —</option>
                    <option value="">Unassigned</option>
                    {assignables.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Workflow for selected</Label>
                  <select
                    className="h-8 rounded-md border px-2 text-sm"
                    value={bulkWorkflow}
                    onChange={(e) => setBulkWorkflow(e.target.value)}
                  >
                    <option value="__leave__">— leave —</option>
                    <option value="__none__">None</option>
                    {workflows.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">State for selected</Label>
                  <select
                    className="h-8 rounded-md border px-2 text-sm"
                    value={bulkState}
                    onChange={(e) => setBulkState(e.target.value)}
                  >
                    <option value="__leave__">— leave —</option>
                    {states.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={applyBulk}
                >
                  Apply to selected
                </Button>
              </div>

              <div className="space-y-3">
                {rows.map((row) => (
                  <div
                    key={row.key}
                    className={`space-y-2 rounded-md border p-3 ${
                      row.included ? "" : "opacity-50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={row.included}
                          onChange={(e) =>
                            updateRow(row.key, { included: e.target.checked })
                          }
                        />
                        Include
                      </label>
                      <span className="text-xs text-muted-foreground">
                        {row.creative}
                      </span>
                      <ClientBadge name={row.clientName} clients={clients} />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-xs">Title</Label>
                        <Input
                          value={row.title}
                          onChange={(e) =>
                            updateRow(row.key, { title: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Due date</Label>
                        <Input
                          type="date"
                          value={row.dueDate}
                          onChange={(e) =>
                            updateRow(row.key, {
                              dueDate: e.target.value,
                              ...(e.target.value ? { dateRaw: undefined } : {}),
                            })
                          }
                          className={
                            !isValidDueDate(row.dueDate)
                              ? "border-orange-500 bg-orange-50 text-orange-950 focus-visible:border-orange-500 focus-visible:ring-orange-500/40 dark:bg-orange-950/30"
                              : undefined
                          }
                        />
                        {!isValidDueDate(row.dueDate) && (
                          <p className="text-[11px] text-orange-700">
                            {row.dateRaw
                              ? `Unparsed date from PDF: “${row.dateRaw}” — pick a date`
                              : "Due date required"}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Client name</Label>
                        <Input
                          value={row.clientName}
                          onChange={(e) =>
                            updateRow(row.key, { clientName: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-xs">Description</Label>
                        <Textarea
                          value={row.description}
                          onChange={(e) =>
                            updateRow(row.key, {
                              description: e.target.value,
                            })
                          }
                          rows={2}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">State</Label>
                        <select
                          className="h-9 w-full rounded-md border px-2 text-sm"
                          value={row.stateId}
                          onChange={(e) =>
                            updateRow(row.key, { stateId: e.target.value })
                          }
                        >
                          {states.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Assignee</Label>
                        <select
                          className="h-9 w-full rounded-md border px-2 text-sm"
                          value={row.assigneeId}
                          onChange={(e) =>
                            updateRow(row.key, { assigneeId: e.target.value })
                          }
                        >
                          <option value="">Unassigned</option>
                          {assignables.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-xs">Workflow</Label>
                        <select
                          className="h-9 w-full rounded-md border px-2 text-sm"
                          value={row.workflowId}
                          onChange={(e) =>
                            updateRow(row.key, { workflowId: e.target.value })
                          }
                        >
                          <option value="">None</option>
                          {workflows.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          )}
        </div>

        {step === "preview" && (
          <div className="flex items-center justify-between gap-2 border-t p-4">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                reset();
                setOpen(false);
              }}
            >
              Cancel
            </Button>
            <div className="flex flex-col items-end gap-1">
              {selectedErrorCount > 0 && (
                <span className="text-xs text-orange-700">
                  {selectedErrorCount} selected row
                  {selectedErrorCount === 1 ? "" : "s"} with errors won’t be
                  created — fix them here, then import again
                </span>
              )}
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">
                  {includedCount} selected
                  {selectedErrorCount > 0
                    ? ` · ${selectedValidCount} ready`
                    : ""}
                </span>
                <Button
                  type="button"
                  disabled={pending || selectedValidCount === 0}
                  onClick={onAccept}
                >
                  {pending ? "Importing…" : "Accept & import"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
