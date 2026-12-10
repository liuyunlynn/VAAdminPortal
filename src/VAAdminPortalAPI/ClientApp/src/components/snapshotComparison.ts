import { diffLines } from 'diff';
import { applyEdits, format, parseTree, type ParseError } from 'jsonc-parser';

function formatSnapshot(snapshot: string | null): string {
  if (snapshot === null) return '';
  const errors: ParseError[] = [];
  parseTree(snapshot, errors, { disallowComments: true, allowTrailingComma: false });
  if (errors.length > 0) throw new Error('A snapshot is not valid JSON. The original text is shown.');
  return applyEdits(snapshot, format(snapshot, undefined, { insertSpaces: true, tabSize: 2 }));
}

export function compareSnapshots(beforeSnapshot: string | null, afterSnapshot: string | null) {
  let before = beforeSnapshot ?? '';
  let after = afterSnapshot ?? '';
  try {
    before = formatSnapshot(beforeSnapshot);
    after = formatSnapshot(afterSnapshot);
  } catch (formatError) {
    return {
      before,
      after,
      changes: undefined,
      warning: formatError instanceof Error ? formatError.message : 'Could not format snapshots.',
    };
  }

  const changes = diffLines(before, after, { timeout: 1000, maxEditLength: 10000 });
  return {
    before,
    after,
    changes,
    warning: changes ? null : 'The snapshots are too large to compare. Formatted JSON is shown without highlights.',
  };
}
