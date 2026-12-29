import { assert, layer } from '@effect/vitest';
import { keywordsOf, propertiesOf } from '@microeinhundert/docs/generators';
import { guideText, PRINT_TIMEOUT } from '@microeinhundert/docs/testing';
import { Array, Effect, Function, Option, pipe, Record, String } from 'effect';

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

  it.effect('give every built-in constructor a section with its example and options, which the table of problems links to', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const table = yield* guideText('(guides)/built-in-checks/index.mdx');

      const guides = yield* Effect.forEach(
        ['workspaces', 'names', 'files-and-links', 'code-and-tools'],
        (page) => {
          return guideText(`(guides)/built-in-checks/${page}.mdx`);
        },
        {
          concurrency: 1,
        },
      );

      const sections = pipe(guides, Array.flatMap(String.split('\n### ')));

      const missing = Array.flatMap(printedReference.checks, ({ name, options }) => {
        const section = pipe(Array.findFirst(sections, String.startsWith(`\`${name}\`\n`)), Option.getOrElse(Function.constant('')));

        const sought = Array.map(Record.keys(propertiesOf(keywordsOf(options))), (option) => {
          return `\`${option}\``;
        });

        const absent = Array.filter([...sought, `/${name}/violation.txt`], (text) => {
          return !pipe(section, String.includes(text));
        });

        if (pipe(table, String.includes(`#${name})`))) {
          return absent;
        }

        return [...absent, `a row for ${name}`];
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
