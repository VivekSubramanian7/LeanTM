"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { PaperclipIcon, Trash2Icon, XIcon } from "lucide-react";
import {
  deleteTaskAttachment,
  listTaskAttachments,
  prepareTaskAttachmentUpload,
  registerTaskAttachment,
  type TaskAttachmentWithUrl,
} from "@/lib/actions/task-attachments";
import { createClient } from "@/lib/supabase/client";
import {
  MAX_TASK_ATTACHMENTS,
  MAX_TASK_ATTACHMENT_BYTES,
  TASK_IMAGES_BUCKET,
  validateTaskImageFile,
} from "@/lib/storage/task-images";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function TaskAttachments({
  taskId,
  canEdit,
}: {
  taskId: string;
  canEdit: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<TaskAttachmentWithUrl[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<TaskAttachmentWithUrl | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();

  const refresh = useCallback(async () => {
    const res = await listTaskAttachments(taskId);
    if (res.error) {
      setError(res.error);
      return;
    }
    setError(null);
    setItems(res.attachments);
  }, [taskId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const res = await listTaskAttachments(taskId);
      if (cancelled) return;
      if (res.error) setError(res.error);
      else {
        setError(null);
        setItems(res.attachments);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  function onPickFiles(files: FileList | null) {
    if (!files?.length || !canEdit) return;
    const remaining = MAX_TASK_ATTACHMENTS - items.length;
    if (remaining <= 0) {
      setError(`At most ${MAX_TASK_ATTACHMENTS} images per task`);
      return;
    }

    const queue = Array.from(files).slice(0, remaining);
    startTransition(async () => {
      const supabase = createClient();
      for (const file of queue) {
        const validated = validateTaskImageFile(file);
        if (!validated.ok) {
          setError(validated.error);
          continue;
        }

        const prepared = await prepareTaskAttachmentUpload(taskId, {
          fileName: file.name,
          mimeType: validated.mime,
          byteSize: file.size,
        });
        if ("error" in prepared) {
          setError(prepared.error);
          break;
        }

        const { error: upErr } = await supabase.storage
          .from(TASK_IMAGES_BUCKET)
          .upload(prepared.storagePath, file, {
            contentType: prepared.mime,
            upsert: false,
          });
        if (upErr) {
          setError(upErr.message);
          break;
        }

        const registered = await registerTaskAttachment({
          taskId,
          attachmentId: prepared.attachmentId,
          orgId: prepared.orgId,
          storagePath: prepared.storagePath,
          fileName: prepared.fileName,
          mimeType: prepared.mime,
          byteSize: prepared.byteSize,
        });
        if (registered.error) {
          setError(registered.error);
          break;
        }
      }
      await refresh();
      if (inputRef.current) inputRef.current.value = "";
    });
  }

  function onDelete(id: string) {
    startTransition(async () => {
      const res = await deleteTaskAttachment(id);
      if (res.error) {
        setError(res.error);
        return;
      }
      setPreview((p) => (p?.id === id ? null : p));
      await refresh();
    });
  }

  const busy = loading || pending;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,.png,.jpg,.jpeg"
          multiple
          className="sr-only"
          disabled={!canEdit || busy || items.length >= MAX_TASK_ATTACHMENTS}
          onChange={(e) => onPickFiles(e.target.files)}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={!canEdit || busy || items.length >= MAX_TASK_ATTACHMENTS}
          onClick={() => inputRef.current?.click()}
          aria-label="Attach PNG or JPEG"
        >
          <PaperclipIcon className="size-4" />
          Attach
          {items.length > 0 ? (
            <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums">
              {items.length}
            </span>
          ) : null}
        </Button>
        <p className="text-xs text-muted-foreground">
          PNG or JPEG, up to{" "}
          {Math.round(MAX_TASK_ATTACHMENT_BYTES / (1024 * 1024))}MB each
        </p>
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <ul className="divide-y rounded-md border">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-2 px-2 py-1.5 text-sm"
            >
              <button
                type="button"
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2 text-left",
                  "hover:text-foreground"
                )}
                onClick={() => item.signedUrl && setPreview(item)}
                disabled={!item.signedUrl}
              >
                {item.signedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.signedUrl}
                    alt=""
                    className="size-8 shrink-0 rounded object-cover ring-1 ring-border"
                  />
                ) : (
                  <span className="flex size-8 shrink-0 items-center justify-center rounded bg-muted">
                    <PaperclipIcon className="size-3.5 opacity-60" />
                  </span>
                )}
                <span className="truncate">{item.file_name}</span>
              </button>
              {canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  disabled={busy}
                  aria-label={`Remove ${item.file_name}`}
                  onClick={() => onDelete(item.id)}
                >
                  <Trash2Icon className="size-3.5" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {preview?.signedUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={preview.file_name}
          onClick={() => setPreview(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setPreview(null);
          }}
        >
          <button
            type="button"
            className="absolute top-4 right-4 rounded-md bg-black/40 p-2 text-white"
            aria-label="Close preview"
            onClick={() => setPreview(null)}
          >
            <XIcon className="size-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.signedUrl}
            alt={preview.file_name}
            className="max-h-[90dvh] max-w-[min(96vw,960px)] rounded-md object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
