import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import type { HookInput } from '@microeinhundert/harness-kit';
import { checkoutAt, hookPayloadOf, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Duration, Effect, FileSystem, Layer, Option, Path, pipe, Predicate, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/generated-pages.ts';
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
    command: 'kubectl delete pod web-1',
    config: 'getting-started/quick-start.config.ts',
    page: 'index.mdx',
    text: '`kubectl delete pod web-1` is refused: `delete` is on the deny list of the kubectl command table.\nFix: Do not run it; if it is needed, ask the developer to run it by hand.',
  },
  {
    command: 'kubectl --context prod-eu get pods',
    config: 'policies/commands.config.ts',
    page: 'policies/commands.mdx',
    text: '`kubectl --context prod-eu get pods` is refused: context `prod-eu` is a production context, where the kubectl command table allows only local commands.\nFix: Do not run it; if it is needed, ask the developer to run it by hand.',
  },
  {
    command: 'yarn add left-pad',
    config: 'policies/commands.config.ts',
    page: 'policies/commands.mdx',
    text: '`yarn add left-pad` is refused: `add` is on the deny list of the yarn command table.\nFix: This repository uses npm: run the command with npm instead.',
  },
  {
    agentType: 'reviewer',
    command: 'npm publish',
    config: 'policies/commands.config.ts',
    page: 'policies/commands.mdx',
    text: '`npm publish` is on no list of the command table.\nFix: The reviewer only reads: git status, git diff, git log and npm test.',
  },
  {
    command: 'echo {} > .claude/settings.json',
    config: 'concepts/central.config.ts',
    page: 'policies/protection.mdx',
    text: "a > redirection would write /work/repository/.claude/settings.json, Claude Code's settings, which register the hooks, which harness-kit protects from the agent.",
  },
  {
    command: 'git commit --no-verify -m wip',
    config: 'policies/protection.config.ts',
    page: 'policies/protection.mdx',
    text: 'Blocked: git commit --no-verify skips the hooks, which the repository\'s git hooks exist to run.\nFix: Commit with the hooks on: git commit -m "<message>", and fix what the hooks report.',
  },
  {
    command: 'rm package-lock.json',
    config: 'policies/paths.config.ts',
    page: 'policies/paths.mdx',
    text: 'rm would write /work/repository/package-lock.json, which this configuration protects from shell writes (**/package-lock.json).\nFix: Change package.json and run npm install, which rewrites the lockfile.',
  },
  {
    command: 'touch lib/x.rb',
    config: 'policies/paths.config.ts',
    page: 'policies/paths.mdx',
    text: 'touch would write lib/x.rb, outside the paths this configuration allows in /work/repository (src/**, tests/**, docs/**, db/**, *.md, *.txt, package.json, package-lock.json).\nFix: Code goes below src/ and tests/, prose below docs/.',
  },
  {
    command: 'git push --force origin main',
    config: 'guides/external-policy.config.ts',
    page: 'extend/external-adapter.mdx',
    text: 'A forced push rewrites history others build on.\nFix: Push without --force, or ask a person to.',
  },
  {
    command: 'git push --force origin main',
    config: 'recipes/force-push.config.ts',
    page: 'recipes/stop-force-pushes.mdx',
    text: 'Blocked: this push writes to main, a shared branch.\nFix: Move the work onto a branch of its own: git switch -c <task type>/<issue key>-<slug> --no-track origin/<shared branch>, then push that branch. If you genuinely need to move a shared branch, run the push yourself, outside the agent.',
  },
  {
    command: 'kubectl apply -f deploy.yaml',
    config: 'recipes/kubectl.config.ts',
    page: 'recipes/kubectl-read-only.mdx',
    text: '`kubectl apply -f deploy.yaml` is refused: the kubectl command table never allows `apply`.\nFix: Do not run it; if it is needed, ask the developer to run it by hand.',
  },
  {
    command: 'kubectl --context prod-eu get pods',
    config: 'recipes/kubectl.config.ts',
    page: 'recipes/kubectl-read-only.mdx',
    text: '`kubectl --context prod-eu get pods` is refused: context `prod-eu` is a production context, where the kubectl command table allows only local commands.\nFix: Do not run it; if it is needed, ask the developer to run it by hand.',
  },
  {
    command: 'echo token > secrets/api.key',
    config: 'recipes/secrets.config.ts',
    page: 'recipes/protect-secrets.mdx',
    text: 'a > redirection would write /work/repository/secrets/api.key, which this configuration protects from shell writes (secrets/**, **/.env, **/.env.*).\nFix: Secrets are rotated by a person: ask for the change instead.',
  },
  {
    command: 'echo {} > .claude/settings.json',
    config: 'recipes/secrets.config.ts',
    page: 'recipes/protect-secrets.mdx',
    text: "a > redirection would write /work/repository/.claude/settings.json, Claude Code's settings, which register the hooks, which harness-kit protects from the agent.",
  },
  {
    agentType: 'verifier',
    command: 'npm run lint -- --fix',
    config: '../content/repository/harness.config.ts',
    page: 'recipes/this-repository.mdx',
    text: '`npm run lint -- --fix` is refused: the npm command table denies one of its arguments.\nFix: The verifier only runs: npm run check|lint|typecheck|test|fmt:check|boundaries, with no option but --filter and --; git status|diff|log|show, without --output; node -v.',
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
      forceKillAfter: Duration.seconds(1),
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

/**
 * A call a recipe's table of what it catches answers, with the answer it shows: refused (exit 2) or let through (0).
 */
interface DecidedCall {
  readonly agentType?: string;
  readonly command: string;
  readonly config: string;
  readonly exitCode: 0 | 2;
}

/**
 * The calls of the recipes' tables of what they catch that a `PreToolUse` call of Bash in the stand-in repository
 * answers; the git guards that ask a real repository are covered by `code-examples.recipes.test.ts`.
 */
const DECIDED_CALLS: readonly DecidedCall[] = [
  { command: 'git push --force origin main', config: 'recipes/force-push.config.ts', exitCode: 2 },
  { command: 'git push origin HEAD:main', config: 'recipes/force-push.config.ts', exitCode: 2 },
  { command: 'git push origin release/2.4', config: 'recipes/force-push.config.ts', exitCode: 2 },
  { command: 'git push --mirror', config: 'recipes/force-push.config.ts', exitCode: 2 },
  { command: 'git push --all', config: 'recipes/force-push.config.ts', exitCode: 2 },
  { command: 'git push origin feat/shop-142-cart', config: 'recipes/force-push.config.ts', exitCode: 0 },
  { command: 'kubectl --context dev get pods', config: 'recipes/kubectl.config.ts', exitCode: 0 },
  { command: 'kubectl --context dev delete pod web-1', config: 'recipes/kubectl.config.ts', exitCode: 2 },
  { command: 'kubectl --context dev apply -f deploy.yaml', config: 'recipes/kubectl.config.ts', exitCode: 2 },
  { command: 'kubectl --context prod-eu get pods', config: 'recipes/kubectl.config.ts', exitCode: 2 },
  { command: 'sh -c "kubectl delete pod web-1"', config: 'recipes/kubectl.config.ts', exitCode: 2 },
  { command: 'echo token > secrets/api.key', config: 'recipes/secrets.config.ts', exitCode: 2 },
  { command: 'rm .env', config: 'recipes/secrets.config.ts', exitCode: 2 },
  { command: 'cat secrets/api.key', config: 'recipes/secrets.config.ts', exitCode: 0 },
  { command: 'echo {} > .claude/settings.json', config: 'recipes/secrets.config.ts', exitCode: 2 },
  { agentType: 'verifier', command: 'npm run lint', config: '../content/repository/harness.config.ts', exitCode: 0 },
];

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

  it.effect(
    "answers each call of a recipe's table of what it catches as the table shows",
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const answers = yield* Effect.forEach(
          DECIDED_CALLS,
          Effect.fnUntraced(function* (decided: DecidedCall) {
            const run = yield* runHook(path.resolve('examples', decided.config), {
              ...preToolUse(decided.command),
              agentType: Option.fromUndefinedOr(decided.agentType),
            });

            return `${decided.config}: ${decided.command} → ${run.exitCode}`;
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(
          answers,
          Array.map(DECIDED_CALLS, (decided) => {
            return `${decided.config}: ${decided.command} → ${decided.exitCode}`;
          }),
        );
      });
    },
    CASE_TIMEOUT,
  );
});
