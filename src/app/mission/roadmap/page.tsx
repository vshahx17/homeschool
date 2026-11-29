import { Card, PageTitle } from "@/components/parent/Card";
import { AVATAR_BG } from "@/components/ui/Avatar";
import { CURRICULUM_OUTLINE } from "@/lib/curriculum-outline";
import { SUBJECTS } from "@/lib/types";

export default function Roadmap() {
  return (
    <>
      <PageTitle title="Subject roadmap" subtitle="Year 1 scope (advanced Grade 2–3): Subjects → Chapters → Pearls → Chapter OSCE." />
      <div className="grid gap-5 md:grid-cols-2">
        {SUBJECTS.map((s) => (
          <Card key={s.slug} title={s.title} aside={<span className={`h-3 w-3 rounded-full ${AVATAR_BG[s.color]}`} aria-hidden />}>
            <ol className="space-y-3">
              {CURRICULUM_OUTLINE[s.slug].map((ch, i) => (
                <li key={ch.title}>
                  <p className="text-sm font-medium">
                    Ch {i + 1}. {ch.title}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-soft">{ch.pearls.join(" · ")}</p>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      </div>
    </>
  );
}
