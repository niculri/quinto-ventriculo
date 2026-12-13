// The row of answer buttons under a revealed card: it marks when the pointer has moved over it, so that no button
// starts lit by a pointer that was only left where «Mostrar respuesta» was.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ANSWER_ROW } from './ratings';

export function AnswerRow({ columns, children }: { columns: string; children: ReactNode }) {
  const [moved, setMoved] = useState(false);
  return (
    <div
      className={`${ANSWER_ROW} ${columns}`}
      data-moved={moved ? '' : undefined}
      onPointerMove={() => setMoved(true)}
    >
      {children}
    </div>
  );
}
