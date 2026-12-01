import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { harnessKitReference } from '#src/shared/lib/generated-pages.ts';
import { codeTexts, unknownDocsNames } from '#src/shared/model/docs-names.ts';

layer(NodeServices.layer)('unknownDocsNames', (it) => {
  it.effect('finds nothing wrong in a page that names only commands, flags, built-ins, presets, operations and keys that exist', () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;

      const page = Array.join(
        [
          'Run `harness-kit settings sync --root <folder>` or `npx harness-kit config check`, and `harness-kit hook <event>` in a hook.',
          '`harness-kit is not built, so its hooks do not run.` is a message, not a command.',
          '`{ use: \'command-policy\', options: { preset: \'kubectl\' } }`, `{ "use": "jira" }` and the formatter `"preset": "prettier"`.',
          "`contracts.tracker.get_issue` and the configuration's `hookBin`, `gates.derived` and the configuration's `forge` adapter.",
          '```sh\nnpx harness-kit settings check --plugin plugin\n```',
        ],
        '\n\n',
      );

      assert.deepStrictEqual(unknownDocsNames(reference, page), []);
    });
  });

  it.effect('names every command, flag, built-in, preset, operation and key a page gives that does not exist, behind a console prompt too', () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;

      const page = Array.join(
        [
          'Run `harness-kit settings write` and `harness-kit config check --strict`, and `harness-kit lint`.',
          '`{ use: \'branch-names\' }` with `{ "preset": "kubectl-prod" }`.',
          "`contracts.tracker.get_issues` and the configuration's `hookBinary`.",
          '```sh\nharness-kit gates resolve --yaml\n```',
          '```console\n$ npx harness-kit gates list\nnpm test\n```',
        ],
        '\n\n',
      );

      assert.sameMembers(
        [...unknownDocsNames(reference, page)],
        [
          'harness-kit gates resolve has no flag --yaml',
          'harness-kit gates has no command list',
          'harness-kit settings has no command write',
          'harness-kit config check has no flag --strict',
          'harness-kit has no command lint',
          'no built-in Policy or adapter branch-names',
          'no preset kubectl-prod',
          'no operation tracker.get_issues',
          'no configuration key hookBinary',
        ],
      );
    });
  });

  it.effect('reads the code of fenced blocks line by line and the inline code spans outside them', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(codeTexts('a `b` c\n\n```sh\nd `e`\nf\n```\n\n`g`'), ['d `e`', 'f', 'b', 'g']);
    });
  });
});
