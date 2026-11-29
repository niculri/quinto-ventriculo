// Tests who is chosen to move in «Acceso», how a move is undone and how many accounts exist, without React.
import { describe, expect, it } from 'vitest';
import type { AccessInvite } from '../../api/repository';
import { accountCount, chosenInvites, listChoiceState, undoMoves, withChosen } from '../access';

const person = (email: string): AccessInvite => ({
  email,
  list: 'Curso',
  note: null,
  invitedBy: null,
  invitedAt: '2026-11-01T12:00:00.000Z',
  admin: false,
  hasAccount: false,
  lastSeenAt: null,
});
const COURSE = ['a', 'b', 'c'].map((x) => person(`${x}@ug.uchile.cl`));

describe('who is chosen, without React', () => {
  const people = COURSE;

  it('a list is all, some or none chosen', () => {
    expect(listChoiceState(people, new Set())).toBe('none');
    expect(listChoiceState(people, new Set([people[0]!.email]))).toBe('some');
    expect(listChoiceState(people, new Set(people.map((p) => p.email)))).toBe('all');
  });

  it('adding and taking out, and only who is still invited, in the report’s order', () => {
    const chosen = withChosen(
      new Set(['fuera@ug.uchile.cl']),
      [people[2]!.email, people[0]!.email],
      true,
    );
    expect(chosenInvites(people, chosen)).toEqual([people[0]!.email, people[2]!.email]);
    expect([...withChosen(chosen, [people[0]!.email], false)]).not.toContain(people[0]!.email);
  });

  it('undoing sends each one back to the list they left', () => {
    expect(
      undoMoves([
        { email: 'a@ug.uchile.cl', from: 'Curso', to: 'Equipo' },
        { email: 'b@ug.uchile.cl', from: 'Otra', to: 'Equipo' },
      ]),
    ).toEqual([
      { email: 'a@ug.uchile.cl', list: 'Curso' },
      { email: 'b@ug.uchile.cl', list: 'Otra' },
    ]);
  });
});

describe('accountCount', () => {
  it('the invited with an account, those without an invitation and the blocked not invited, once each', () => {
    const blocked = (email: string, hasAccount: boolean) => ({
      email,
      reason: null,
      blockedBy: 'demo@ug.uchile.cl',
      blockedAt: '2026-11-20T12:00:00.000Z',
      hasAccount,
    });
    expect(
      accountCount({
        openToDomain: true,
        lists: [],
        invited: [{ ...person('a@ug.uchile.cl'), hasAccount: true }, person('b@ug.uchile.cl')],
        accountsWithoutInvite: [
          { email: 'c@ug.uchile.cl', createdAt: '2026-11-01', lastSeenAt: null },
        ],
        blocked: [
          blocked('a@ug.uchile.cl', true),
          blocked('d@ug.uchile.cl', true),
          blocked('e@ug.uchile.cl', false),
        ],
        owner: null,
        youAreOwner: false,
      }),
    ).toBe(3);
  });
});
