// A label with the words searched in bold, over the highlighter's yellow.
import { highlightParts } from '../model/highlight';

export function Highlighted({ text, query }: { text: string; query: string }) {
  return highlightParts(text, query).map((part) =>
    part.bold ? (
      <b
        key={part.at}
        className="rounded-[3px] bg-[rgba(250,204,21,.5)] px-0.5 font-semibold text-ink"
      >
        {part.text}
      </b>
    ) : (
      <span key={part.at}>{part.text}</span>
    ),
  );
}
