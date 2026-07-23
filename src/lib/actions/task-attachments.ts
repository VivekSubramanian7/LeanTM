"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import type { TaskAttachment } from "@/lib/types/database";
import {
  MAX_TASK_ATTACHMENTS,
  TASK_IMAGES_BUCKET,
  buildTaskImagePath,
  type AllowedTaskImageMime,
  isAllowedTaskImageMime,
} from "@/lib/storage/task-images";

export type TaskAttachmentWithUrl = TaskAttachment & { signedUrl: string | null };

const SIGNED_URL_TTL_SEC = 60 * 60; // 1 hour

export async function listTaskAttachments(
  taskId: string
): Promise<{ attachments: TaskAttachmentWithUrl[]; error?: string }> {
  await getCurrentProfile();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("task_attachments")
    .select("*")
    .eq("task_id", taskId)
    .order("created_at", { ascending: true });

  if (error) return { attachments: [], error: error.message };

  const rows = (data ?? []) as TaskAttachment[];
  const attachments: TaskAttachmentWithUrl[] = await Promise.all(
    rows.map(async (row) => {
      const { data: signed } = await supabase.storage
        .from(TASK_IMAGES_BUCKET)
        .createSignedUrl(row.storage_path, SIGNED_URL_TTL_SEC);
      return { ...row, signedUrl: signed?.signedUrl ?? null };
    })
  );

  return { attachments };
}

/** Small metadata-only action — file bytes upload from the browser, not via Server Actions. */
export async function prepareTaskAttachmentUpload(
  taskId: string,
  meta: { fileName: string; mimeType: string; byteSize: number }
): Promise<
  | {
      attachmentId: string;
      storagePath: string;
      orgId: string;
      mime: AllowedTaskImageMime;
      fileName: string;
      byteSize: number;
    }
  | { error: string }
> {
  const profile = await getCurrentProfile();

  if (!isAllowedTaskImageMime(meta.mimeType)) {
    return { error: "Only PNG and JPEG images are allowed" };
  }
  if (meta.byteSize <= 0 || meta.byteSize > 5 * 1024 * 1024) {
    return { error: "Image must be 5MB or smaller" };
  }
  const fileName = meta.fileName.trim().slice(0, 255);
  if (!fileName) return { error: "File name is required" };

  const supabase = await createClient();
  const { data: task, error: taskErr } = await supabase
    .from("tasks")
    .select("id, org_id")
    .eq("id", taskId)
    .single();
  if (taskErr || !task) {
    return { error: taskErr?.message ?? "Task not found" };
  }
  if (task.org_id !== profile.org_id) {
    return { error: "Task not found" };
  }

  const { count, error: countErr } = await supabase
    .from("task_attachments")
    .select("id", { count: "exact", head: true })
    .eq("task_id", taskId);
  if (countErr) return { error: countErr.message };
  if ((count ?? 0) >= MAX_TASK_ATTACHMENTS) {
    return { error: `At most ${MAX_TASK_ATTACHMENTS} images per task` };
  }

  const attachmentId = crypto.randomUUID();
  const storagePath = buildTaskImagePath({
    orgId: task.org_id,
    taskId,
    attachmentId,
    mime: meta.mimeType,
  });

  return {
    attachmentId,
    storagePath,
    orgId: task.org_id,
    mime: meta.mimeType,
    fileName,
    byteSize: meta.byteSize,
  };
}

export async function registerTaskAttachment(input: {
  taskId: string;
  attachmentId: string;
  orgId: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
}): Promise<{ attachment?: TaskAttachmentWithUrl; error?: string }> {
  const profile = await getCurrentProfile();
  if (!isAllowedTaskImageMime(input.mimeType)) {
    return { error: "Only PNG and JPEG images are allowed" };
  }

  const supabase = await createClient();
  const { data: row, error: insErr } = await supabase
    .from("task_attachments")
    .insert({
      id: input.attachmentId,
      org_id: input.orgId,
      task_id: input.taskId,
      storage_path: input.storagePath,
      file_name: input.fileName,
      mime_type: input.mimeType,
      byte_size: input.byteSize,
      created_by: profile.id,
    })
    .select("*")
    .single();

  if (insErr || !row) {
    await supabase.storage.from(TASK_IMAGES_BUCKET).remove([input.storagePath]);
    return { error: insErr?.message ?? "Could not save attachment" };
  }

  const attachment = row as TaskAttachment;
  const { data: signed } = await supabase.storage
    .from(TASK_IMAGES_BUCKET)
    .createSignedUrl(input.storagePath, SIGNED_URL_TTL_SEC);

  revalidatePath("/tasks");
  return {
    attachment: { ...attachment, signedUrl: signed?.signedUrl ?? null },
  };
}

export async function deleteTaskAttachment(
  attachmentId: string
): Promise<{ error?: string }> {
  await getCurrentProfile();
  const supabase = await createClient();

  const { data: row, error: fetchErr } = await supabase
    .from("task_attachments")
    .select("*")
    .eq("id", attachmentId)
    .single();
  if (fetchErr || !row) {
    return { error: fetchErr?.message ?? "Attachment not found" };
  }

  const attachment = row as TaskAttachment;
  const { error: delRowErr } = await supabase
    .from("task_attachments")
    .delete()
    .eq("id", attachmentId);
  if (delRowErr) return { error: delRowErr.message };

  const { error: delFileErr } = await supabase.storage
    .from(TASK_IMAGES_BUCKET)
    .remove([attachment.storage_path]);
  if (delFileErr) {
    console.error("storage remove failed", delFileErr.message);
  }

  revalidatePath("/tasks");
  return {};
}
