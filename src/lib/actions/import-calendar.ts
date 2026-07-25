"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { extractText, getDocumentProxy } from "unpdf";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { canManageTasks, canAssignTo } from "@/lib/utils/permissions";
import { calcStepDueDate } from "@/lib/utils/dates";
import { parseDefinitionOfDone } from "@/lib/utils/definition-of-done";
import { revalidateOrgLookups } from "@/lib/data/org-lookups";
import {
  parseContentCalendarText,
  matchClientByName,
  isValidDueDate,
} from "@/lib/utils/content-calendar";
import type { WorkflowStep } from "@/lib/types/database";
import { checkCapacityForAssign } from "@/lib/actions/capacity-check";

export type ImportPreviewRow = {
  key: string;
  included: boolean;
  title: string;
  description: string;
  /** yyyy-MM-dd, or empty when PDF date was not parseable */
  dueDate: string;
  /** Original PDF date text when dueDate is empty */
  dateRaw?: string;
  creative: string;
  clientName: string;
  stateId: string;
  assigneeId: string;
  workflowId: string;
};

export type ParseCalendarResult = {
  error?: string;
  clientName?: string;
  willCreateClient?: boolean;
  existingClientId?: string | null;
  defaultStateId?: string;
  rows?: ImportPreviewRow[];
  parseErrors?: string[];
};

export type ImportCalendarResult = {
  error?: string;
  created?: number;
  /** Keys of rows that were created successfully */
  createdKeys?: string[];
  clientCreated?: boolean;
  rowErrors?: { key: string; message: string }[];
};

async function checkAssigneeScope(
  profile: { id: string; role: "founder" | "admin" | "member" },
  assigneeId: string
): Promise<string | null> {
  const supabase = await createClient();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, admin_id")
    .eq("id", assigneeId)
    .single();
  if (!target) return "Assignee not found";
  if (!canAssignTo(profile, target))
    return "You can only assign tasks as a founder or admin";
  return null;
}

/** Phase 1: extract + parse PDF. Read-only — no client/task writes. */
export async function parseCalendarPreview(
  formData: FormData
): Promise<ParseCalendarResult> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a PDF file" };
  }
  if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
    return { error: "Upload a PDF content calendar" };
  }
  if (file.size > 8 * 1024 * 1024) {
    return { error: "PDF is too large (max 8MB)" };
  }

  try {
    const buffer = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocumentProxy(buffer);
    const { text } = await extractText(pdf, { mergePages: true });
    const textBlob = Array.isArray(text) ? text.join("\n") : String(text ?? "");

    const { clientName, drafts, errors } = parseContentCalendarText(textBlob);
    if (drafts.length === 0) {
      return {
        error: errors[0] ?? "No calendar rows found in this PDF",
        parseErrors: errors,
      };
    }

    const supabase = await createClient();
    const [{ data: clients }, { data: states }] = await Promise.all([
      supabase.from("clients").select("id, name").eq("org_id", profile.org_id),
      supabase
        .from("task_states")
        .select("id, is_terminal, position")
        .eq("org_id", profile.org_id)
        .order("position"),
    ]);

    const openState =
      (states ?? []).find((s) => !s.is_terminal) ?? (states ?? [])[0];
    if (!openState) {
      return { error: "Configure at least one task state before importing" };
    }

    const existing = matchClientByName(clientName, clients ?? []);

    const rows: ImportPreviewRow[] = drafts.map((d, i) => ({
      key: `row-${i}`,
      included: true,
      title: d.title,
      description: d.description,
      dueDate: d.dueDate,
      ...(d.dateRaw ? { dateRaw: d.dateRaw } : {}),
      creative: d.creative,
      clientName: d.clientName,
      stateId: openState.id,
      assigneeId: "",
      workflowId: "",
    }));

    return {
      clientName,
      willCreateClient: !existing,
      existingClientId: existing?.id ?? null,
      defaultStateId: openState.id,
      rows,
      parseErrors: errors,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to read PDF";
    return { error: message };
  }
}

const importRowSchema = z.object({
  key: z.string(),
  included: z.boolean(),
  title: z.string().min(1),
  description: z.string(),
  dueDate: z.string(),
  dateRaw: z.string().optional(),
  clientName: z.string().min(1),
  stateId: z.string().uuid(),
  assigneeId: z.string().uuid().optional().or(z.literal("")),
  workflowId: z.string().uuid().optional().or(z.literal("")),
});

const importSchema = z.object({
  rows: z.array(importRowSchema).min(1),
});

/** Phase 2: create client(s) if needed + tasks. Only call after user Accept. */
export async function importCalendarTasks(
  payload: unknown
): Promise<ImportCalendarResult> {
  const profile = await getCurrentProfile();
  if (!canManageTasks(profile.role)) return { error: "Not allowed" };

  const parsed = importSchema.safeParse(payload);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid import data" };
  }

  const selected = parsed.data.rows.filter((r) => r.included);
  if (selected.length === 0) return { error: "Select at least one row to import" };

  // Skip selected rows that still have preview errors — do not create them.
  const rowErrors: { key: string; message: string }[] = [];
  const importable: typeof selected = [];
  for (const row of selected) {
    const messages: string[] = [];
    if (!row.title.trim()) messages.push("Title is required");
    if (!row.clientName.trim()) messages.push("Client name is required");
    if (!isValidDueDate(row.dueDate)) {
      messages.push(
        row.dateRaw
          ? `Set a due date (could not parse “${row.dateRaw}”)`
          : "Set a due date before importing"
      );
    }
    if (messages.length > 0) {
      rowErrors.push({ key: row.key, message: messages[0]! });
      continue;
    }
    importable.push(row);
  }
  if (importable.length === 0) {
    return {
      error:
        "Selected rows have errors. Fix the highlighted fields, then try again.",
      created: 0,
      createdKeys: [],
      rowErrors,
    };
  }

  const supabase = await createClient();
  const { data: existingClients } = await supabase
    .from("clients")
    .select("id, name")
    .eq("org_id", profile.org_id);

  const clientIdByName = new Map<string, string>();
  for (const c of existingClients ?? []) {
    clientIdByName.set(c.name.trim().toLowerCase(), c.id);
  }

  let clientCreated = false;
  const uniqueNames = [
    ...new Set(importable.map((r) => r.clientName.trim()).filter(Boolean)),
  ];

  for (const name of uniqueNames) {
    const key = name.toLowerCase();
    if (clientIdByName.has(key)) continue;
    const { data: created, error } = await supabase
      .from("clients")
      .insert({ org_id: profile.org_id, name, contact_email: null })
      .select("id, name")
      .single();
    if (error || !created) {
      return { error: error?.message ?? `Failed to create client "${name}"` };
    }
    clientIdByName.set(key, created.id);
    clientCreated = true;
  }

  if (clientCreated) {
    revalidateOrgLookups(profile.org_id);
    revalidatePath("/clients");
  }

  let created = 0;
  const createdKeys: string[] = [];
  /** Track pending assigns in this batch so capacity accounts for earlier rows. */
  const pendingByKey = new Map<string, number>();

  for (const row of importable) {
    try {
      if (row.assigneeId) {
        const scopeErr = await checkAssigneeScope(profile, row.assigneeId);
        if (scopeErr) {
          rowErrors.push({ key: row.key, message: scopeErr });
          continue;
        }
        const batchKey = `${row.assigneeId}:${row.dueDate}`;
        const extraUsed = pendingByKey.get(batchKey) ?? 0;
        const capErr = await checkCapacityForAssign({
          orgId: profile.org_id,
          assigneeId: row.assigneeId,
          dueDate: row.dueDate,
          extraUsed,
        });
        if (capErr) {
          rowErrors.push({ key: row.key, message: capErr });
          continue;
        }
      }

      const clientId =
        clientIdByName.get(row.clientName.trim().toLowerCase()) ?? null;
      if (!clientId) {
        rowErrors.push({ key: row.key, message: "Client missing" });
        continue;
      }

      let definitionOfDone: { text: string; done: boolean }[] = [];
      const { data: clientRow } = await supabase
        .from("clients")
        .select("definition_of_done")
        .eq("id", clientId)
        .maybeSingle();
      definitionOfDone = parseDefinitionOfDone(clientRow?.definition_of_done);

      let currentStepId: string | null = null;
      let assigneeId = row.assigneeId || null;
      let stateId = row.stateId;
      const stageRows: {
        workflow_step_id: string;
        assignee_id: string | null;
        due_date: string;
      }[] = [];

      if (row.workflowId) {
        const { data: steps } = await supabase
          .from("workflow_steps")
          .select("*")
          .eq("workflow_id", row.workflowId)
          .order("position");
        const workflowSteps = (steps ?? []) as WorkflowStep[];
        if (workflowSteps.length > 0) {
          const first = workflowSteps[0]!;
          currentStepId = first.id;
          for (const s of workflowSteps) {
            stageRows.push({
              workflow_step_id: s.id,
              assignee_id: null,
              due_date: calcStepDueDate(row.dueDate, s.due_date_offset_days),
            });
          }
          // Import leaves stage assignees empty (2C); optional row assignee seeds first stage only.
          if (assigneeId) {
            stageRows[0]!.assignee_id = assigneeId;
          } else {
            assigneeId = null;
          }
          const { data: openState } = await supabase
            .from("task_states")
            .select("id")
            .eq("org_id", profile.org_id)
            .eq("is_terminal", false)
            .order("position", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (openState) stateId = openState.id;
        }
      }

      const { data: task, error } = await supabase
        .from("tasks")
        .insert({
          org_id: profile.org_id,
          title: row.title,
          description: row.description || null,
          definition_of_done: definitionOfDone,
          created_by: profile.id,
          assignee_id: assigneeId,
          client_id: clientId,
          state_id: stateId,
          due_date: row.dueDate,
          workflow_id: row.workflowId || null,
          current_step_id: currentStepId,
        })
        .select()
        .single();
      if (error || !task) {
        rowErrors.push({
          key: row.key,
          message: error?.message ?? "Insert failed",
        });
        continue;
      }

      if (assigneeId) {
        const batchKey = `${assigneeId}:${row.dueDate}`;
        pendingByKey.set(batchKey, (pendingByKey.get(batchKey) ?? 0) + 1);
      }

      if (stageRows.length > 0) {
        const { error: stageErr } = await supabase.from("task_stages").insert(
          stageRows.map((r) => ({
            task_id: task.id,
            workflow_step_id: r.workflow_step_id,
            assignee_id: r.assignee_id,
            due_date: r.due_date,
          }))
        );
        if (stageErr) {
          rowErrors.push({ key: row.key, message: stageErr.message });
          continue;
        }
      }

      created += 1;
      createdKeys.push(row.key);
    } catch (e) {
      rowErrors.push({
        key: row.key,
        message: e instanceof Error ? e.message : "Unknown error",
      });
    }
  }

  revalidatePath("/tasks");
  revalidatePath("/calendar");
  revalidatePath("/dashboard");

  if (created === 0 && rowErrors.length > 0) {
    return {
      error: rowErrors[0]!.message,
      created: 0,
      createdKeys,
      clientCreated,
      rowErrors,
    };
  }

  return { created, createdKeys, clientCreated, rowErrors };
}
