import { Array, Effect, FileSystem, Function, Match, Option, Path, pipe, Predicate, String } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { Policy, PolicyOverride } from '#src/features/hook/model/policy.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { listLines } from '#src/shared/model/list-lines.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * A user-level allow file a call read: its absolute path and its entries.
 */
export interface UserAllowFile {
  readonly lines: readonly string[];
  readonly path: string;
}

/**
 * The values of an override variable that leave it off.
 */
const OFF_VALUES = ['', '0'];

/**
 * The prefix that names a file in the home folder.
 */
const HOME_PREFIX = '~/';

/**
 * The text of a Decision that refuses: its reason; none for a Decision that lets the call through.
 */
const refusalReason = (decision: Decision) => {
  return Match.valueTags(decision, {
    Allow: Option.none<string>,
    Ask: ({ reason }) => {
      return Option.some(reason);
    },
    BlockStop: ({ reason }) => {
      return Option.some(reason);
    },
    Context: Option.none<string>,
    Deny: ({ reason }) => {
      return Option.some(reason);
    },
  });
};

/**
 * The override an environment variable gives: on when it is set to anything but nothing or `0`.
 */
export const variableSource = (name: string) => {
  return Effect.map(sessionVariable(name), (value) => {
    return pipe(
      value,
      Option.filter((text) => {
        return !Array.contains(OFF_VALUES, String.trim(text));
      }),
      Option.as(`the environment variable ${name}`),
    );
  });
};

/**
 * The prefix that names a file in the Claude Code configuration folder.
 */
const CONFIG_DIR_PREFIX = '$CLAUDE_CONFIG_DIR/';

/**
 * The absolute path of an allow file: `~/` names the home folder, `$CLAUDE_CONFIG_DIR/` the Claude Code configuration
 * folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`), and a relative path starts from the home folder.
 */
export const allowFilePath = Effect.fnUntraced(function* (file: string) {
  const path = yield* Path.Path;
  const home = yield* Effect.map(sessionVariable('HOME'), Option.getOrElse(Function.constant('/')));

  if (pipe(file, String.startsWith(CONFIG_DIR_PREFIX))) {
    const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');
    const folder = Option.getOrElse(configured, Function.constant(path.join(home, '.claude')));

    return path.join(folder, pipe(file, String.slice(CONFIG_DIR_PREFIX.length)));
  }

  if (pipe(file, String.startsWith(HOME_PREFIX))) {
    return path.join(home, pipe(file, String.slice(HOME_PREFIX.length)));
  }

  return path.resolve(home, file);
});

/**
 * A user-level allow file as a call reads it: its absolute path and its entries (`listLines`). A file in the project
 * the call works in, which the agent could write, and a file that cannot be read give none.
 */
export const userAllowFile = Effect.fn('userAllowFile')(function* (file: string, input: HookInput) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const allowFile = yield* allowFilePath(file);
  const project = yield* Effect.map(sessionVariable('CLAUDE_PROJECT_DIR'), Option.getOrElse(Function.constant(input.cwd)));

  if (liesWithin(path, allowFile, path.resolve(project))) {
    return Option.none<UserAllowFile>();
  }

  const text = yield* absentWhenUnreadable(fileSystem.readFileString(allowFile));

  return Option.map(text, (content): UserAllowFile => {
    return {
      lines: listLines(content),
      path: allowFile,
    };
  });
});

/**
 * The override a user-level allow file gives a Policy: on when one of its lines is the Policy's id.
 */
const allowFileSource = Effect.fnUntraced(function* (policy: Pick<Policy, 'id'>, file: string, input: HookInput) {
  const allowFile = yield* userAllowFile(file, input);

  return pipe(
    allowFile,
    Option.filter(({ lines }) => {
      return Array.contains(lines, policy.id);
    }),
    Option.map(({ path }) => {
      return `the allow file ${path}`;
    }),
  );
});

/**
 * The first source of an override that is on for the call: the environment variable, then the allow file.
 */
const activeSource = (policy: Pick<Policy, 'id'>, override: PolicyOverride, input: HookInput) => {
  const sources = [
    Option.map(Option.fromUndefinedOr(override.env), variableSource),
    Option.map(Option.fromUndefinedOr(override.allowFile), (file) => {
      return allowFileSource(policy, file, input);
    }),
  ];

  return Effect.all(Array.getSomes(sources), {
    concurrency: 1,
  }).pipe(Effect.map(Array.findFirst(Option.isSome)), Effect.map(Option.flatten));
};

/**
 * The Decision of a Policy once its override is looked at: a refusal the override lets through becomes a note that
 * names the override, the Policy and what it refused; every other Decision stays.
 */
const overriddenDecision = (policy: Pick<Policy, 'id'>, override: PolicyOverride, input: HookInput) => {
  return (decision: Decision) => {
    return Option.match(refusalReason(decision), {
      onNone: () => {
        return Effect.succeed(decision);
      },
      onSome: (reason) => {
        return Effect.map(
          activeSource(policy, override, input),
          Option.match({
            onNone: Function.constant(decision),
            onSome: (source): Decision => {
              return DecisionSchema.cases.Context.make({
                text: `Override: ${source} lets through what Policy ${policy.id} refuses (${reason}).`,
              });
            },
          }),
        );
      },
    });
  };
};

/**
 * A Policy with its override applied: when the override is on for a call it refuses, the refusal becomes a note in the
 * hook's output naming the override. Only that Policy is loosened, and only the environment the session started with
 * and the user's allow file are read, so a screened command cannot set its own override. A Policy without an override
 * stays as it is.
 */
export const withOverride = <Requirements>(policy: Policy<Requirements>): Policy<FileSystem.FileSystem | Path.Path | Requirements> => {
  const { override } = policy;

  if (Predicate.isUndefined(override)) {
    return policy;
  }

  return {
    ...policy,
    run: (input) => {
      return Effect.flatMap(policy.run(input), overriddenDecision(policy, override, input));
    },
  };
};
