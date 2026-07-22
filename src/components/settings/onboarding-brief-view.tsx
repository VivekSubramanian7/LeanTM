"use client";

import { parseStoredOnboardingBrief } from "@/lib/utils/onboarding-pdf";
import type { OnboardingDocument } from "@/lib/utils/onboarding-pdf";

function OnboardingDocView({ doc }: { doc: OnboardingDocument }) {
  if (!doc.sections.length) {
    return <p className="text-muted-foreground">No onboarding brief yet.</p>;
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {doc.title}
        </p>
        {doc.clientName && (
          <p className="mt-1 text-base font-semibold">{doc.clientName}</p>
        )}
      </div>
      {doc.sections.map((section) => {
        // Client name already shown in header when present
        if (/^client name$/i.test(section.heading) && doc.clientName) {
          return null;
        }
        return (
          <section key={section.heading} className="space-y-2">
            <h4 className="border-b pb-1 text-sm font-semibold">
              {section.heading}
            </h4>
            {section.blocks.map((block, i) => {
              if (block.type === "text") {
                return (
                  <p
                    key={i}
                    className="whitespace-pre-wrap text-sm text-muted-foreground"
                  >
                    {block.text}
                  </p>
                );
              }
              if (block.type === "list") {
                return (
                  <ul
                    key={i}
                    className="list-disc space-y-1 pl-5 text-sm text-muted-foreground"
                  >
                    {block.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                );
              }
              return (
                <dl key={i} className="space-y-1.5 text-sm">
                  {block.items.map((row) => (
                    <div
                      key={`${row.label}-${row.value}`}
                      className="grid gap-1 sm:grid-cols-[minmax(10rem,14rem)_1fr]"
                    >
                      <dt className="font-medium text-foreground">
                        {row.label}
                      </dt>
                      <dd className="text-muted-foreground break-words">
                        {row.value.startsWith("http") ? (
                          <a
                            href={row.value}
                            target="_blank"
                            rel="noreferrer"
                            className="underline underline-offset-2"
                          >
                            {row.value}
                          </a>
                        ) : (
                          row.value
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function OnboardingBriefView({ brief }: { brief: string | null }) {
  if (!brief?.trim()) {
    return <p className="text-muted-foreground">No onboarding brief yet.</p>;
  }
  const doc = parseStoredOnboardingBrief(brief);
  return (
    <div className="rounded-md border bg-muted/30 p-4">
      <OnboardingDocView doc={doc} />
    </div>
  );
}
