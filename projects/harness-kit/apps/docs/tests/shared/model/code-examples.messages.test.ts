import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import type { HookInput } from '@microeinhundert/harness-kit';
import { checkoutAt, hookPayloadOf, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Effect, FileSystem, Layer, Option, Path, pipe, Predicate, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/generated-pages.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';
import { CASE_TIMEOUT } from '#tests/helpers/repository-messages.ts';

/**
 * A tool call a quoted message answers: a Bash command, or a file an editing tool writes.
 */
type QuotedCall =
  | {
      readonly command: string;
    }
  | {
      readonly file: string;
      readonly tool: 'Edit' | 'Write';
    };

/**
 * A message a page quotes as what the agent reads: the page, the example configuration and the call that make the hook
 * write it, the agent type making the call, if a subagent, and the text, as the page quotes it.
 */
interface QuotedMessage {
  readonly agentType?: string;
  readonly call: QuotedCall;
  readonly config: string;
  readonly page: string;
  readonly text: string;
}

/**
 * The messages the pages quote that a `PreToolUse` call in the stand-in repository, `/work/repository`, makes the hook
 * write; those of the calls that need a real repository (the stop checks) are checked by
 * `code-examples.recipes.test.ts` and `code-examples.policies.test.ts`.
 */
const QUOTED_MESSAGES: readonly QuotedMessage[] = [
  {
    call: {
      file: '/work/repository/docs/generated/users.md',
      tool: 'Edit',
    },
    config: 'getting-started/quick-start.config.ts',
    page: 'index.mdx',
    text: 'the Edit tool would write /work/repository/docs/generated/users.md, inside the generated mirror docs/generated/, which is generated from its source and never edited by hand.\nFix: Edit the record at its source instead: the header of each file in docs/generated/ names it in its `source:` line.',
  },
  {
    call: {
      file: '/work/repository/.claude/settings.json',
      tool: 'Write',
    },
    config: 'concepts/central.config.ts',
    page: 'policies/protection.mdx',
    text: "the Write tool would write /work/repository/.claude/settings.json, Claude Code's settings, which register the hooks, which harness-kit protects from the agent.",
  },
  {
    call: {
      file: '/work/repository/docs/generated/users.md',
      tool: 'Edit',
    },
    config: 'recipes/complete-setup.config.ts',
    page: 'recipes/complete-setup.mdx',
    text: 'the Edit tool would write /work/repository/docs/generated/users.md, inside the generated mirror docs/generated/, which is generated from its source and never edited by hand.\nFix: Edit the record at its source instead: the header of each file in docs/generated/ names it in its `source:` line.',
  },
  {
    call: {
      file: '/work/repository/lib/x.rb',
      tool: 'Edit',
    },
    config: 'policies/paths.config.ts',
    page: 'policies/paths.mdx',
    text: 'the Edit tool would write lib/x.rb, outside the paths this configuration allows in /work/repository (src/**, tests/**, docs/**, db/**, *.md, *.txt, package.json, package-lock.json).\nFix: Code goes below src/ and tests/, prose below docs/.',
  },
  {
    call: {
      file: '/work/repository/docs/generated/users.md',
      tool: 'Edit',
    },
    config: 'recipes/plugin.config.ts',
    page: 'recipes/ship-in-a-plugin.mdx',
    text: 'the Edit tool would write /work/repository/docs/generated/users.md, inside the generated mirror docs/generated/, which is generated from its source and never edited by hand.\nFix: Change the source of the generated file, then regenerate it with npm run docs:sync.\nSee https://wiki.acme.dev/engineering/generated-files.',
  },
  {
    call: {
      command: 'git push --force origin main',
    },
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
const quotedCall = ({ agentType, call }: QuotedMessage): HookInput => {
  if (Predicate.hasProperty(call, 'command')) {
    return {
      ...preToolUse(call.command),
      agentType: Option.fromUndefinedOr(agentType),
    };
  }

  const bash = preToolUse('');

  return {
    ...bash,
    agentType: Option.fromUndefinedOr(agentType),
    toolInput: {
      ...bash.toolInput,
      command: Option.none(),
      filePath: Option.some(call.file),
    },
    toolName: call.tool,
  };
};

/**
 * The call of a quoted message as words, for a failure's message.
 */
const describedCall = ({ call }: QuotedMessage) => {
  if (Predicate.hasProperty(call, 'command')) {
    return call.command;
  }

  return `${call.tool} ${call.file}`;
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
              ...Array.filter([`${quoted.config} answers \`${describedCall(quoted)}\` with: ${run.stderr}`], () => {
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

            return Array.filter([`the bin answers \`${describedCall(quoted)}\` under ${quoted.config} with exit ${bin.exitCode} and: ${bin.stderr}`], () => {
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
