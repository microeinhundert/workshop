import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import type { HookInput } from '@microeinhundert/harness-kit';
import { checkoutAt, hookPayloadOf, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Effect, FileSystem, Layer, Option, Path, pipe, Predicate, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';
import { CASE_TIMEOUT } from '#tests/helpers/repository-messages.ts';

/**
 * A message a page quotes as what the agent reads: the page, the example configuration and the Bash call that make the
 * hook write it, the agent type making the call, if a subagent, and the text, as the page quotes it.
 */
interface QuotedMessage {
  readonly agentType?: string;
  readonly command: string;
  readonly config: string;
  readonly page: string;
  readonly text: string;
}

/**
 * The messages the pages quote that a `PreToolUse` call of Bash in the stand-in repository, `/work/repository`, makes
 * the hook write; those of the calls that need a real repository (the git guards, the stop checks) are checked by
 * `code-examples.recipes.test.ts` and `code-examples.policies.test.ts`.
 */
const QUOTED_MESSAGES: readonly QuotedMessage[] = [
  {
    command: 'touch db/migrate/20250230120000_add_orders.rb',
    config: 'getting-started/quick-start.config.ts',
    page: 'index.mdx',
    text: 'The new file /work/repository/db/migrate/20250230120000_add_orders.rb carries 20250230120000, which is no UTC time in the form %Y%m%d%H%M%S.\nFix: Generate it with bin/rails generate migration <name>.',
  },
  {
    command: 'touch db/migrate/20250230120000_add_orders.rb',
    config: 'getting-started/quick-start.config.ts',
    page: 'getting-started/quick-start.mdx',
    text: 'The new file /work/repository/db/migrate/20250230120000_add_orders.rb carries 20250230120000, which is no UTC time in the form %Y%m%d%H%M%S.\nFix: Generate it with bin/rails generate migration <name>.',
  },
  {
    command: 'touch db/migrate/20250230120000_add_orders.rb',
    config: 'policies/new-files.config.ts',
    page: 'policies/new-files.mdx',
    text: 'The new file /work/repository/db/migrate/20250230120000_add_orders.rb carries 20250230120000, which is no UTC time in the form %Y%m%d%H%M%S.\nFix: Generate it with bin/rails generate migration <name>.',
  },
  {
    command: 'git push --force origin main',
    config: 'guides/external-policy.config.ts',
    page: 'extend/external-adapter.mdx',
    text: 'A forced push rewrites history others build on.\nFix: Push without --force, or ask a person to.',
  },
];

/**
 * Runs harness-kit's bundled bin as a hook configuration does, on a call with the configuration at the given path: its
 * exit code and what it wrote, standard error being what Claude Code shows the agent of a refusal, byte for byte.
 */
const runBin = Effect.fn('runBin')(function* (config: string, input: HookInput) {
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const payload = yield* hookPayloadOf(input);

  return yield* runProcess(
    ChildProcess.make('node', [path.join(dist, 'cli.mjs'), 'hook', input._tag, '--config', config], {
      forceKillAfter: PROCESS_GRACE,
      stdin: Stream.encodeText(Stream.make(payload)),
    }),
  );
});

/**
 * How many bundled bins run at once: about one per core of a CI runner, so the case stays near a second under coverage
 * on a loaded machine instead of starting all of them together.
 */
const BIN_CONCURRENCY = 4;

/**
 * The quoted messages the bundled bin is run on: the first of each example configuration, one Node process each, so
 * every configuration loads under the bundle while the messages themselves are checked in process.
 */
const BIN_MESSAGES: readonly QuotedMessage[] = Array.dedupeWith(QUOTED_MESSAGES, (first, second) => {
  return first.config === second.config;
});

/**
 * The call of a quoted message, from its agent type, if a subagent.
 */
const quotedCall = (quoted: QuotedMessage): HookInput => {
  return {
    ...preToolUse(quoted.command),
    agentType: Option.fromUndefinedOr(quoted.agentType),
  };
};

/**
 * Whether the bin's standard error is the refusal a page quotes, byte for byte: the quoted text and a line break, or,
 * as a page may quote a refusal without its fix, the quoted text followed by its `Fix:` line. Nothing may come before
 * it.
 */
const isRefusalQuoting = (text: string): Predicate.Predicate<string> => {
  return Predicate.or(String.startsWith(`${text}\nFix: `), (stderr: string) => {
    return stderr === `${text}\n`;
  });
};

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt('/work/repository', 'feat/abc-1-docs')])), {
  buildPerTest: true,
})('What the pages say the agent reads', (it) => {
  it.effect(
    'is what the hook writes for the call, from the example configuration the page shows',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const problems = yield* Effect.forEach(
          QUOTED_MESSAGES,
          Effect.fnUntraced(function* (quoted: QuotedMessage) {
            const run = yield* runHook(path.resolve('examples', quoted.config), quotedCall(quoted));
            const page = yield* fileSystem.readFileString(path.join(GUIDES_FOLDER, quoted.page));

            const answered = pipe(run.stderr, String.includes(quoted.text));
            const quotedOnPage = pipe(page, String.includes(quoted.text));

            return [
              ...Array.filter([`${quoted.config} answers \`${quoted.command}\` with: ${run.stderr}`], () => {
                return !answered;
              }),
              ...Array.filter([`${quoted.page} does not quote: ${quoted.text}`], () => {
                return !quotedOnPage;
              }),
            ];
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'is what the bundled bin writes on standard error, byte for byte, under each example configuration',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const problems = yield* Effect.forEach(
          BIN_MESSAGES,
          Effect.fnUntraced(function* (quoted: QuotedMessage) {
            const bin = yield* runBin(path.resolve('examples', quoted.config), quotedCall(quoted));
            const answeredByBin = bin.exitCode === 2 && isRefusalQuoting(quoted.text)(bin.stderr);

            return Array.filter([`the bin answers \`${quoted.command}\` under ${quoted.config} with exit ${bin.exitCode} and: ${bin.stderr}`], () => {
              return !answeredByBin;
            });
          }),
          {
            concurrency: BIN_CONCURRENCY,
          },
        );

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    CASE_TIMEOUT,
  );
});
