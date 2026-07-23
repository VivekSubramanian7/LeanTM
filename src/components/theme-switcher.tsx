"use client";

import { useEffect, useState } from "react";
import { CheckIcon, PaletteIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export const COLOR_THEMES = [
  {
    id: "harbor",
    label: "Harbor Ops",
    swatch: "oklch(0.48 0.1 210)",
  },
  {
    id: "graphite",
    label: "Graphite",
    swatch: "oklch(0.35 0 0)",
  },
  {
    id: "green",
    label: "Grove Green",
    swatch: "oklch(0.48 0.12 150)",
  },
] as const;

export type ColorThemeId = (typeof COLOR_THEMES)[number]["id"];

const STORAGE_KEY = "leantm-theme";
const DEFAULT_THEME: ColorThemeId = "harbor";

function isColorThemeId(value: string | null | undefined): value is ColorThemeId {
  return value === "harbor" || value === "graphite" || value === "green";
}

export function applyColorTheme(theme: ColorThemeId) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }
}

export function ThemeSwitcher({ className }: { className?: string }) {
  const [theme, setTheme] = useState<ColorThemeId>(DEFAULT_THEME);

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (isColorThemeId(current)) {
      setTheme(current);
      return;
    }
    // Migrate exploratory prefs (amber) → Harbor
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "amber" || !isColorThemeId(stored)) {
        applyColorTheme(DEFAULT_THEME);
        setTheme(DEFAULT_THEME);
      }
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={cn("size-8", className)}
            aria-label="Color theme"
          />
        }
      >
        <PaletteIcon className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Color</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {COLOR_THEMES.map((option) => (
            <DropdownMenuItem
              key={option.id}
              onClick={() => {
                setTheme(option.id);
                applyColorTheme(option.id);
              }}
            >
              <span
                className="size-3.5 shrink-0 rounded-full ring-1 ring-foreground/15"
                style={{ background: option.swatch }}
                aria-hidden
              />
              <span className="flex-1">{option.label}</span>
              {theme === option.id ? (
                <CheckIcon className="size-4 text-primary" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
