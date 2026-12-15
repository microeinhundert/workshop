import { assert, layer } from '@effect/vitest';
import { PRINT_TIMEOUT } from '@microeinhundert/docs/contribution-files';
import { Array, Effect, pipe, String } from 'effect';

import { referencePages } from '#src/shared/model/reference/reference-pages.ts';
import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';
import { PrintedReference } from '#tests/helpers/printed-reference.ts';

/**
 * The text of the page generated from a reference at the given path below `content/docs/`. The test reads the
 * reference, which runs workspace-checks' printer, once and passes it in.
 */
const pageText = Effect.fn('pageText')(function* (reference: WorkspaceChecksReference, file: string) {
  const pages = yield* referencePages(reference);

  const page = yield* Effect.fromOption(
    Array.findFirst(pages, (candidate) => {
      return candidate.file === file;
    }),
  );

  return page.text;
});

layer(PrintedReference.layer, {
  timeout: PRINT_TIMEOUT,
})('referencePages', (it) => {
  it.effect('writes a section for every command of the command line, with its flags, and the exit codes', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const text = yield* pageText(printedReference, 'reference/cli.mdx');

      const missing = Array.filter(printedReference.commands, (command) => {
        return !pipe(text, String.includes(`## \`${Array.join(command.path, ' ')}\``));
      });

      assert.deepStrictEqual(missing, []);
      assert.include(text, '## `workspace-checks baseline sync`');
      assert.include(text, '| `--json` | `boolean` | no | Print the result as one JSON value');
      assert.include(text, '## Exit codes');
      assert.match(text, /\| `0` \| The command passed/u);
      assert.match(text, /\| `1` \| `check` found a new Violation/u);
      assert.match(text, /\| `2` \| The command could not check the repository/u);
    });
  });

  it.effect('writes every key of workspace-checks.config.ts with its type, whether it is required and its description', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const text = yield* pageText(printedReference, 'reference/configuration.mdx');

      assert.include(text, '## Top-level keys');
      assert.match(text, /\| `checks` \| `object\[\]` \| yes \| The Checks that run/u);
      assert.match(text, /\| `extend` \| `string` \| no \|/u);
      assert.include(text, '## `checks[]`, an entry');
      assert.match(text, /\| `use` \| `string` \| yes \| The name of the Check constructor/u);
      assert.include(text, '## `checks[]`, a Check written in code');
      assert.include(text, '## `layout`');
      assert.include(text, '## `layout.projects`');
      assert.include(text, '## `names.consumptionPoints[]`');
      assert.include(text, '## `projectFiles`');
    });
  });

  it.effect('writes a section for every built-in constructor, with its options and their defaults', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const text = yield* pageText(printedReference, 'reference/checks.mdx');

      const missing = Array.filter(printedReference.checks, (check) => {
        return !pipe(text, String.includes(`## \`${check.name}\``));
      });

      assert.deepStrictEqual(missing, []);
      assert.match(text, /## `location`\n\nTakes no options/u);
      assert.match(text, /\| `skip` \| `string\[\]` \| `\[\]` \| The files and folders/u);
      assert.match(text, /\| `claude` \| `string` \| `".mcp.json"` \|/u);
      assert.match(text, /\| `skillsLock` \| `object` \| — \|/u);
      assert.match(text, /\| `skillsLock.file` \| `string` \| — \| The path of the lock file/u);
    });
  });

  it.effect("makes the reference folder the sidebar's API reference tab, apart from the guides", () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const meta = yield* pageText(printedReference, 'reference/meta.json');

      assert.include(meta, '"root": true');
      assert.include(meta, '"title": "API reference"');
      assert.include(meta, '"pages": [\n    "cli",\n    "configuration",\n    "checks"\n  ]');
    });
  });
});
