// The landing page's sections, in one reading column: what is inside the site, what is coming and how it is used.
import type { ReactNode } from 'react';
import { Badge } from '../../../shared/ui/Badge';
import { keys } from '../../../shared/ui/keys';
import { Feature } from './Feature';
import {
  CardsPreview,
  CareerPreview,
  GymkanaPreview,
  NotesPreview,
  StatsPreview,
  TestsPreview,
} from './Previews';
import { sectionsStrings as s } from './strings/Sections.strings';

/** A section of the column: a hairline above, its title and what goes under it. */
export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border py-14" aria-labelledby={id}>
      <h2 id={id} className="font-serif text-3xl font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Inside() {
  const { inside } = s;
  return (
    <Section id="whats-inside" title={inside.title}>
      <p className="mt-3 text-muted">{inside.lead}</p>
      <ul className="mt-4 divide-y divide-border">
        <Feature title={inside.notes.title} preview={<NotesPreview />}>
          {inside.notes.text}
        </Feature>
        <Feature title={inside.cards.title} preview={<CardsPreview />}>
          {inside.cards.text}
        </Feature>
        <Feature title={inside.tests.title} preview={<TestsPreview />}>
          {inside.tests.text}
        </Feature>
        <Feature title={inside.gymkana.title} preview={<GymkanaPreview />}>
          {inside.gymkana.text}
        </Feature>
        <Feature title={inside.stats.title} preview={<StatsPreview />}>
          {inside.stats.text}
        </Feature>
        <Feature title={inside.career.title} preview={<CareerPreview />}>
          {inside.career.text}
        </Feature>
      </ul>
    </Section>
  );
}

export function Coming() {
  const { coming } = s;
  return (
    <Section id="coming-soon" title={coming.title}>
      <p className="mt-3 text-muted">{coming.lead}</p>
      <ul className="mt-8 space-y-6">
        {[coming.courses, coming.summaries, coming.seminars].map((item) => (
          <li key={item.title}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h3 className="text-base font-semibold text-ink">{item.title}</h3>
              <Badge>{s.soon}</Badge>
            </div>
            <p className="mt-1 leading-relaxed text-muted">{item.text}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function HowItIsUsed() {
  return (
    <Section id="how-to-use" title={s.howTo.title}>
      <p className="mt-4 leading-relaxed text-muted">{s.howTo.text(keys('Ctrl+K'))}</p>
    </Section>
  );
}
