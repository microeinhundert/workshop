import { assert, layer } from '@effect/vitest';
import { guideText, PRINT_TIMEOUT } from '@microeinhundert/docs/contribution-files';
import { Array, Effect, pipe, String } from 'effect';

import { unknownDocsNames } from '#src/shared/model/docs-names.ts';
import { docsPages } from '#tests/helpers/docs-files.ts';
import { PrintedReference } from '#tests/helpers/printed-reference.ts';

layer(PrintedReference.layer, {
  timeout: PRINT_TIMEOUT,
})('The docs as they are written', (it) => {
  it.effect("name only the commands, flags, configuration keys and constructors workspace-checks' code has", () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const pages = yield* docsPages;

      const problems = Array.flatMap(pages, (page) => {
        return Array.map(unknownDocsNames(printedReference, page.text), (problem) => {
          return `${page.file}: ${problem}`;
        });
      });

      assert.isAbove(pages.length, 8);
      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('give every built-in constructor a section of the built-in Checks guide', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const guide = yield* guideText('(guides)/built-in-checks.mdx');

      const missing = Array.filter(printedReference.checks, (check) => {
        return !pipe(guide, String.includes(`\n### \`${check.name}\`\n`));
      });

      assert.deepStrictEqual(missing, []);
    });
  });

  it.effect('give every command that runs a row of the command line guide, and every exit code a row', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const guide = yield* guideText('(guides)/command-line.mdx');

      const runnable = Array.filter(printedReference.commands, (command) => {
        return Array.isReadonlyArrayEmpty(command.subcommands);
      });

      const missingCommands = Array.filter(runnable, (command) => {
        return !pipe(guide, String.includes(`| \`${Array.join(Array.drop(command.path, 1), ' ')}\``));
      });

      const missingCodes = Array.filter(printedReference.exitCodes, (exitCode) => {
        return !pipe(guide, String.includes(`| \`${exitCode.code}\``));
      });

      assert.deepStrictEqual(missingCommands, []);
      assert.deepStrictEqual(missingCodes, []);
    });
  });
});
