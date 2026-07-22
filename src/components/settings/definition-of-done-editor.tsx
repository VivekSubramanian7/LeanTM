"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Keep blank rows while editing; only drop them for form submit. */
function toEditorItems(raw: string): string[] {
  if (raw === "") return [""];
  return raw.split(/\r?\n/);
}

export function DefinitionOfDoneEditor({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const items = toEditorItems(value);

  const setItems = (next: string[]) => {
    onChange(next.join("\n"));
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id ? `${id}-0` : undefined}>Definition of done</Label>
      <p className="text-xs text-muted-foreground">
        Checklist items copied onto each new task for this client so assignees
        can check them off.
      </p>
      <input
        type="hidden"
        name="definitionOfDone"
        value={items
          .map((i) => i.replace(/^[-*•]\s*/, "").trim())
          .filter(Boolean)
          .join("\n")}
      />
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-xs text-muted-foreground">
              {index + 1}.
            </span>
            <Input
              id={index === 0 ? id : undefined}
              value={item}
              placeholder="e.g. Brand guidelines followed"
              onChange={(e) => {
                const next = [...items];
                next[index] = e.target.value;
                setItems(next);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  setItems([...items, ""]);
                }
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="shrink-0 text-muted-foreground"
              disabled={items.length === 1}
              onClick={() => {
                const next = items.filter((_, i) => i !== index);
                setItems(next.length ? next : [""]);
              }}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setItems([...items, ""])}
      >
        Add checklist item
      </Button>
    </div>
  );
}
