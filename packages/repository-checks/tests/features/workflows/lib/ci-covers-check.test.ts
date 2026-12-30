import { assert, describe, it } from '@effect/vitest';

import { checksMissingFromCi } from '#src/features/workflows/lib/ci-covers-check.ts';
import type { Workflow } from '#src/features/workflows/model/workflow.ts';

/**
 * A CI workflow whose one job runs two `turbo run` commands and `turbo boundaries`.
 */
const CI: Workflow = {
  jobs: {
    tasks: {
      steps: [
        {
          run: 'npx turbo run fmt:check lint --concurrency=100%',
        },
        {
          run: 'npx turbo boundaries',
        },
        {
          run: 'npx turbo run test:coverage --concurrency=1 --\n--shard=1/4',
        },
      ],
    },
  },
};

describe('checksMissingFromCi', () => {
  it('passes a check script whose tasks CI runs, its tests as `test:coverage` and its boundaries as `turbo boundaries`', () => {
    assert.deepStrictEqual(checksMissingFromCi('turbo run fmt:check lint test --continue=dependencies-successful && turbo boundaries', CI), []);
  });

  it('reads a task whose name has a hyphen, and those after it', () => {
    assert.deepStrictEqual(checksMissingFromCi('turbo run test:every-page lint settings:check --concurrency=34%', CI), ['test:every-page', 'settings:check']);
  });

  it('names each task of the check script, and its boundaries, that no step of CI runs', () => {
    const ci: Workflow = {
      jobs: {
        tasks: {
          steps: [
            {
              run: 'npx turbo run lint',
            },
          ],
        },
      },
    };

    assert.deepStrictEqual(checksMissingFromCi('turbo run fmt:root:check lint test --output-logs=errors-only && turbo boundaries', ci), ['fmt:root:check', 'test:coverage', 'boundaries']);
  });
});
