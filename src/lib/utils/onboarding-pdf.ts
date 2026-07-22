export type OnboardingBlock =
  | { type: "text"; text: string }
  | { type: "list"; items: string[] }
  | { type: "pairs"; items: { label: string; value: string }[] };

export type OnboardingSection = {
  heading: string;
  blocks: OnboardingBlock[];
};

export type OnboardingDocument = {
  title: string;
  clientName: string | null;
  sections: OnboardingSection[];
};

const NOISE =
  /^(www\.storycatcreative\.com|--\s*\d+\s*of\s*\d+\s*--|CLIENT ONBOARDING DOCUMENT|YES\/\s*NO|Existing Followers)$/i;

/** Known section headings, longest / most specific first. */
const HEADINGS: string[] = [
  "USPs of the brand - For content creation",
  "USPs of the brand — For content creation",
  "Major Competitors Identified by the Client",
  "Contact details to be included in creatives:",
  "Contact details to be included in creatives",
  "Pain Points faced by the client",
  "Products/Services to be focused",
  "Social Media Platforms Committed",
  "Deliverables Committed",
  "Target Area of Promotion:",
  "Target Area of Promotion",
  "Additional information",
  "AD SPEND AMOUNT",
  "Target Audience",
  "Scope of Work",
  "USPs of the brand",
  "Client Name",
];

/** Labels that appear as "Label value" on one line in PDF extracts. */
const PAIR_LABELS = [
  "Years of expertise",
  "Google Business Profile",
  "Name of Location",
  "Number of keywords",
  "Website Updation",
  "Lead Generation",
  "Brand Building",
  "Contact number",
  "SM Posters",
  "MG Videos",
  "Google Ads",
  "Facebook",
  "Instagram",
  "LinkedIn",
  "YouTube",
  "Pinterest",
  "Website",
  "Others",
  "Reels",
  "SEO",
].sort((a, b) => b.length - a.length);

function normalizeHeading(h: string): string {
  return h
    .replace(/:$/, "")
    .replace(/\s+/g, " ")
    .replace(
      /USPs of the brand\s*[-—]\s*For content creation/i,
      "USPs of the brand — For content creation"
    )
    .trim();
}

/** If extract is one long line, insert breaks before known headings/bullets. */
function breakCollapsedExtract(raw: string): string {
  let text = raw.replace(/\r\n/g, "\n");
  // Only rewrite when almost no real line breaks
  const lines = text.split("\n").filter((l) => l.trim());
  if (lines.length >= 8) return text;

  const patterns = [
    ...HEADINGS,
    "CLIENT ONBOARDING DOCUMENT",
    "www.storycatcreative.com",
  ].sort((a, b) => b.length - a.length);

  for (const p of patterns) {
    const re = new RegExp(`\\s+(${escapeRegExp(p)})(?=\\s|$)`, "gi");
    text = text.replace(re, "\n$1");
  }
  text = text.replace(/\s+(-\s+)/g, "\n$1");
  return text;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanExtractLines(raw: string): string[] {
  let joined = breakCollapsedExtract(raw)
    .replace(/\\n/g, "\n")
    // reunite common heading splits from PDF extract
    .replace(
      /Products\/Services to\s*\n\s*be focused/gi,
      "Products/Services to be focused"
    )
    .replace(
      /USPs of the brand\s*[-—]?\s*\n\s*For content creation/gi,
      "USPs of the brand - For content creation"
    )
    .replace(
      /Social\s*Media\s*\n\s*Platforms\s*\n\s*Committed/gi,
      "Social Media Platforms Committed"
    )
    .replace(
      /Other Platforms\s*-\s*\n\s*Pinterest/gi,
      "Pinterest"
    )
    .replace(/Main points to highlight\s*:\s*\n/gi, "Main points to highlight: ")
    .replace(/Fast moving items\s*:\s*\n/gi, "Fast moving items: ")
    .replace(/Ontime\s*\n\s*delivery/gi, "Ontime delivery")
    .replace(/Special\s*\n\s*items,?/gi, "Special items")
    .replace(/over\s*\n\s*20 years/gi, "over 20 years")
    .replace(/Continental,\s*\n\s*Non veg/gi, "Continental, Non veg")
    .replace(/corporate and\s*\n\s*family events/gi, "corporate and family events")
    // rejoin broken URLs
    .replace(/https?:\/\/\S+\n\S+/g, (m) => m.replace(/\n/g, ""));

  const rawLines = joined
    .split("\n")
    .map((l) => l.replace(/\t+/g, " ").replace(/[ \t]+$/g, "").trim())
    .filter(
      (l) =>
        l &&
        !NOISE.test(l) &&
        !/^YES\/\s*NO$/i.test(l) &&
        !/^Existing Followers$/i.test(l)
    );

  // Merge soft-wrapped bullet continuations (line not heading/bullet/pair)
  const merged: string[] = [];
  for (const line of rawLines) {
    const isStructural =
      matchHeading(line) ||
      line.startsWith("-") ||
      line.startsWith("•") ||
      parsePairLine(line);
    if (!isStructural && merged.length > 0) {
      const prev = merged[merged.length - 1]!;
      const prevStructural =
        matchHeading(prev) ||
        prev.startsWith("-") ||
        prev.startsWith("•") ||
        parsePairLine(prev);
      if (prevStructural && (prev.startsWith("-") || prev.startsWith("•"))) {
        merged[merged.length - 1] = `${prev} ${line}`;
        continue;
      }
    }
    merged.push(line);
  }
  return merged;
}

function matchHeading(line: string): string | null {
  const compact = line.replace(/\s+/g, " ").trim();
  for (const h of HEADINGS) {
    if (compact.toLowerCase() === h.toLowerCase()) return normalizeHeading(h);
    if (
      compact.toLowerCase().replace(/:$/, "") ===
      h.toLowerCase().replace(/:$/, "")
    ) {
      return normalizeHeading(h);
    }
  }
  return null;
}

/** If a line starts with a heading plus trailing content, split them. */
function splitHeadingPrefix(line: string): { heading: string; rest: string } | null {
  const compact = line.replace(/\s+/g, " ").trim();
  for (const h of HEADINGS) {
    const hl = h.toLowerCase().replace(/:$/, "");
    const cl = compact.toLowerCase();
    if (cl === hl || cl === h.toLowerCase()) return null;
    if (cl.startsWith(hl + " ") || cl.startsWith(h.toLowerCase() + " ")) {
      const rest = compact.slice(h.length).replace(/^:\s*/, "").trim();
      // handle length mismatch from colon normalization
      const prefixLen = compact.toLowerCase().startsWith(h.toLowerCase())
        ? h.length
        : hl.length;
      const rest2 = compact.slice(prefixLen).replace(/^:\s*/, "").trim();
      if (rest2) return { heading: normalizeHeading(h), rest: rest2 };
    }
  }
  return null;
}

function parsePairLine(line: string): { label: string; value: string } | null {
  if (line.startsWith("-") || line.startsWith("•")) return null;

  for (const label of PAIR_LABELS) {
    if (line === label) return null;
    if (
      line.startsWith(label + " ") ||
      line.startsWith(label + "\t") ||
      line.toLowerCase().startsWith(label.toLowerCase() + " ")
    ) {
      const value = line.slice(label.length).trim();
      if (value) return { label, value };
    }
  }

  if (/\t/.test(line)) {
    const [label, ...rest] = line.split("\t");
    const value = rest.join(" ").trim();
    if (label?.trim() && value) return { label: label.trim(), value };
  }
  const m = line.match(/^(.+?)\s{2,}(.+)$/);
  if (m?.[1] && m[2]) return { label: m[1].trim(), value: m[2].trim() };

  const colon = line.match(/^([^:]{2,40}):\s+(.+)$/);
  if (colon?.[1] && colon[2] && !colon[1].startsWith("http")) {
    return { label: colon[1].trim(), value: colon[2].trim() };
  }
  return null;
}

function flushSection(heading: string, lines: string[]): OnboardingSection | null {
  if (!lines.length && !heading) return null;

  const blocks: OnboardingBlock[] = [];
  let listBuf: string[] = [];
  let pairBuf: { label: string; value: string }[] = [];
  let textBuf: string[] = [];

  const pushList = () => {
    if (!listBuf.length) return;
    blocks.push({ type: "list", items: [...listBuf] });
    listBuf = [];
  };
  const pushPairs = () => {
    if (!pairBuf.length) return;
    blocks.push({ type: "pairs", items: [...pairBuf] });
    pairBuf = [];
  };
  const pushText = () => {
    if (!textBuf.length) return;
    blocks.push({ type: "text", text: textBuf.join("\n") });
    textBuf = [];
  };

  for (const line of lines) {
    if (line.startsWith("-") || line.startsWith("•")) {
      pushPairs();
      pushText();
      listBuf.push(line.replace(/^[-•]\s*/, "").trim());
      continue;
    }
    const pair = parsePairLine(line);
    if (pair) {
      pushList();
      pushText();
      pairBuf.push(pair);
      continue;
    }
    pushList();
    pushPairs();
    textBuf.push(line);
  }
  pushList();
  pushPairs();
  pushText();

  return { heading, blocks };
}

/** Join unpdf page extracts into one text blob. */
export function joinPdfPageText(text: string | string[]): string {
  if (Array.isArray(text)) return text.filter(Boolean).join("\n");
  return String(text ?? "");
}

/** Parse raw PDF extract into structured onboarding sections. */
export function parseOnboardingDocument(raw: string): OnboardingDocument {
  const lines = cleanExtractLines(raw);
  const sections: OnboardingSection[] = [];
  let currentHeading = "";
  let buf: string[] = [];

  const commit = () => {
    const section = flushSection(currentHeading || "Details", buf);
    if (section && (section.blocks.length > 0 || /^client name$/i.test(section.heading))) {
      sections.push(section);
    }
    buf = [];
  };

  for (const line of lines) {
    const split = splitHeadingPrefix(line);
    if (split) {
      if (currentHeading || buf.length) commit();
      currentHeading = split.heading;
      buf.push(split.rest);
      continue;
    }
    const heading = matchHeading(line);
    if (heading) {
      if (currentHeading || buf.length) commit();
      currentHeading = heading;
      continue;
    }
    buf.push(line);
  }
  if (currentHeading || buf.length) commit();

  let clientName: string | null = null;
  for (const s of sections) {
    if (/^client name$/i.test(s.heading)) {
      const text = s.blocks
        .filter((b): b is Extract<OnboardingBlock, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join(" ")
        .trim();
      if (text) clientName = text.split("\n")[0]!.trim();
    }
  }

  return {
    title: "Client Onboarding Document",
    clientName,
    sections: sections.filter(
      (s) => s.blocks.length > 0 || /^client name$/i.test(s.heading)
    ),
  };
}

export function extractClientNameFromOnboardingText(text: string): string | null {
  return parseOnboardingDocument(text).clientName;
}

/** Serialize structured doc to editable markdown that keeps PDF structure. */
export function formatOnboardingDocument(doc: OnboardingDocument): string {
  const parts: string[] = [`# ${doc.title}`, ""];
  for (const section of doc.sections) {
    parts.push(`## ${section.heading}`, "");
    for (const block of section.blocks) {
      if (block.type === "text") {
        parts.push(block.text, "");
      } else if (block.type === "list") {
        for (const item of block.items) parts.push(`- ${item}`);
        parts.push("");
      } else if (block.type === "pairs") {
        for (const { label, value } of block.items) {
          parts.push(`**${label}:** ${value}`);
        }
        parts.push("");
      }
    }
  }
  return parts.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Parse stored brief (structured markdown from import, or legacy plain text). */
export function parseStoredOnboardingBrief(brief: string): OnboardingDocument {
  const trimmed = brief.trim();
  if (!trimmed) {
    return { title: "Client Onboarding Document", clientName: null, sections: [] };
  }

  if (/^#\s+/m.test(trimmed) && /^##\s+/m.test(trimmed)) {
    const lines = trimmed.split("\n");
    let title = "Client Onboarding Document";
    const sections: OnboardingSection[] = [];
    let heading = "";
    let buf: string[] = [];

    const commit = () => {
      if (!heading) return;
      const blocks: OnboardingBlock[] = [];
      let list: string[] = [];
      let pairs: { label: string; value: string }[] = [];
      let text: string[] = [];
      const flush = () => {
        if (list.length) {
          blocks.push({ type: "list", items: list });
          list = [];
        }
        if (pairs.length) {
          blocks.push({ type: "pairs", items: pairs });
          pairs = [];
        }
        if (text.length) {
          blocks.push({ type: "text", text: text.join("\n") });
          text = [];
        }
      };
      for (const line of buf) {
        const t = line.trimEnd();
        if (!t.trim()) {
          flush();
          continue;
        }
        const pairMd = t.match(/^\*\*(.+?):\*\*\s*(.*)$/);
        if (pairMd) {
          if (list.length || text.length) flush();
          pairs.push({ label: pairMd[1]!.trim(), value: pairMd[2]!.trim() });
          continue;
        }
        if (/^[-•]\s+/.test(t.trim())) {
          if (pairs.length || text.length) flush();
          list.push(t.trim().replace(/^[-•]\s+/, ""));
          continue;
        }
        if (pairs.length || list.length) flush();
        text.push(t);
      }
      flush();
      sections.push({ heading, blocks });
      heading = "";
      buf = [];
    };

    for (const line of lines) {
      if (/^#\s+/.test(line) && !/^##\s+/.test(line)) {
        title = line.replace(/^#\s+/, "").trim();
        continue;
      }
      if (/^##\s+/.test(line)) {
        commit();
        heading = line.replace(/^##\s+/, "").trim();
        continue;
      }
      buf.push(line);
    }
    commit();

    const nameBlock = sections
      .find((s) => /^client name$/i.test(s.heading))
      ?.blocks.find((b) => b.type === "text");
    return {
      title,
      clientName:
        nameBlock && nameBlock.type === "text"
          ? nameBlock.text.split("\n")[0]!.trim()
          : null,
      sections,
    };
  }

  // Legacy dump — try structured parse first (may still recover sections)
  const recovered = parseOnboardingDocument(trimmed);
  if (recovered.sections.length >= 3) return recovered;

  return {
    title: "Client Onboarding Document",
    clientName: extractClientNameFromOnboardingText(trimmed),
    sections: [
      {
        heading: "Onboarding brief",
        blocks: [{ type: "text", text: trimmed }],
      },
    ],
  };
}

/** @deprecated prefer parse + format */
export function normalizeOnboardingPdfText(text: string): string {
  return formatOnboardingDocument(parseOnboardingDocument(text));
}
