import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareSnapshots } from '../src/components/snapshotComparison.ts';

test('formats JSON without changing large integers and highlights changed lines', () => {
  const result = compareSnapshots(
    '{"version":18446744073709551615,"name":"old"}',
    '{"version":18446744073709551615,"name":"new","added":true}',
  );
  assert.match(result.before, /18446744073709551615/);
  assert.match(result.after, /18446744073709551615/);
  assert.ok(result.changes?.some((part) => part.removed && part.value.includes('"old"')));
  assert.ok(result.changes?.some((part) => part.added && part.value.includes('"new"')));
  assert.equal(result.warning, null);
});

test('handles a missing before snapshot as an addition', () => {
  const result = compareSnapshots(null, '{"id":"created"}');
  assert.equal(result.before, '');
  assert.ok(result.changes?.some((part) => part.added && part.value.includes('"created"')));
});

test('shows invalid snapshot text with an explicit warning', () => {
  const result = compareSnapshots('not json', '{"valid":true}');
  assert.equal(result.before, 'not json');
  assert.match(result.warning ?? '', /not valid JSON/);
  assert.equal(result.changes, undefined);
});
