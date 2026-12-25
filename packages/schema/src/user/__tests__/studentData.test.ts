// What `/api/rpc` takes: the names on its lists and the arguments of each read and write.
import { describe, expect, it } from 'vitest';
import {
  CardSync,
  FunctionArgs,
  STUDENT_FUNCTIONS,
  STUDENT_ROWS,
  isStudentFunction,
  isStudentRows,
} from '../studentData';

describe('the names a student’s page may ask for', () => {
  it('only those of the lists, each on one of the two', () => {
    expect(isStudentFunction('record_review')).toBe(true);
    expect(isStudentRows('read_cards')).toBe(true);
    for (const name of ['purge_deleted_accounts', 'card_states', 'toString', '__proto__', '']) {
      expect([isStudentFunction(name), isStudentRows(name)], name).toEqual([false, false]);
    }
    expect(STUDENT_FUNCTIONS.filter(isStudentRows)).toEqual([]);
    expect(new Set(STUDENT_FUNCTIONS).size).toBe(STUDENT_FUNCTIONS.length);
  });
});

describe('the arguments', () => {
  it('of a function are named as its parameters can be', () => {
    expect(FunctionArgs.safeParse({ p_deck_ids: ['1'], p: null }).success).toBe(true);
    for (const args of [{ 'a"b': 1 }, { 'a => 1, b': 1 }, { A: 1 }, [], null]) {
      expect(FunctionArgs.safeParse(args).success, JSON.stringify(args)).toBe(false);
    }
  });

  it('of the rows: no list asks for more than the database gives at once', () => {
    const { args } = STUDENT_ROWS.read_open_rounds;
    expect([1, 1000].map((limit) => args.safeParse({ limit }).success)).toEqual([true, true]);
    expect([0, 1001, 1.5].map((limit) => args.safeParse({ limit }).success)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it('the card sync is a number of up to 15 digits', () => {
    expect(['0', '123456789012345'].every((v) => CardSync.safeParse(v).success)).toBe(true);
    expect(['', '-1', '1.5', '1234567890123456'].some((v) => CardSync.safeParse(v).success)).toBe(
      false,
    );
  });
});
