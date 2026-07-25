import { describe, it, expect } from "vitest";
import {
  parseCalendarDate,
  buildTaskTitle,
  extractBriefId,
  parseContentCalendarText,
  matchClientByName,
  splitCreativeAndBrief,
} from "./content-calendar";

/** Approximate text extract from Retort Chef Mangalya August calendar PDF. */
const SAMPLE = `
CLIENT CONTENT CALENDAR
Client Name
Retort Chef Mangalya
Calendar Cycle
Start Date: August 1 End Date: August 31
Content Calendar
No Date Creative Brief
1 1 Aug 2026 SM Poster Retort Chef Mangalya | SM 1 |
Poster | Creative Focus on
Branding | (GRID- 3 poster)
Minimal Content
2 3 Aug 2026 MG Retort Chef Mangalya | MG 1 | Is 1–2
minutes enough to prepare a
meal?
Retort Technology | English |
3 5 Aug 2026 SM Poster Retort Chef Mangalya | SM 2 |
Poster | Creative Focusing on
Branding | Authentic Kerala
Non-Vegetarian Dishes and
Vegetarian Dishes | English |
4 7 Aug 2026 AI Video Retort Chef Mangalya | AI Videos |
AI 1 | A mother sends Retort meals
to her daughter studying in the
UK. | Emotional Branding | English
|
5 11 Aug 2026 SM Poster Retort Chef Mangalya | SM 3 |
Poster | Creative Focusing on
branding |
- No added preservatives
- Made with natural
ingredients
- Shelf life of up to 1 year
| English |
-- 1 of 3 --
6 13 Aug 2026 AI Video Retort Chef Mangalya | AI Videos |
AI 2 | A boyfriend surprises his
girlfriend with her favorite Retort
meal at the railway station before
she begins her journey.
| Emotional Branding | English |
7 17 Aug 2026 SM Poster Retort Chef Mangalya | SM 4 |
Poster | Creative Focusing on
Branding | No cooking required
,Saves time during busy schedules
,Easy for anyone to prepare |
English |
8 19 Aug 2026 MG Retort Chef Mangalya | MG 2 | Use
Main 4 or 5 USPs | English |
9 21 Aug 2026 AI Video Retort Chef Mangalya | AI 1 | AI
Video 3 | Make Your Bachelor
Party More Memorable with
Delicious Retort-Packed Kerala
Food | English |
10 24 Aug 2026 SM Poster Retort Chef Mangalya | SM 5 |
Poster | Creative Focusing
Branding |Every great meal begins
with a story. From the trusted
legacy of Mangalya Caters English
|
11 27 Aug 2026 SM Poster Retort Chef Mangalya | SM 6 |
Poster | Creative Focusing
Branding | Spend your time with
the people you love, not in the
kitchen.| English |
12 29 Aug 2026 AI Video Retort Chef Mangalya | AI 1 | AI
Video 4 | Idea : Long Office Hours?
Meal Prep Made Easy with Retort.
| English |
SPECIAL DAYS
12 Aug 2026 SM Poster International Youth Day
15 Aug 2026 SM Poster Independence Day
26 Aug 2026 SM Poster Onam
Storycat Creative
-- 3 of 3 --
`;

describe("parseCalendarDate", () => {
  it("parses day month year (Mangalya)", () => {
    expect(parseCalendarDate("1 Aug 2026")).toBe("2026-08-01");
    expect(parseCalendarDate("15 Aug 2026")).toBe("2026-08-15");
  });
  it("parses month day year (Avansa)", () => {
    expect(parseCalendarDate("Jul 25, 2026")).toBe("2026-07-25");
    expect(parseCalendarDate("Aug 3, 2026")).toBe("2026-08-03");
  });
});

describe("buildTaskTitle / extractBriefId", () => {
  it("uses SM id", () => {
    expect(extractBriefId("Retort | SM 1 | Poster", "SM Poster")).toBe("SM 1");
    expect(buildTaskTitle("SM Poster", "x | SM 2 | y")).toBe("SM Poster — SM 2");
  });
  it("uses AI id", () => {
    expect(extractBriefId("AI Videos | AI 1 | story", "AI Video")).toBe("AI 1");
  });
  it("uses Reel / MG Video ids", () => {
    expect(extractBriefId("Avansa | Reel 1 | story", "Reel")).toBe("Reel 1");
    expect(extractBriefId("Avansa | MG Video 1 | x", "MG Video")).toBe("MG Video 1");
  });
});

/** Approximate single-line extract from Avansa Future Energy calendar PDF. */
const AVANSA_SAMPLE = `
CLIENT CONTENT CALENDAR Client Name Avansa Future Energy Calendar Cycle Start Date: July 24 End Date: August 23 Content Calendar No Date Creative Brief 1 Jul 25, 2026 SM Poster Avansa Future Energy | SM 1 | Poster | Creative Focus on Branding | English | 2 Jul 28, 2026 Reel Avansa Future Energy | Reel 1 | Product highlight | English | 3 Aug 3, 2026 MG Video Avansa Future Energy | MG Video 1 | Explainer | English | 4 Aug 5, 2026 SM Poster Avansa Future Energy | SM 2 | Poster | English | 5 Aug 8, 2026 AI Video Avansa Future Energy | AI Videos | AI 1 | Story | English | 6 Aug 10, 2026 MG Avansa Future Energy | MG 1 | Tip | English | 7 Aug 12, 2026 Reel Avansa Future Energy | Reel 2 | Behind scenes | English | 8 Aug 15, 2026 SM Poster Avansa Future Energy | SM 3 | Poster | English | 9 Aug 17, 2026 AI Video Avansa Future Energy | AI Videos | AI 2 | Story | English | 10 Aug 19, 2026 SM Poster Avansa Future Energy | SM 4 | Poster | English | 11 Aug 21, 2026 Reel Avansa Future Energy | Reel 3 | CTA | English | Special Days 1 15 Aug 2026 SM Poster Independence Day | Festive creative | English |
`;

describe("parseContentCalendarText", () => {
  it("extracts client and ~15 drafts from multiline sample", () => {
    const { clientName, drafts, errors } = parseContentCalendarText(SAMPLE);
    expect(clientName).toBe("Retort Chef Mangalya");
    expect(drafts.length).toBe(15);
    expect(errors.filter((e) => e.startsWith("Could not")).length).toBe(0);

    expect(drafts[0]).toMatchObject({
      dueDate: "2026-08-01",
      creative: "SM Poster",
      title: "SM Poster — SM 1",
    });
    expect(drafts[1]).toMatchObject({
      dueDate: "2026-08-03",
      creative: "MG",
      title: "MG — MG 1",
    });
    expect(drafts[3]).toMatchObject({
      dueDate: "2026-08-07",
      creative: "AI Video",
    });
    expect(drafts[3]!.title).toContain("AI");

    const specials = drafts.filter((d) =>
      /Youth Day|Independence|Onam/.test(d.description)
    );
    expect(specials).toHaveLength(3);
    expect(specials[1]).toMatchObject({
      dueDate: "2026-08-15",
      title: "SM Poster — Independence Day",
    });
  });

  it("parses single-line PDF extract (unpdf mergePages)", () => {
    const single = SAMPLE.replace(/\s+/g, " ").trim();
    const { clientName, drafts } = parseContentCalendarText(single);
    expect(clientName).toBe("Retort Chef Mangalya");
    expect(drafts.length).toBe(15);
    expect(drafts[0]?.dueDate).toBe("2026-08-01");
    expect(drafts[11]?.dueDate).toBe("2026-08-29");
    expect(drafts[14]?.description).toContain("Onam");
  });

  it("parses Avansa-style month-day dates and Reel / MG Video creatives", () => {
    const { clientName, drafts, errors } = parseContentCalendarText(AVANSA_SAMPLE);
    expect(clientName).toBe("Avansa Future Energy");
    expect(drafts.length).toBe(12);
    expect(errors.filter((e) => e.startsWith("Could not")).length).toBe(0);
    expect(drafts[0]).toMatchObject({
      dueDate: "2026-07-25",
      creative: "SM Poster",
      title: "SM Poster — SM 1",
    });
    expect(drafts[1]).toMatchObject({
      dueDate: "2026-07-28",
      creative: "Reel",
      title: "Reel — Reel 1",
    });
    expect(drafts[2]).toMatchObject({
      dueDate: "2026-08-03",
      creative: "MG Video",
      title: "MG Video — MG Video 1",
    });
    const special = drafts.find((d) => d.description.includes("Independence"));
    expect(special).toMatchObject({
      dueDate: "2026-08-15",
      title: "SM Poster — Independence Day",
    });
  });

  it("parses free-form creatives (carousel, testimonial, ai, poster)", () => {
    const intimate = `
CLIENT CONTENT CALENDAR Client Name INTIMATE MATRIMONY Calendar Cycle
Start Date: June 22 End Date: July 21 Content Calendar No Date Creative Brief
1 Jun 22, 2026 SM POSTER Intimate Matrimony | Post 1 | link
2 Jun 25, 2026 SM Carousel Intimate Matrimony | Post 2 | Iconic proposal
3 Jun 26, 2026 TESTIMONIAL To be given by the client
4 Jul 1, 2026 Ai Intimate Matrimony | Ai | reel link
5 Jul 2, 2026 Carousel Intimate Matrimony| Post 4 | Connect
6 Jul 18, 2026 poster Intimate Matrimony| Post 8 | pinterest
Special Days
1 July 7 Sm poster World chocolate day
Storycat Creative
`;
    const { clientName, drafts, errors } = parseContentCalendarText(intimate);
    expect(clientName).toBe("INTIMATE MATRIMONY");
    expect(drafts).toHaveLength(7);
    expect(drafts.map((d) => d.creative)).toEqual([
      "SM POSTER",
      "SM Carousel",
      "TESTIMONIAL",
      "Ai",
      "Carousel",
      "poster",
      "Sm poster",
    ]);
    expect(drafts[2]).toMatchObject({
      dueDate: "2026-06-26",
      description: "To be given by the client",
    });
    // Yearless special-day dates are left empty for the user to fill in
    expect(drafts[6]).toMatchObject({
      dueDate: "",
      dateRaw: "July 7",
      description: "World chocolate day",
    });
    expect(errors.some((e) => /July 7/.test(e))).toBe(true);
  });
});

describe("splitCreativeAndBrief", () => {
  it("splits on client name and to-be-given briefs", () => {
    expect(
      splitCreativeAndBrief(
        "SM Carousel Intimate Matrimony | Post 2 | x",
        "Intimate Matrimony"
      )
    ).toEqual({
      creative: "SM Carousel",
      brief: "Intimate Matrimony | Post 2 | x",
    });
    expect(
      splitCreativeAndBrief("TESTIMONIAL To be given by the client", "X")
    ).toEqual({
      creative: "TESTIMONIAL",
      brief: "To be given by the client",
    });
  });
});

describe("match helpers", () => {
  it("matches client by name", () => {
    expect(
      matchClientByName("Retort Chef Mangalya", [
        { id: "c1", name: "retort chef mangalya" },
      ])?.id
    ).toBe("c1");
    expect(matchClientByName("New Co", [{ id: "c1", name: "Other" }])).toBeNull();
  });
});
