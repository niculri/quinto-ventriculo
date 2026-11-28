// Where a study screen goes back to: the deck's page, or the gymkana's when its page opened it.
import { describe, expect, it } from 'vitest';
import { GYM_CATALOG, GYM_PAGE } from '../../../../test/fixtures/gymkana';
import { gymkanaDeck } from '../../../catalog/model/gymkana';
import { buildAnkiTree } from '../../../catalog/model/tree';
import { studyExit } from '../exit';

const gymkana = gymkanaDeck(buildAnkiTree(GYM_CATALOG), 'anatomia-2/certamen-2')!;

describe('studyExit', () => {
  it('goes to the deck, named as its assessment', () => {
    expect(studyExit(gymkana, new URLSearchParams())).toEqual({
      to: '/semesters/2/courses/anatomia-2/anki/certamen-2/gymkana',
      label: 'Anatomía II · Certamen 2',
      button: 'Volver al mazo',
    });
  });

  it('goes to the gymkana’s page when it opened the screen', () => {
    expect(studyExit(gymkana, new URLSearchParams('from=gymkana'))).toEqual({
      to: GYM_PAGE,
      label: 'Gymkana',
      button: 'Volver a la gymkana',
    });
  });
});
