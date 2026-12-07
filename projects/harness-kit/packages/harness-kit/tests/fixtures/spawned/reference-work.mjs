import { createHash } from 'node:crypto';

/**
 * The work the startup test measures next to the hook (`runReferenceCpuIn` of `tests/helpers/bundled-bin.ts`): sorting,
 * serialising and hashing tens of thousands of rows, with no code of the kit. It takes about 75 ms of CPU time on an
 * idle machine, Node's start included. It sets the exit code to 1 when its own result does not check out, so that a run
 * that did not do the work is not taken for a measurement.
 */
const rows = Array.from(
  {
    length: 40_000,
  },
  (_, index) => {
    return {
      id: (index * 2_654_435_761) % 1_000_003,
      name: `row-${index}`,
      tags: ['a', 'b', String(index % 7)],
    };
  },
);

rows.sort((left, right) => {
  return left.id - right.id;
});

/**
 * The rows as text.
 */
const text = JSON.stringify(rows);

/**
 * The rows read back from the text.
 *
 * @type {unknown}
 */
const parsed = JSON.parse(text);

if (!Array.isArray(parsed) || parsed.length !== rows.length || createHash('sha256').update(text).digest('hex').length !== 64) {
  process.exitCode = 1;
}
