import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { checkoutAt, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Effect, FileSystem, Layer, Option, Path, pipe, String } from 'effect';

import { CONTENT_FOLDER } from '#tests/helpers/docs-files.ts';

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
 * the hook write; the calls that need a real repository (the git guards, the stop checks) are quoted from runs of the
 * kit by hand.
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
    page: 'guides/external-adapter.mdx',
    text: 'A forced push rewrites history others build on.\nFix: Push without --force, or ask a person to.',
  },
];

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt('/work/repository', 'feat/abc-1-docs')])), {
  buildPerTest: true,
})('What the pages say the agent reads', (it) => {
  it.effect('is what the hook writes for the call, from the example configuration the page shows', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const problems = yield* Effect.forEach(
        QUOTED_MESSAGES,
        Effect.fnUntraced(function* (quoted: QuotedMessage) {
          const call = preToolUse(quoted.command);

          const run = yield* runHook(path.resolve('examples', quoted.config), {
            ...call,
            agentType: Option.fromUndefinedOr(quoted.agentType),
          });

          const page = yield* fileSystem.readFileString(path.join(CONTENT_FOLDER, quoted.page));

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
  });
});
