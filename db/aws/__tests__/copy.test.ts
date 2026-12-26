// Which columns are copied from Supabase, and when it stops instead of losing one.
import { expect, it } from 'vitest';
import { tablesToCopy } from '../copy';
import type { Table } from '../copy';

const table = (columns: string[], optional: string[] = [], name = 'public.notes'): Table => ({
  name,
  columns,
  optional,
});

it('leaves out only what the target added and can be empty', () => {
  const source = [table(['id', 'title'], ['title'])];
  const target = [table(['id', 'title', 'to_guid'], ['title', 'to_guid'])];
  expect(tablesToCopy(source, target)).toEqual([table(['id', 'title'], ['title', 'to_guid'])]);
});

it.each([
  ['a column the target needs', [table(['id'])], [table(['id', 'title'])]],
  ['a column the target lacks', [table(['id', 'title'], ['title'])], [table(['id'])]],
  ['a table the target lacks', [table(['id']), table(['id'], [], 'public.x')], [table(['id'])]],
  ['a table the source lacks', [table(['id'])], [table(['id']), table(['id'], [], 'public.x')]],
])('stops at %s', (_what, source, target) => {
  expect(() => tablesToCopy(source, target)).toThrow('Not the same tables');
});
