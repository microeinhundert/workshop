import { temporaryDirectory, withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Match, Option, Record } from 'effect';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import type { CodeGraphOptionsSchema } from '#src/features/codegraph/model/codegraph-options.ts';
import { CODEGRAPH_EXPLORE_TOOL } from '#src/features/codegraph/model/codegraph-refusals.ts';
import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { fakeCodeGraphRoot } from '#tests/helpers/fake-codegraph.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';

/**
 * A call of the codegraph_explore MCP tool by an agent working in `cwd`, with the given `projectPath`, if any.
 */
const exploreCall = (cwd: string, projectPath: Option.Option<string>) => {
  return HookInputSchema.cases.PreToolUse.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: {
      command: Option.none(),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: Record.getSomes({
        projectPath,
        query: Option.some('codeGraphRule'),
      }),
    },
    toolName: CODEGRAPH_EXPLORE_TOOL,
    toolResponse: Option.none(),
    toolUseId: Option.none(),
    transcriptPath: '/work/transcript.jsonl',
  });
};

/**
 * A Decision as text: its tag, then what it tells the agent.
 */
export const answerOf = (decision: Decision) => {
  return Match.value(decision).pipe(
    Match.tag('Deny', (deny) => {
      return `Deny: ${deny.reason}\nFix: ${deny.fix}`;
    }),
    Match.tag('Context', (context) => {
      return `Context: ${context.text}`;
    }),
    Match.orElse((other) => {
      return other._tag;
    }),
  );
};

/**
 * The checkout the session started in, whose index the CodeGraph MCP server serves.
 */
export const mainCheckout = temporaryDirectory({
  '.git/HEAD': 'ref: refs/heads/main\n',
});

/**
 * Runs the Policy with the given options on a call of codegraph_explore from an agent in
 * `cwd`, in a session started in `project`, and returns its answer ({@link answerOf}).
 */
export const exploreWith = (options: typeof CodeGraphOptionsSchema.Encoded) => {
  return Effect.fnUntraced(function* (project: string, cwd: string, projectPath: Option.Option<string>) {
    const rule = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule(options));

    const decision = yield* rule.run(exploreCall(cwd, projectPath)).pipe(
      placedAt(project),
      withEnvironment({
        CLAUDE_PROJECT_DIR: project,
      }),
    );

    return answerOf(decision);
  });
};

/**
 * Runs the Policy with its default options on a call of codegraph_explore ({@link exploreWith}).
 */
export const explore = exploreWith({});

/**
 * Runs the Policy with a deadline of 300 milliseconds on a call of codegraph_explore ({@link exploreWith}).
 */
export const exploreBriefly = exploreWith({
  deadlineMillis: 300,
});

/**
 * A git checkout, as a worktree of the main checkout, with a CodeGraph index whose stand-in `codegraph` syncs.
 */
export const indexedWorktree = Effect.fnUntraced(function* () {
  const root = yield* fakeCodeGraphRoot({
    exitCode: 0,
    output: 'Synced',
  });

  yield* writeFiles(root, {
    '.git/HEAD': 'ref: refs/heads/agent\n',
  });

  return root;
});
