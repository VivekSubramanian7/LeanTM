export const TASK_IMAGES_BUCKET = "task-images";
export const MAX_TASK_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_TASK_ATTACHMENTS = 10;
export const ALLOWED_TASK_IMAGE_TYPES = ["image/png", "image/jpeg"] as const;

export type AllowedTaskImageMime = (typeof ALLOWED_TASK_IMAGE_TYPES)[number];

export function isAllowedTaskImageMime(
  mime: string
): mime is AllowedTaskImageMime {
  return (ALLOWED_TASK_IMAGE_TYPES as readonly string[]).includes(mime);
}

export function extensionForMime(mime: AllowedTaskImageMime): "png" | "jpg" {
  return mime === "image/png" ? "png" : "jpg";
}

export function buildTaskImagePath(params: {
  orgId: string;
  taskId: string;
  attachmentId: string;
  mime: AllowedTaskImageMime;
}): string {
  const ext = extensionForMime(params.mime);
  return `${params.orgId}/${params.taskId}/${params.attachmentId}.${ext}`;
}

export function validateTaskImageFile(file: {
  type: string;
  size: number;
  name: string;
}): { ok: true; mime: AllowedTaskImageMime } | { ok: false; error: string } {
  if (!isAllowedTaskImageMime(file.type)) {
    return { error: "Only PNG and JPEG images are allowed", ok: false };
  }
  if (file.size <= 0) {
    return { error: "File is empty", ok: false };
  }
  if (file.size > MAX_TASK_ATTACHMENT_BYTES) {
    return { error: "Image must be 5MB or smaller", ok: false };
  }
  if (!file.name.trim()) {
    return { error: "File name is required", ok: false };
  }
  return { ok: true, mime: file.type };
}
