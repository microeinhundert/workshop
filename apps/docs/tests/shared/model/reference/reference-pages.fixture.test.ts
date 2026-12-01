import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { optionTablePages } from '#src/shared/model/reference/option-tables.ts';
import { referencePages } from '#src/shared/model/reference/reference-pages.ts';
import { REFERENCE_FIXTURE } from '#tests/helpers/reference-fixture.ts';

/**
 * The text of every page generated from the fixture, joined.
 */
const fixtureText = Effect.map(referencePages(REFERENCE_FIXTURE), (pages) => {
  return Array.join(
    Array.map(pages, (page) => {
      return page.text;
    }),
    '\n',
  );
});

describe('referencePages of a reference written by hand', () => {
  it.effect('shows a required flag, a variadic argument and a description MDX would otherwise read as code', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, '| `--name`, `-n` | `string` | yes | — |');
      assert.include(text, '| `file...` | `string` | no | Files |');
      assert.include(text, 'Run with \\{braces\\} and &lt;angles>');
    });
  });

  it.effect("shows a command's usage as plain text, since its placeholders are no shell syntax", () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, '```text\ntool run [flags] <file>...\n```');
    });
  });

  it.effect('shows the lists a Policy has and the defaults it has without them', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, '| On by default | no: an entry turns it on |');
      assert.include(text, '| Events | set by its options |');
      assert.include(text, '| Tools | `Bash` |');
      assert.include(text, '| Agent types | `verifier` |');
    });
  });

  it.effect("shows a Policy's options as a table: each with its type, its default or that it is required, and its description", () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;
      const pages = yield* optionTablePages(REFERENCE_FIXTURE);

      const rows = ['| Option | Type | Default | Description |', '| `globs` | `string[]` | — | Globs. |', '| `mode` | `"a" \\| "b"` | `"a"` | Which \\{mode\\} it \\| uses. |', '| `run` | `string` | required | — |'];

      const tableTexts = Array.map(pages, (page) => {
        return page.text;
      });

      assert.deepStrictEqual(
        Array.map(pages, (page) => {
          return page.file;
        }),
        ['../policy-options/gate.mdx'],
      );
      assert.includeMembers(String.split(text, '\n'), rows);
      assert.includeMembers(Array.flatMap(tableTexts, String.split('\n')), rows);
    });
  });

  it.effect('shows a formatter with the file it needs and no hint, and an operation under its contract', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, '| `xfmt` | `**/*.x` | `xfmt {file}` | `x.json` | — |');
      assert.include(text, '### custom ping');
    });
  });
});
