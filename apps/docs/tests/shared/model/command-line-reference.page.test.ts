import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { commandLinePage } from '#src/shared/model/command-line-reference.ts';
import { demoReference } from '#tests/helpers/demo-command-line.ts';

/**
 * The reference page of the demo kit's command line.
 */
const demoPage = Effect.gen(function* () {
  const reference = yield* demoReference;

  return yield* commandLinePage({
    description: 'Every command of demo-kit.',
    file: 'reference/cli.mdx',
    reference,
    title: 'Command line',
  });
});

describe('commandLinePage', () => {
  it.effect('writes a section per command with its usage, arguments, flags and subcommands, and the global flags first', () => {
    return Effect.gen(function* () {
      const page = yield* demoPage;

      assert.strictEqual(page.file, 'reference/cli.mdx');
      assert.include(page.text, 'title: "Command line"');
      assert.include(page.text, '## Global flags');
      assert.include(page.text, '| `--help`, `-h` | `boolean` | no | Show the help |');
      assert.include(page.text, '## `demo-kit job build`');
      assert.include(page.text, '```text\ndemo-kit job build --out directory <version>\n```');
      assert.include(page.text, '| `version` | `string` | yes | The version to build |');
      assert.include(page.text, '| `--out`, `-o` | `directory` | yes | The folder to write into |');
      assert.include(page.text, 'Subcommands:\n\n- `demo-kit job build`');
      assert.match(page.text, /## Global flags[\s\S]*## `demo-kit`\n/u);
    });
  });

  it.effect('shows the negated form of a flag that is on by default, and of no other', () => {
    return Effect.gen(function* () {
      const page = yield* demoPage;

      assert.include(page.text, '| `--validate`, on unless `--skip-validate` | `boolean` | no | Check the configuration first |');
      assert.include(page.text, '| `--quiet`, `-q` | `boolean` | no | Print nothing but problems |');
      assert.notInclude(page.text, '--no-');
    });
  });
});
