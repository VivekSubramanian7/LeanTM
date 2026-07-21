/** Parse agency CLIENT CONTENT CALENDAR PDF text into task drafts. */

export type CalendarDraft = {
  title: string;
  description: string;
  dueDate: string; // yyyy-MM-dd
  creative: string;
  clientName: string;
};

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/** Creative types seen across Storycat calendars (order: longer names first). */
export const CREATIVE_TYPES = [
  "SM Poster",
  "AI Video",
  "MG Video",
  "Reel",
  "MG",
] as const;

const CREATIVE_ALT = CREATIVE_TYPES.map(escapeRegExp).join("|");

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parse calendar dates in either template style:
 * - `1 Aug 2026` / `15 Aug 2026` (Mangalya)
 * - `Jul 25, 2026` / `Aug 3, 2026` (Avansa)
 */
export function parseCalendarDate(raw: string): string | null {
  const s = raw.trim().replace(/,/g, "");

  // Day Month Year: 1 Aug 2026
  let m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = MONTHS[m[2]!.toLowerCase()];
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // Month Day Year: Jul 25 2026 (comma optional, already stripped)
  m = s.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (m) {
    const month = MONTHS[m[1]!.toLowerCase()];
    const day = Number(m[2]);
    const year = Number(m[3]);
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // ISO / slash: 24/07/2026
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

/** Date token used in row headers (both templates). */
const DATE_TOKEN =
  String.raw`(?:\d{1,2}\s+[A-Za-z]+\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4})`;

/** Extract short id from brief e.g. `SM 1`, `MG 2`, `Reel 1`, `AI 1`. */
export function extractBriefId(brief: string, creative: string): string {
  const sm = brief.match(/\bSM\s*\d+\b/i);
  if (sm)
    return sm[0]!
      .replace(/\s+/g, " ")
      .toUpperCase()
      .replace(/^SM\s*/i, "SM ");
  const reel = brief.match(/\bReel\s*\d+\b/i);
  if (reel)
    return reel[0]!
      .replace(/\s+/g, " ")
      .replace(/^reel\s*/i, "Reel ");
  const mgVideo = brief.match(/\bMG\s*Video\s*\d+\b/i);
  if (mgVideo)
    return mgVideo[0]!
      .replace(/\s+/g, " ")
      .replace(/^mg\s*video\s*/i, "MG Video ");
  const mg = brief.match(/\bMG\s*\d+\b/i);
  if (mg)
    return mg[0]!
      .replace(/\s+/g, " ")
      .toUpperCase()
      .replace(/^MG\s*/i, "MG ");
  const ai =
    brief.match(/\bAI\s*(?:Videos?\s*\|\s*)?AI\s*\d+\b/i) ||
    brief.match(/\bAI\s*\d+\b/i);
  if (ai) {
    const num = ai[0]!.match(/\d+/);
    return num ? `AI ${num[0]}` : ai[0]!;
  }
  const first = brief.split("|")[0]?.trim() || brief.trim();
  if (first.length <= 40) return first;
  return first.slice(0, 37).trimEnd() + "…";
}

export function buildTaskTitle(creative: string, brief: string): string {
  const id = extractBriefId(brief, creative);
  return `${creative} — ${id}`;
}

function normalizeWhitespace(s: string): string {
  return s
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Extract client name from calendar header. */
function extractClientName(text: string): string {
  const m = text.match(/Client\s*Name\s+(.+?)\s+Calendar\s*Cycle/i);
  if (m) return m[1]!.trim();
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const idx = lines.findIndex((l) => /CLIENT CONTENT CALENDAR/i.test(l));
  if (idx >= 0) {
    for (let i = idx + 1; i < Math.min(idx + 6, lines.length); i++) {
      const line = lines[i]!;
      if (/^Client\s*Name$/i.test(line)) continue;
      if (/Calendar\s*Cycle|Start\s*Date|Content\s*Calendar|^No\b/i.test(line))
        continue;
      if (line.length > 2 && line.length < 80) return line;
    }
  }
  return "Unknown Client";
}

type RawRow = {
  dateRaw: string;
  creative: string;
  brief: string;
};

/**
 * Collapse PDF text into calendar drafts.
 * Supports Mangalya-style and Avansa-style Storycat calendars.
 */
export function parseContentCalendarText(rawText: string): {
  clientName: string;
  drafts: CalendarDraft[];
  errors: string[];
} {
  const text = normalizeWhitespace(rawText);
  const clientName = extractClientName(text);
  const errors: string[] = [];
  const drafts: CalendarDraft[] = [];

  const specialIdx = text.search(/\bSPECIAL\s+DAYS\b/i);
  const mainText = specialIdx >= 0 ? text.slice(0, specialIdx) : text;
  const specialText = specialIdx >= 0 ? text.slice(specialIdx) : "";

  const mainRows = parseNumberedRows(mainText);
  for (const row of mainRows) {
    const dueDate = parseCalendarDate(row.dateRaw);
    if (!dueDate) {
      errors.push(`Could not parse date: ${row.dateRaw}`);
      continue;
    }
    const brief = row.brief.replace(/\s+/g, " ").trim();
    drafts.push({
      title: buildTaskTitle(row.creative, brief),
      description: brief,
      dueDate,
      creative: row.creative,
      clientName,
    });
  }

  const specialRows = parseSpecialDayRows(specialText);
  for (const row of specialRows) {
    const dueDate = parseCalendarDate(row.dateRaw);
    if (!dueDate) {
      errors.push(`Could not parse special-day date: ${row.dateRaw}`);
      continue;
    }
    const brief = row.brief.replace(/\s+/g, " ").trim();
    drafts.push({
      title: buildTaskTitle(row.creative, brief),
      description: brief,
      dueDate,
      creative: row.creative,
      clientName,
    });
  }

  if (drafts.length === 0) {
    errors.push(
      "No calendar rows found. Use a CLIENT CONTENT CALENDAR PDF template."
    );
  }

  return { clientName, drafts, errors };
}

function parseNumberedRows(text: string): RawRow[] {
  const rows: RawRow[] = [];
  // `1 1 Aug 2026 SM Poster …` or `1 Jul 25, 2026 Reel …` or `5 Aug 6, 2026 MG Video …`
  const rowStart = new RegExp(
    String.raw`\b(\d{1,2})\s+(${DATE_TOKEN})\s+(${CREATIVE_ALT})\s+`,
    "gi"
  );

  const starts: {
    matchIndex: number;
    matchLen: number;
    no: string;
    date: string;
    creative: string;
  }[] = [];
  let m: RegExpExecArray | null;
  while ((m = rowStart.exec(text)) !== null) {
    starts.push({
      matchIndex: m.index,
      matchLen: m[0].length,
      no: m[1]!,
      date: m[2]!,
      creative: m[3]!,
    });
  }

  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i]!;
    const next = starts[i + 1];
    const briefStart = cur.matchIndex + cur.matchLen;
    const briefEnd = next ? next.matchIndex : text.length;
    let brief = text.slice(briefStart, briefEnd);
    brief = brief
      .replace(/\s*--\s*\d+\s+of\s+\d+\s*--\s*/gi, " ")
      .replace(/\bSPECIAL\s+DAYS\b[\s\S]*/i, "")
      .replace(/\s+/g, " ")
      .trim();
    rows.push({ dateRaw: cur.date, creative: cur.creative, brief });
  }

  return rows;
}

function parseSpecialDayRows(text: string): RawRow[] {
  const rows: RawRow[] = [];
  if (!text) return rows;
  const body = text.replace(/^\s*SPECIAL\s+DAYS\s*/i, "");
  // Optional leading index: `1 15 Aug 2026 SM Poster Independence Day`
  const re = new RegExp(
    String.raw`(?:\b\d{1,2}\s+)?(${DATE_TOKEN})\s+(${CREATIVE_ALT})\s+(.+?)(?=\s+(?:\d{1,2}\s+)?(?:${DATE_TOKEN})\s+(?:${CREATIVE_ALT})\b|\s+Storycat\b|\s*--\s*\d+\s+of\s+\d+|--\s*$|$)`,
    "gi"
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    const brief = m[3]!
      .replace(/\n/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\bStorycat\b.*/i, "")
      .trim();
    if (!brief) continue;
    rows.push({
      dateRaw: m[1]!,
      creative: m[2]!,
      brief,
    });
  }
  return rows;
}

/** Suggest workflow id by matching creative name (case-insensitive). */
export function matchWorkflowByCreative(
  creative: string,
  workflows: { id: string; name: string }[]
): string | null {
  const c = creative.trim().toLowerCase();
  const hit = workflows.find((w) => w.name.trim().toLowerCase() === c);
  return hit?.id ?? null;
}

/** Case-insensitive client name match. */
export function matchClientByName(
  name: string,
  clients: { id: string; name: string }[]
): { id: string; name: string } | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  return clients.find((c) => c.name.trim().toLowerCase() === n) ?? null;
}
