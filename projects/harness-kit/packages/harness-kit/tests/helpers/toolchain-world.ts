import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Function, Match, Option, Path, Predicate, Record, type Schema, Struct } from 'effect';

import type { RuleEntry } from '#src/features/config/model/policy-constructor.ts';
import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Decision } from '#src/features/hook/model/decision.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { TOOLCHAIN_CONSTRUCTOR } from '#src/features/toolchain/lib/toolchain-constructor.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
const EXECUTABLE_MODE = 0o755;

/**
 * What a stand-in tool does: prints a text and exits 0, or, given as `{ printed, status }`, exits with that status.
 */
export type StandInTool =
  | string
  | {
      readonly printed: string;
      readonly status: number;
    };

/**
 * The text a stand-in tool prints.
 */
const printedBy = (tool: StandInTool) => {
  if (Predicate.isString(tool)) {
    return tool;
  }

  return tool.printed;
};

/**
 * The status a stand-in tool exits with.
 */
const statusOf = (tool: StandInTool) => {
  if (Predicate.isString(tool)) {
    return 0;
  }

  return tool.status;
};

/**
 * A folder of stand-in tools, removed with the test's scope: each an executable of the given name that prints the given
 * text, as a version command would, and exits 0 unless it is given a status. Put alone on `PATH`, it is every tool the
 * session has.
 */
export const toolFolder = Effect.fnUntraced(function* (tools: { readonly [Name in string]: StandInTool }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory(
    Record.map(tools, (tool) => {
      return `#!/bin/sh\nprintf '%s\\n' '${printedBy(tool)}'\nexit ${statusOf(tool)}\n`;
    }),
  );

  yield* Effect.forEach(
    Record.keys(tools),
    (name) => {
      return fileSystem.chmod(path.join(folder, name), EXECUTABLE_MODE);
    },
    {
      concurrency: 1,
    },
  );

  return folder;
});

/**
 * Where a toolchain check runs: the folder of stand-in tools that is its `PATH`, any other variable of its
 * environment, the id of the entry the Policy is built for (the constructor's name by default) and the folder of the
 * configuration file that names it (none by default).
 */
export interface ToolchainSession {
  readonly configFolder?: string;
  /**
   * The session's folder (`CLAUDE_PROJECT_DIR` and the payload's `cwd`).
   */
  readonly cwd: string;
  readonly entryId?: string;
  readonly env?: { readonly [Name in string]: string };
  readonly tools: string;
}

/**
 * The environment of a toolchain session.
 */
const environmentOf = (session: ToolchainSession) => {
  return withEnvironment({
    CLAUDE_PROJECT_DIR: session.cwd,
    PATH: session.tools,
    ...session.env,
  });
};

/**
 * The toolchain Policy's rule for the given options and the session's entry.
 */
const toolchainRule = (options: Schema.Json, session: ToolchainSession) => {
  const named: RuleEntry = Option.match(Option.fromUndefinedOr(session.entryId), {
    onNone: Function.constant({}),
    onSome: (id) => {
      return {
        id: PolicyIdSchema.make(id),
      };
    },
  });

  const entry: RuleEntry = Option.match(Option.fromUndefinedOr(session.configFolder), {
    onNone: Function.constant(named),
    onSome: (configFolder) => {
      return {
        ...named,
        configFolder,
      };
    },
  });

  return Effect.fromResult(TOOLCHAIN_CONSTRUCTOR.requireRule(options, entry));
};

/**
 * The context the toolchain Policy with the given options adds at a session start, empty when it adds none.
 */
export const toolchainStart = Effect.fnUntraced(function* (options: Schema.Json, session: ToolchainSession) {
  const rule = yield* toolchainRule(options, session);
  const decision = yield* rule.run(sessionStartIn(session.cwd)).pipe(placedAt(session.cwd), environmentOf(session));

  return Match.value(decision).pipe(
    Match.tag('Context', (context) => {
      return context.text;
    }),
    Match.tag('Allow', 'Ask', 'BlockStop', 'Deny', Function.constant('')),
    Match.exhaustive,
  );
});

/**
 * The toolchain Policy's Decision on a prompt of the given session (`session-1` unless another id is given).
 */
export const toolchainPrompt = Effect.fnUntraced(function* (options: Schema.Json, session: ToolchainSession, sessionId: string = 'session-1') {
  const rule = yield* toolchainRule(options, session);

  const input = HookInputSchema.cases.UserPromptSubmit.make({
    ...Struct.omit(sessionStartIn(session.cwd), ['_tag']),
    prompt: 'Fix the build',
    sessionId: SessionIdSchema.make(sessionId),
  });

  const decision: Decision = yield* rule.run(input).pipe(placedAt(session.cwd), environmentOf(session));

  return decision;
});
