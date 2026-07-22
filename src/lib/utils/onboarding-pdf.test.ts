import { describe, it, expect } from "vitest";
import {
  extractClientNameFromOnboardingText,
  formatOnboardingDocument,
  joinPdfPageText,
  parseOnboardingDocument,
  parseStoredOnboardingBrief,
} from "./onboarding-pdf";

/** Real per-page extract shape from Mangalya Catering onboarding PDF (unpdf mergePages:false). */
const REAL_PAGES = [
  `CLIENT ONBOARDING DOCUMENT
Client Name
Mangalya Catering, Bengaluru
USPs of the brand
Years of expertise Since 1984
Started in Bengaluru since 2004 - 20+ years
Products/Services to
be focused
Catering (Main focus)
Event decoration
USPs of the brand -
For content creation
- Main points to highlight : Ontime
delivery, Good food, Hassle free
- Fast moving items : Salad bars, Special
items,
- Local knowledge of Bengaluru of over
20 years
- Bulk supply
- 7000 sq ft Wide spread kitchen space, 3
separate spaces for Veg, Continental,
Non veg
- Efficient and strong staff
- Handles A to Z matters of catering
- Handles 50 to 5000 pax
- Catering to events both corporate and
family events
Target Audience
Elite crowd
www.storycatcreative.com`,
  `Pain Points faced by the client
- Need better sales
- Faced decrease in sales after Covid
- Less inquires through Social media
Scope of Work
Brand Building YES - In and around Bengaluru
Lead Generation NO
Target Area of Promotion:
Google Business Profile NO
Name of Location:
SEO NO
Number of keywords:
Google Ads NO
Deliverables Committed
SM Posters 8 Posters
MG Videos 2 MG/AI videos
Reels 4 Reels | 3 Testimonials
Website Updation No required for now
Others -
www.storycatcreative.com`,
  `Social Media
Platforms
Committed
YES/
NO
Existing Followers
Facebook YES https://www.facebook.com/mangalyaca
tering/photos
Instagram YES https://www.instagram.com/mangalya_
events
LinkedIn YES https://www.linkedin.com/company/ma
ngalya-caterers/
YouTube YES https://www.youtube.com/@mangalya-
theartoffinecater9673
Other Platforms -
Pinterest
YES https://www.pinterest.com/mangalyaca
tering/
AD SPEND AMOUNT
INR 15000/-
Contact details to be included in creatives:
Website https://mangalya.org/
Contact number 9880617261 / 8050516630
Major Competitors Identified by the Client
- No competitors assessed as of now
Additional information
Creative guidelines - Need funky, Attractive creatives
Not required to follow a template, need out of the box designs
www.storycatcreative.com`,
];

const MERGED_ONE_LINE =
  "CLIENT ONBOARDING DOCUMENT Client Name Mangalya Catering, Bengaluru USPs of the brand Years of expertise Since 1984 Products/Services to be focused Catering (Main focus) Target Audience Elite crowd Pain Points faced by the client - Need better sales Scope of Work Brand Building YES Deliverables Committed SM Posters 8 Posters AD SPEND AMOUNT INR 15000/-";

describe("parseOnboardingDocument from real PDF pages", () => {
  it("structures per-page extract into many sections", () => {
    const blob = joinPdfPageText(REAL_PAGES);
    const doc = parseOnboardingDocument(blob);
    expect(doc.clientName).toBe("Mangalya Catering, Bengaluru");
    const headings = doc.sections.map((s) => s.heading);
    expect(headings).toEqual(
      expect.arrayContaining([
        "USPs of the brand",
        "Products/Services to be focused",
        "USPs of the brand — For content creation",
        "Target Audience",
        "Pain Points faced by the client",
        "Scope of Work",
        "Deliverables Committed",
        "Social Media Platforms Committed",
        "AD SPEND AMOUNT",
        "Contact details to be included in creatives",
      ])
    );

    const scope = doc.sections.find((s) => s.heading === "Scope of Work");
    const pairs = scope?.blocks.find((b) => b.type === "pairs");
    expect(pairs?.type).toBe("pairs");
    if (pairs?.type === "pairs") {
      expect(pairs.items.some((i) => i.label === "Brand Building")).toBe(true);
    }

    const stored = formatOnboardingDocument(doc);
    expect(stored.startsWith("# Client Onboarding Document")).toBe(true);
    expect(stored).toContain("## Deliverables Committed");
    expect(stored).toContain("**SM Posters:**");

    const again = parseStoredOnboardingBrief(stored);
    expect(again.sections.length).toBeGreaterThan(8);
  });

  it("recovers structure from collapsed one-line merge", () => {
    const doc = parseOnboardingDocument(MERGED_ONE_LINE);
    expect(doc.clientName).toBe("Mangalya Catering, Bengaluru");
    expect(doc.sections.length).toBeGreaterThanOrEqual(4);
  });
});

describe("extractClientNameFromOnboardingText", () => {
  it("reads Client Name", () => {
    expect(
      extractClientNameFromOnboardingText(joinPdfPageText(REAL_PAGES))
    ).toBe("Mangalya Catering, Bengaluru");
  });
});
