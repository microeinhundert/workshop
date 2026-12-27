import { assert } from '@effect/vitest';
import { Array, Function, Result, type Schema, String } from 'effect';

import { requireValidCatalog } from '#src/features/project/model/catalog-rules.ts';
import { DEFAULT_STACKS } from '#src/features/project/model/default-stacks.ts';

/**
 * A valid catalog: one group, an application kind with defaults, a stackless tool kind, and two projects.
 */
export const VALID_CATALOG = {
  groups: {
    platform: {
      docs: {
        space: 'PLAT',
      },
      notify: {
        channel: '#platform',
      },
      tracker: {
        projects: ['PLAT'],
      },
    },
  },
  kinds: {
    app: {
      deploy_branches: ['release/*'],
      gates: ['npm test'],
      stack: 'node',
    },
    tool: {
      stackless: true,
    },
  },
  projects: [
    {
      group: 'platform',
      kind: 'app',
      name: 'api',
    },
    {
      group: 'platform',
      kind: 'tool',
      name: 'scripts',
    },
  ],
} as const satisfies Schema.Json;

/**
 * The problems the given catalog has; none for a valid one.
 */
export const problemsOf = (catalog: Schema.Json) => {
  return Result.match(requireValidCatalog(catalog, DEFAULT_STACKS), {
    onFailure: (problems) => {
      return problems;
    },
    onSuccess: Function.constant(Array.empty<string>()),
  });
};

/**
 * Asserts that every expected problem is reported, each as one line that contains it.
 */
export const assertReports = (problems: readonly string[], expected: readonly string[]) => {
  const missing = Array.filter(expected, (part) => {
    return !Array.some(problems, String.includes(part));
  });

  assert.deepStrictEqual(missing, [], Array.join(problems, '\n'));
};
