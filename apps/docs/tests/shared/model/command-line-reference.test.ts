import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, pipe, Struct } from 'effect';

import { codeTexts, commandLinePage, commandLineProblems, type CommandLineReference, decodeCommandLineReference } from '#src/shared/model/command-line-reference.ts';
import { DEMO_GLOBAL_FLAGS, demoReference } from '#tests/helpers/demo-command-line.ts';

/**
 * The problems of every code text of a page against the demo reference.
 */
const pageProblems = (reference: CommandLineReference, page: string) => {
  return Array.flatMap(codeTexts(page), (code) => {
    return commandLineProblems('demo-kit', reference, code);
  });
};

describe('command-line-reference', () => {
  describe('commandLineProblems', () => {
    it.effect('finds nothing wrong in command lines that name only commands and flags the kit has', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            'Run `demo-kit plan --config release.config.ts` or `npx demo-kit job build --out dist 1.0.0 --help`.',
            '`demo-kit is not installed.` is a message, not a command; `other-kit plan --nope` is another tool.',
            '```console\n$ npx demo-kit plan --config=release.config.ts\nplanned\n```',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), []);
      });
    });

    it.effect('names each command and flag a command line gives that the kit does not have, behind npx and a prompt too', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['Run `demo-kit publish` and `demo-kit plan --strict`.', '```sh\nnpx demo-kit job deploy\n```', '```console\n$ demo-kit job build --in dist\n```'], '\n\n');

        assert.sameMembers([...pageProblems(reference, page)], ['demo-kit has no command publish', 'demo-kit plan has no flag --strict', 'demo-kit job has no command deploy', 'demo-kit job build has no flag --in']);
      });
    });

    it.effect('takes the negated form the reference gives a flag of the command or of every command, and no form it does not give', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            '`demo-kit plan --no-quiet --no-help`',
            '`demo-kit plan --skip-validate`',
            '`demo-kit plan --no-validate`',
            '`demo-kit plan --no-force`',
            '`demo-kit plan --no-config`',
            '`demo-kit plan --no-q`',
            '`demo-kit plan --no-loud`',
            '`demo-kit job build --no-quiet --out dist`',
            '`demo-kit job build --no-out`',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), [
          'demo-kit plan has no flag --no-validate',
          'demo-kit plan has no flag --no-force',
          'demo-kit plan has no flag --no-config',
          'demo-kit plan has no flag --no-q',
          'demo-kit plan has no flag --no-loud',
          'demo-kit job build has no flag --no-quiet',
          'demo-kit job build has no flag --no-out',
        ]);
      });
    });

    it.effect('takes a shared and a global flag before and after the subcommand', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['`demo-kit plan --quiet --profile ci`', '`demo-kit --profile ci plan --quiet`', '`demo-kit --help job --profile=ci build --out dist 1.0.0`'], '\n\n');

        assert.deepStrictEqual(pageProblems(reference, page), []);
      });
    });

    it.effect("refuses before a subcommand the subcommand's own flags and those the command above it keeps to itself", () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['`demo-kit --quiet plan --loud`', '`demo-kit job --list`', '`demo-kit --profile ci job --list build`'], '\n\n');

        assert.deepStrictEqual(pageProblems(reference, page), ['demo-kit takes no flag --quiet before a subcommand', 'demo-kit plan has no flag --loud', 'demo-kit job takes no flag --list before a subcommand']);
      });
    });

    it.effect('names a word in the place of a subcommand that is none, whatever flags stand before it', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          ['`demo-kit --profile=ci plna`', '`demo-kit --profile ci plna`', '`demo-kit --help plna`', '`demo-kit --help true plna --loud`', '`demo-kit -hp ci plna`', '`demo-kit --loud plna plan`', '`demo-kit --profile ci job biuld`'],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), [
          'demo-kit has no command plna',
          'demo-kit has no command plna',
          'demo-kit has no command plna',
          'demo-kit has no command plna',
          'demo-kit has no command plna',
          'demo-kit has no flag --loud',
          'demo-kit has no command plna',
          'demo-kit job has no command biuld',
        ]);
      });
    });

    it.effect("reads the word after a flag that takes one as its value, a subcommand's name too, and after no other flag", () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            '`demo-kit --profile plan job --list`',
            '`demo-kit -p plan job --list`',
            '`demo-kit [--profile plan] job --list`',
            '`demo-kit [--profile] job --list`',
            '`demo-kit -ph plan job --list`',
            '`demo-kit [-hp plan] job --list`',
            '`demo-kit -hp=plan job --list`',
            '`demo-kit --help job --list`',
            '`demo-kit --color job --list`',
            '`demo-kit --profile plan plan --list`',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), ['demo-kit plan has no flag --list']);
      });
    });

    it.effect('looks for the value of a flag past the global flags and, below a subcommand, past those shared with it', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['`demo-kit --profile --color plan job --list`', '`demo-kit --profile --help true plan plna`', '`demo-kit job --list --profile --help ci true build`'], '\n\n');

        assert.deepStrictEqual(pageProblems(reference, page), ['demo-kit has no command plna', 'demo-kit job takes no flag --list before a subcommand']);
      });
    });

    it.effect('reads each of the commands a line joins on its own', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            '`demo-kit --help && npx demo-kit plan --quiet | jq --raw-output`',
            '`demo-kit plan --quiet && demo-kit plna`',
            '`demo-kit --help; demo-kit job; demo-kit plan --loud`',
            '`demo-kit --help # plna --loud`',
            '`demo-kit plan # demo-kit writes the plan`',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), ['demo-kit has no command plna', 'demo-kit plan has no flag --loud']);
      });
    });

    it.effect('reads a word a command takes as an argument as that, where it has subcommands too', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(['`demo-kit run nightly`', '`demo-kit run nightly all --loud`', '`demo-kit run all --loud`'], '\n\n');

        assert.deepStrictEqual(pageProblems(reference, page), ['demo-kit run has no flag --loud', 'demo-kit run all has no flag --loud']);
      });
    });

    it.effect('leaves the words after `--` and the placeholders of a line alone', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = Array.join(
          [
            '`demo-kit plan --quiet -- --loud`',
            '`demo-kit -- plna`',
            '`demo-kit [flags] <subcommand>`',
            '`demo-kit [flags] job --list`',
            '`demo-kit --profile <name> <subcommand> --quiet`',
            '`demo-kit --color[=when] job --list`',
            '`demo-kit --profile "my ci" plan --quiet`',
            '`demo-kit [--profile <a name>] plan --quiet`',
            '`demo-kit [--profile ci | --help] plan --quiet`',
            '`demo-kit (--profile ci) plan --quiet`',
            '`demo-kit --profile "my big ci" plan --quiet`',
            "`demo-kit --profile='my big ci' plan --quiet`",
            '`demo-kit [--profile <path to file>] plan --quiet`',
            '`demo-kit --help > usage --loud`',
          ],
          '\n\n',
        );

        assert.deepStrictEqual(pageProblems(reference, page), []);
      });
    });

    it.effect('reads the code of fenced blocks line by line and the inline code spans outside them', () => {
      return Effect.sync(() => {
        assert.deepStrictEqual(codeTexts('a `b` c\n\n```sh\nd `e`\nf\n```\n\n`g`'), ['d `e`', 'f', 'b', 'g']);
      });
    });
  });

  describe('decodeCommandLineReference', () => {
    it.effect('refuses a reference whose flags do not say whether they are on by default or have a negated form, naming the flag', () => {
      return Effect.gen(function* () {
        const withoutDefault = yield* pipe(
          decodeCommandLineReference({
            commands: [],
            globalFlags: Array.map(DEMO_GLOBAL_FLAGS, Struct.omit(['isOnByDefault'])),
          }),
          Effect.flip,
        );

        const withoutNegation = yield* pipe(
          decodeCommandLineReference({
            commands: [],
            globalFlags: Array.map(DEMO_GLOBAL_FLAGS, Struct.omit(['negation'])),
          }),
          Effect.flip,
        );

        assert.include(withoutDefault.message, '["globalFlags"][0]["isOnByDefault"]');
        assert.include(withoutNegation.message, '["globalFlags"][0]["negation"]');
      });
    });
  });

  describe('commandLinePage', () => {
    it.effect('writes a section per command with its usage, arguments, flags and subcommands, and the global flags first', () => {
      return Effect.gen(function* () {
        const reference = yield* demoReference;

        const page = yield* commandLinePage({
          description: 'Every command of demo-kit.',
          file: 'reference/cli.mdx',
          reference,
          title: 'Command line',
        });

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
        const reference = yield* demoReference;

        const page = yield* commandLinePage({
          description: 'Every command of demo-kit.',
          file: 'reference/cli.mdx',
          reference,
          title: 'Command line',
        });

        assert.include(page.text, '| `--validate`, on unless `--skip-validate` | `boolean` | no | Check the configuration first |');
        assert.include(page.text, '| `--quiet`, `-q` | `boolean` | no | Print nothing but problems |');
        assert.notInclude(page.text, '--no-');
      });
    });
  });
});
