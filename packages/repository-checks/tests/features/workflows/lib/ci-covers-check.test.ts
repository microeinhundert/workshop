import { assert, describe, it } from '@effect/vitest';

import { checksMissingFromCi } from '#src/features/workflows/lib/ci-covers-check.ts';
import type { Workflow } from '#src/features/workflows/model/workflow.ts';

/**
 * A CI workflow whose one job runs several scripts at once and two by themselves.
 */
const CI: Workflow = {
  jobs: {
    tasks: {
      steps: [
        {
          run: "EVERY='fmt:check lint' npx vp run --no-bail --log grouped every",
        },
        {
          run: 'npx vp run -r --concurrency-limit 1 --log grouped test:coverage\n--shard=1/4',
        },
        {
          run: 'npx vp run test:every-page',
        },
      ],
    },
  },
};

describe('checksMissingFromCi', () => {
  it('passes a check script whose scripts CI runs, its tests as `test:coverage`', () => {
    assert.deepStrictEqual(checksMissingFromCi("EVERY='fmt:check lint test test:every-page' VITEST_MAX_WORKERS=4 vp run --no-bail every", CI), []);
  });

  it('reads a script whose name has a hyphen, and those after it', () => {
    assert.deepStrictEqual(checksMissingFromCi("EVERY='test:model-checks lint settings:check' vp run every", CI), ['test:model-checks', 'settings:check']);
  });

  it.each([
    {
      named: "EVERY='lint knip'",
    },
    {
      named: 'EVERY="lint knip"',
    },
    {
      named: 'EVERY=knip',
    },
    {
      named: "export EVERY='lint knip';",
    },
  ])('reads the scripts $named names, however they are quoted', ({ named }) => {
    assert.deepStrictEqual(checksMissingFromCi(`${named} vp run every`, CI), ['knip']);
  });

  it.each([
    {
      line: "EVERY='lint knip' npx vp run test:every-page",
      title: 'a task whose name holds `every`',
    },
    {
      line: "EVERY='lint knip' npx vp run build && echo every",
      title: 'another task, before a command that says `every`',
    },
    {
      line: "# EVERY='lint knip' npx vp run every",
      title: 'nothing, as a comment',
    },
  ])('counts no script of `EVERY` for a step that runs $title', ({ line }) => {
    const ci: Workflow = {
      jobs: {
        tasks: {
          steps: [
            {
              run: line,
            },
          ],
        },
      },
    };

    assert.deepStrictEqual(checksMissingFromCi("EVERY='lint  knip ' vp run every", ci), ['lint', 'knip']);
  });

  it('reads the script after a short flag that takes a value', () => {
    assert.deepStrictEqual(checksMissingFromCi('vp run -F @house/kit knip', CI), ['knip']);
  });

  it('counts a run of `every` that names no script as covered by no step', () => {
    const ci: Workflow = {
      jobs: {
        tasks: {
          steps: [
            {
              run: 'npx vp run every',
            },
          ],
        },
      },
    };

    assert.deepStrictEqual(checksMissingFromCi('vp run every', ci), ['every']);
  });

  it('names each script of the check script that no step of CI runs', () => {
    const ci: Workflow = {
      jobs: {
        tasks: {
          steps: [
            {
              run: 'npx vp run -r lint',
            },
          ],
        },
      },
    };

    assert.deepStrictEqual(checksMissingFromCi('vp run fmt:root:check && vp run -r lint && vp run -r --concurrency-limit 3 test', ci), ['fmt:root:check', 'test:coverage']);
  });
});
