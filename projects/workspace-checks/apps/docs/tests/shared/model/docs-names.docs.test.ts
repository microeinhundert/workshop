import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { workspaceChecksReference } from '#src/shared/lib/generated-pages.ts';
import { unknownDocsNames } from '#src/shared/model/docs-names.ts';
import { docsPages, guideText } from '#tests/helpers/docs-files.ts';

layer(NodeServices.layer)('The docs as they are written', (it) => {
  it.effect("name only the commands, flags, configuration keys and constructors workspace-checks' code has", () => {
    return Effect.gen(function* () {
      const reference = yield* workspaceChecksReference;
      const pages = yield* docsPages;

      const problems = Array.flatMap(pages, (page) => {
        return Array.map(unknownDocsNames(reference, page.text), (problem) => {
          return `${page.file}: ${problem}`;
        });
      });

      assert.isAbove(pages.length, 8);
      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('give every built-in constructor a section of the built-in Checks guide', () => {
    return Effect.gen(function* () {
      const reference = yield* workspaceChecksReference;
      const guide = yield* guideText('(guides)/built-in-checks.mdx');

      const missing = Array.filter(reference.checks, (check) => {
        return !pipe(guide, String.includes(`\n### \`${check.name}\`\n`));
      });

      assert.deepStrictEqual(missing, []);
    });
  });

  it.effect('give every command that runs a row of the command line guide, and every exit code a row', () => {
    return Effect.gen(function* () {
      const reference = yield* workspaceChecksReference;
      const guide = yield* guideText('(guides)/command-line.mdx');

      const runnable = Array.filter(reference.commands, (command) => {
        return Array.isReadonlyArrayEmpty(command.subcommands);
      });

      const missingCommands = Array.filter(runnable, (command) => {
        return !pipe(guide, String.includes(`| \`${Array.join(Array.drop(command.path, 1), ' ')}\``));
      });

      const missingCodes = Array.filter(reference.exitCodes, (exitCode) => {
        return !pipe(guide, String.includes(`| \`${exitCode.code}\``));
      });

      assert.deepStrictEqual(missingCommands, []);
      assert.deepStrictEqual(missingCodes, []);
    });
  });
});
