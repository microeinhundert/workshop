import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, String } from 'effect';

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

      assert.include(text, '| Events | set by its options |');
      assert.include(text, '| Tools | `Bash` |');
      assert.include(text, '| Agent types | `verifier` |');
    });
  });

  it.effect("shows a Policy's options as a table: each with its type, its default or that it is required, and its description", () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      const rows = ['| Option | Type | Default | Description |', '| `globs` | `string[]` | — | Globs. |', '| `mode` | `"a" \\| "b"` | `"a"` | Which \\{mode\\} it \\| uses. |', '| `run` | `string` | required | — |'];

      assert.includeMembers(String.split(text, '\n'), rows);
    });
  });

  it.effect("shows the fields of a list option's entries below it, each once however the entry is written, and required only where every way needs it", () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      const fields = Array.filter(String.split(text, '\n'), String.startsWith('| `items[].'));

      assert.deepStrictEqual(fields, ['| `items[].name` | `string` | required | — |', '| `items[].strict` | `boolean` | `true` | Whether it holds. |', '| `items[].version` | `string` | — | — |', '| `items[].file` | `string` | — | — |']);
    });
  });

  it.effect('shows a permission preset under its name, with how a configuration spreads it and the rules it writes', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, "### `SAFE_RULES`\n\n`permissions: { deny: [...SAFE_RULES] }` writes these rules:\n\n```ts\n[\n  'Bash(rm -rf*)',\n  'Edit(/secrets/**)',\n]\n```");
    });
  });

  it.effect('shows a finding shape with what it does, and an operation under its contract', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, '- `xlint` shows a finding once\n');
      assert.include(text, '### custom ping');
    });
  });

  it.effect('gives a formatter preset a section of its own: its command in a block, then its files and the file it needs, and no line for the hint it lacks', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(
        text,
        unindent`
          ### \`xfmt\`

          \`\`\`text
          xfmt {file}
          \`\`\`

          - **Files**: \`**/*.x\`
          - **Only with**: \`x.json\`

          ##
        `,
      );
    });
  });

  it.effect('says before the formatter presets that prettier and ruff need no file, so they run with the defaults of their tool', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(text, '`prettier` and `ruff` have no "Only with": each runs wherever its tool is installed, and formats with the tool\'s defaults where your project has no configuration for it. An entry\'s `whenFile` keeps one to configured projects.');
    });
  });

  it.effect('gives a linter preset a section with all that is said of it, and one that says less no line for the rest', () => {
    return Effect.gen(function* () {
      const text = yield* fixtureText;

      assert.include(
        text,
        unindent`
          ### \`xlint\`

          \`\`\`text
          xlint {files}
          \`\`\`

          - **Files**: \`**/*.x\`
          - **Runs again on**: \`x.json\`, \`**/*.xh\`
          - **Needs**: an \`x.json\` that names its files
          - **Finding shape**: \`xlint\`
          - **Exits with findings**: \`1\` or \`3\`
          - **When missing**: install xlint

          ### \`ylint\`

          \`\`\`text
          ylint
          \`\`\`

          - **Files**: \`**/*.y\`
          - **Runs behind**: \`y run\` with a \`y.lock\`
          - **Only with**: \`.ylint\` or \`ylint.json\`

          ##
        `,
      );
    });
  });

  it.effect('gives a Policy no area holds its own page, listed under "Other", with no guide to link', () => {
    return Effect.gen(function* () {
      const pages = yield* referencePages(REFERENCE_FIXTURE);

      const files = Array.map(pages, (page) => {
        return page.file;
      });

      const meta = Array.findFirst(pages, (page) => {
        return page.file === 'reference/policies/meta.json';
      });

      const gate = Array.findFirst(pages, (page) => {
        return page.file === 'reference/policies/gate.mdx';
      });

      assert.includeMembers(files, ['reference/policies/index.mdx', 'reference/policies/gate.mdx']);
      assert.include(Option.getOrThrow(meta).text, '"---Other---",\n    "gate"');
      assert.notInclude(Option.getOrThrow(gate).text, 'read the guide');
    });
  });
});
