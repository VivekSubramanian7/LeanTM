/** Parse agency CLIENT CONTENT CALENDAR PDF text into task drafts. */

export type CalendarDraft = {
  title: string;
  description: string;
  /** yyyy-MM-dd, or empty when the PDF date was not parseable */
  dueDate: string;
  /** Original date text from the PDF when dueDate could not be parsed */
  dateRaw?: string;
  creative: string;
  clientName: string;
};

export function isValidDueDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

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

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parse calendar dates in either template style:
 * - `1 Aug 2026` / `15 Aug 2026` (Mangalya)
 * - `Jul 25, 2026` / `Aug 3, 2026` (Avansa)
 * Yearless values like `July 7` are not guessed — caller leaves due date empty.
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

/** Month names only — avoids false dates like `Day 15` in special-day briefs. */
const MONTH_TOKEN =
  String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)`;

/** Date with year (main calendar rows). */
const DATE_TOKEN = String.raw`(?:\d{1,2}\s+${MONTH_TOKEN}\s+\d{4}|${MONTH_TOKEN}\s+\d{1,2},?\s+\d{4})`;

/** Date with optional year (special days often omit year). */
const DATE_TOKEN_FLEX = String.raw`(?:\d{1,2}\s+${MONTH_TOKEN}\s+\d{4}|${MONTH_TOKEN}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+${MONTH_TOKEN}|${MONTH_TOKEN}\s+\d{1,2})`;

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
  const post = brief.match(/\bPost\s*\d+\b/i);
  if (post)
    return post[0]!
      .replace(/\s+/g, " ")
      .replace(/^post\s*/i, "Post ");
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
 * Split free-form creative + brief after a date token.
 * Creative can be any short label (SM Poster, Carousel, TESTIMONIAL, Ai, …).
 */
export function splitCreativeAndBrief(
  rest: string,
  clientName: string
): { creative: string; brief: string } | null {
  const trimmed = rest.replace(/\s+/g, " ").trim();
  if (!trimmed) return null;

  const toBe = trimmed.match(
    /^((?:[^\s|]+(?:\s+[^\s|]+){0,3}))\s+(To be given\b.*)$/i
  );
  if (toBe) {
    return { creative: toBe[1]!.trim(), brief: toBe[2]!.trim() };
  }

  if (clientName && clientName !== "Unknown Client") {
    const re = new RegExp(
      `^(.+?)\\s+(${escapeRegExp(clientName)}\\b.*)$`,
      "i"
    );
    const m = trimmed.match(re);
    if (m) {
      const creative = m[1]!.trim();
      const words = creative.split(/\s+/).filter(Boolean);
      if (words.length >= 1 && words.length <= 4) {
        return { creative, brief: m[2]!.trim() };
      }
    }
  }

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (trimmed.includes("|") && words.length >= 2) {
    // Prefer short creatives (1–2 words). Expand to 2 when the second
    // token is a type word (Poster, Video, …) so "SM Poster | …" stays intact.
    const maxN = Math.min(4, words.length - 1);
    for (let n = 1; n <= maxN; n++) {
      if (
        n === 1 &&
        maxN >= 2 &&
        /^(poster|video|carousel|reel)$/i.test(words[1]!)
      ) {
        continue;
      }
      const creative = words.slice(0, n).join(" ");
      const brief = words.slice(n).join(" ");
      const beforePipe = brief.split("|")[0]?.trim() ?? "";
      if (brief.includes("|") && beforePipe.length > 0) {
        return { creative, brief };
      }
    }
  }

  if (words.length >= 2) {
    const n = defaultCreativeWordCount(words);
    return {
      creative: words.slice(0, n).join(" "),
      brief: words.slice(n).join(" "),
    };
  }

  if (words.length === 1) {
    return { creative: words[0]!, brief: words[0]! };
  }

  return null;
}

/** Guess creative length when brief has no client name / pipe cue. */
function defaultCreativeWordCount(words: string[]): number {
  if (words.length >= 2 && /^(poster|video|carousel|reel)$/i.test(words[1]!)) {
    return 2;
  }
  if (
    words.length >= 3 &&
    /^(ai|mg|sm)$/i.test(words[0]!) &&
    /^(video|poster|carousel)$/i.test(words[1]!)
  ) {
    return 2;
  }
  return 1;
}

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

  function pushRow(row: RawRow, kind: "date" | "special-day date") {
    const dueDate = parseCalendarDate(row.dateRaw) ?? "";
    if (!dueDate) {
      errors.push(`Could not parse ${kind}: ${row.dateRaw}`);
    }
    const brief = row.brief.replace(/\s+/g, " ").trim();
    drafts.push({
      title: buildTaskTitle(row.creative, brief),
      description: brief,
      dueDate,
      ...(dueDate ? {} : { dateRaw: row.dateRaw }),
      creative: row.creative,
      clientName,
    });
  }

  for (const row of parseNumberedRows(mainText, clientName)) {
    pushRow(row, "date");
  }
  for (const row of parseSpecialDayRows(specialText, clientName)) {
    pushRow(row, "special-day date");
  }

  if (drafts.length === 0) {
    errors.push(
      "No calendar rows found. Use a CLIENT CONTENT CALENDAR PDF template."
    );
  }

  return { clientName, drafts, errors };
}

function parseNumberedRows(text: string, clientName: string): RawRow[] {
  const rows: RawRow[] = [];
  // `1 1 Aug 2026 …` or `1 Jul 25, 2026 …` — creative is free-form after the date
  const rowStart = new RegExp(
    String.raw`\b(\d{1,2})\s+(${DATE_TOKEN})\s+`,
    "gi"
  );

  const starts: {
    matchIndex: number;
    matchLen: number;
    date: string;
  }[] = [];
  let m: RegExpExecArray | null;
  while ((m = rowStart.exec(text)) !== null) {
    starts.push({
      matchIndex: m.index,
      matchLen: m[0].length,
      date: m[2]!,
    });
  }

  for (let i = 0; i < starts.length; i++) {
    const cur = starts[i]!;
    const next = starts[i + 1];
    const restStart = cur.matchIndex + cur.matchLen;
    const restEnd = next ? next.matchIndex : text.length;
    let rest = text.slice(restStart, restEnd);
    rest = rest
      .replace(/\s*--\s*\d+\s+of\s+\d+\s*--\s*/gi, " ")
      .replace(/\bSPECIAL\s+DAYS\b[\s\S]*/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const split = splitCreativeAndBrief(rest, clientName);
    if (!split) continue;
    rows.push({
      dateRaw: cur.date,
      creative: split.creative,
      brief: split.brief,
    });
  }

  return rows;
}

function parseSpecialDayRows(text: string, clientName: string): RawRow[] {
  const rows: RawRow[] = [];
  if (!text) return rows;
  const body = text.replace(/^\s*SPECIAL\s+DAYS\s*/i, "");
  // Optional leading index: `1 15 Aug 2026 SM Poster Independence Day`
  // or yearless: `1 July 7 Sm poster World chocolate day`
  const re = new RegExp(
    String.raw`(?:\b\d{1,2}\s+)?(${DATE_TOKEN_FLEX})\s+(.+?)(?=\s+(?:\d{1,2}\s+)?(?:${DATE_TOKEN_FLEX})\s+\S|\s+Storycat\b|\s*--\s*\d+\s+of\s+\d+|--\s*$|$)`,
    "gi"
  );
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    let rest = m[2]!
      .replace(/\n/g, " ")
      .replace(/\s+/g, " ")
      .replace(/\bStorycat\b.*/i, "")
      .trim();
    if (!rest) continue;
    const split = splitCreativeAndBrief(rest, clientName);
    if (!split?.brief) continue;
    rows.push({
      dateRaw: m[1]!,
      creative: split.creative,
      brief: split.brief,
    });
  }
  return rows;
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
