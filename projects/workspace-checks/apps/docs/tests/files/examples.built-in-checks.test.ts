import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Function, pipe, String, Struct } from 'effect';

import { type ExampleFiles, exampleFiles, exampleRepository, exampleText, runExample, withConfig } from '#tests/helpers/example-repository.ts';

/**
 * The folder of the examples of the built-in Checks, one folder per page.
 */
const FOLDER = 'built-in-checks';

/**
 * The Checks a page shows, and the page's folder of examples.
 */
interface CheckPage {
  readonly checks: readonly string[];
  readonly page: string;
}

/**
 * The pages of the built-in Checks. `docs-names.docs.test.ts` holds that each Check of the code has its example there.
 */
const PAGES: readonly CheckPage[] = [
  {
    checks: ['location', 'nesting', 'name', 'dependency', 'entry-module'],
    page: 'workspaces',
  },
  {
    checks: ['mention', 'retired-name', 'repository-name'],
    page: 'names',
  },
  {
    checks: ['project-files', 'broken-link'],
    page: 'files-and-links',
  },
  {
    checks: ['unused-exports', 'mcp-parity', 'vite-plus-pins'],
    page: 'code-and-tools',
  },
];

/**
 * Every Check with the page that shows it.
 */
const CHECKS = Array.flatMap(PAGES, ({ checks, page }) => {
  return Array.map(checks, (check) => {
    return {
      check,
      page,
    };
  });
});

/**
 * A case makes a git repository and starts the command, up to eight tenths of a second alone.
 */
const COMMAND_TIMEOUT = Duration.toMillis(Duration.seconds(8));

/**
 * The files every example of a page starts from, its configuration included.
 */
const baseOf = Effect.fnUntraced(function* (page: string) {
  const files = yield* exampleFiles(`${FOLDER}/${page}/base`);

  return yield* withConfig(files, `${FOLDER}/${page}/workspace-checks.config.ts`);
});

/**
 * What `check` prints after the line that counts the Violations.
 */
const afterSummary = (printed: string): string => {
  return pipe(printed, String.split('\n\n'), Array.drop(1), Array.join('\n\n'));
};

layer(NodeServices.layer)('The examples of the built-in Checks', (it) => {
  it.effect.each(CHECKS)(
    '$check prints the Violations its example shows',
    ({ check, page }) => {
      return Effect.gen(function* () {
        const base = yield* baseOf(page);
        const broken = yield* exampleFiles(`${FOLDER}/${page}/${check}/broken`);
        const root = yield* exampleRepository(Struct.assign(base, broken));
        const run = yield* runExample(root, ['check', '--check', check]);
        const expected = yield* exampleText(`${FOLDER}/${page}/${check}/violation.txt`);

        assert.strictEqual(afterSummary(run.printed), expected);
        assert.strictEqual(run.exitCode, 1);
      });
    },
    COMMAND_TIMEOUT,
  );

  it.effect.each(PAGES)(
    'the page $page passes with every fix applied',
    ({ checks, page }) => {
      return Effect.gen(function* () {
        const base = yield* baseOf(page);

        const fixed = yield* Effect.reduce(checks, Function.constant<ExampleFiles>(base), (files, check) => {
          return Effect.map(exampleFiles(`${FOLDER}/${page}/${check}/fixed`), (added) => {
            return Struct.assign(files, added);
          });
        });

        const root = yield* exampleRepository(fixed);
        const run = yield* runExample(root, ['check']);

        assert.strictEqual(run.printed, `workspace-checks check passed: ${checks.length} Checks ran, 0 Violations found, every one in the baseline.\n`);
        assert.strictEqual(run.exitCode, 0);
      });
    },
    COMMAND_TIMEOUT,
  );
});
